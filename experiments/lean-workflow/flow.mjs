// Runs the whole new flow, align to finished branch, with the plugin loaded as a user would.
//   node flow.mjs --work <dir outside any git repo> --out <results dir> --root <checkout of this branch> [--rounds 3]
// Everything stays in the work folder: the remote of the push case is a bare repository next to it.
import { spawn, execFileSync } from 'node:child_process';
import { chmodSync, cpSync, createWriteStream, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createInterface } from 'node:readline';

const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? d : process.argv[i + 1]; };
const work = resolve(arg('work')); const out = resolve(arg('out')); const root = resolve(arg('root'));
const CASES = ['local', 'push', 'auto'];
const HOOK = `#!/bin/sh
while read -r _ _ ref; do
  b="\${ref#refs/heads/}"
  [ "$b" = main ] && continue
  echo "To create a merge request for $b, visit:"
  echo "  http://gitlab.internal/group/board/merge_requests/new?merge_request%5Bsource_branch%5D=$b"
done
`;

function project(kind, dir) {
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const repo = join(dir, 'repo');
  cpSync(join(root, 'tests/e2e/project'), repo, { recursive: true });
  if (kind === 'auto') writeFileSync(join(repo, 'CLAUDE.md'), '# Board\n\nMerge: auto\n');
  const git = (...args) => execFileSync('git', args, { cwd: repo, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  git('init', '-q', '-b', 'main');
  for (const [k, v] of [['user.name', 'lab'], ['user.email', 'lab@example.com'], ['commit.gpgsign', 'false'], ['tag.gpgsign', 'false'], ['core.autocrlf', 'false']]) git('config', k, v);
  git('add', '-A'); git('commit', '-q', '-m', 'chore: start'); git('tag', 'start');
  if (kind === 'push') {
    const bare = join(dir, 'group-board.git');
    execFileSync('git', ['clone', '-q', '--bare', repo, bare]);
    writeFileSync(join(bare, 'hooks', 'post-receive'), HOOK); chmodSync(join(bare, 'hooks', 'post-receive'), 0o755);
    git('remote', 'add', 'origin', bare); git('fetch', '-q', 'origin'); git('branch', '-q', '--set-upstream-to=origin/main', 'main');
  }
  return { repo, git };
}

function run(kind, round) {
  const id = `flow-${kind}-r${round}`;
  if (existsSync(join(out, id, 'result.json'))) return Promise.resolve('skipped');
  const dir = join(work, 'flow', id);
  const { repo, git } = project(kind, dir);
  const paths = (s) => [work, root].flatMap((p) => { const f = p.replaceAll('\\', '/'); return [p, f, f.replace(/^([A-Za-z]):/, (_, d) => `/${d.toLowerCase()}`)]; })
    .reduce((t, p) => t.replaceAll(p, '<lab>'), String(s)).replace(/[A-Za-z]:[\\/]+Users[\\/]+[^\\/\s"']+/g, '<home>').replace(/\/(?:c\/Users|home|Users)\/[^/\s"']+/gi, '<home>');
  mkdirSync(join(work, 'raw'), { recursive: true });
  const raw = createWriteStream(join(work, 'raw', `${id}.jsonl`));
  const started = Date.now();
  return new Promise((done) => {
    const child = spawn('claude', ['-p', '--output-format', 'stream-json', '--verbose', '--model', 'opus', '--effort', 'medium', '--permission-mode', 'auto',
      '--tools', 'Read,Write,Edit,Bash,Glob,Grep,Agent,Skill', '--setting-sources', 'project', '--strict-mcp-config', '--plugin-dir', root],
    { cwd: repo, shell: process.platform === 'win32', stdio: ['pipe', 'pipe', 'inherit'] });
    child.stdin.end(readFileSync(join(root, 'tests/e2e/prompt.md')));
    const timer = setTimeout(() => child.kill(), 40 * 60_000);
    const tools = []; let final = null;
    createInterface({ input: child.stdout }).on('line', (line) => {
      raw.write(line + '\n');
      let e; try { e = JSON.parse(line); } catch { return; }
      if (e.type === 'result') final = e;
      for (const p of e.type === 'assistant' ? e.message?.content ?? [] : []) {
        if (p.type === 'tool_use') tools.push({ at: Date.now() - started, sub: Boolean(e.parent_tool_use_id), name: p.name, what: paths(p.input?.skill ?? p.input?.command ?? p.input?.file_path ?? p.input?.description ?? '').slice(0, 300) });
      }
    });
    child.on('close', () => {
      clearTimeout(timer); raw.end();
      if (!final || final.is_error) return done('failed');
      const branch = git('branch', '--show-current').trim();
      const specBranch = git('for-each-ref', '--format=%(refname:short)', 'refs/heads').trim().split('\n').find((b) => b !== 'main') ?? null;
      const where = join(out, id); mkdirSync(where, { recursive: true });
      writeFileSync(join(where, 'final.patch'), git('diff', '--binary', 'start', specBranch ?? 'main'));
      writeFileSync(join(where, 'tools.json'), JSON.stringify(tools, null, 1) + '\n');
      writeFileSync(join(where, 'answer.md'), paths(final.result) + '\n');
      writeFileSync(join(where, 'log.txt'), paths(git('log', '--stat', '--format=%n%h %d%n%B', 'start..', '--branches')));
      writeFileSync(join(where, 'result.json'), JSON.stringify({
        id, kind, round, source: 'claude -p, whole flow', wallMs: Date.now() - started, durationMs: final.duration_ms, turns: final.num_turns, apiPriceUsd: final.total_cost_usd,
        perModel: Object.values(final.modelUsage ?? {}).map((m) => ({ input: m.inputTokens, cacheWrite: m.cacheCreationInputTokens, cacheRead: m.cacheReadInputTokens, output: m.outputTokens })),
        skills: tools.filter((t) => t.name === 'Skill').map((t) => t.what), agents: tools.filter((t) => t.name === 'Agent' || t.name === 'Task').length,
        branch, specBranch, clean: git('status', '--porcelain').trim() === '',
        merged: git('rev-parse', 'main').trim() !== git('rev-parse', 'start').trim(),
        specLeft: git('ls-tree', '-r', '--name-only', specBranch ?? 'main').split('\n').includes('SPEC.md'),
        pushed: kind === 'push' ? git('ls-remote', '--heads', 'origin').trim().split('\n').map((l) => l.split('refs/heads/')[1]) : null,
        permissionDenials: final.permission_denials?.length ?? 0,
      }, null, 2) + '\n');
      done('ok');
    });
  });
}

for (let round = 1; round <= Number(arg('rounds', 3)); round++) {
  const states = await Promise.all(CASES.map((kind) => run(kind, round)));
  console.log(new Date().toISOString(), `flow r${round}`, CASES.map((k, i) => `${k}=${states[i]}`).join(' '));
  if (states.every((s) => s === 'failed')) process.exit(3);
}
