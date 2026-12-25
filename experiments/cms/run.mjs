// Builds the CMS spec by spec, once per arm, with a new headless session for each spec.
//   node run.mjs --work <dir outside any git repo> --out <results dir> --root <checkout of whetstone with the new skills> [--round 1] [--specs 9] [--one]
// It goes on where it stopped. Exit codes: 0 all done, 3 stopped by a limit or a failure, 10 one run done (with --one).
import { spawn, spawnSync, execFileSync } from 'node:child_process';
import { copyFileSync, cpSync, createWriteStream, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? d : process.argv[i + 1]; };
const work = resolve(arg('work')); const out = resolve(arg('out')); const root = resolve(arg('root'));
const round = Number(arg('round', 1)); const specs = Number(arg('specs', 9));
// old stopped after spec 3 (milestone 1): it cost almost twice as much as new for the same result.
const ARMS = ['new', 'none'];
const PORTS = { new: 18100, old: 18200, none: 18300 };
const TIMEOUT = 120 * 60_000;

const paths = (s) => [work, root, out].flatMap((p) => { const f = p.replaceAll('\\', '/'); return [p, f, f.replace(/^([A-Za-z]):/, (_, d) => `/${d.toLowerCase()}`)]; })
  .reduce((t, p) => t.replaceAll(p, '<lab>'), String(s)).replace(/[A-Za-z]:[\\/]+Users[\\/]+[^\\/\s"']+/g, '<home>').replace(/\/(?:c\/Users|home|Users)\/[^/\s"']+/gi, '<home>');

function sh(cmd, args, cwd, env, timeout) {
  const t = Date.now();
  const r = spawnSync(cmd, args, { cwd, env, encoding: 'utf8', timeout, maxBuffer: 1e9 });
  return { code: r.status, ms: Date.now() - t, text: `${r.stdout ?? ''}${r.stderr ?? ''}` };
}

async function run(arm, n) {
  const id = `${arm}-r${round}-s${n}`;
  const where = join(out, id);
  if (existsSync(join(where, 'result.json'))) return 'skipped';
  const repo = join(work, `${arm}-r${round}`, 'repo');
  const env = { ...process.env, COMPOSE_PROJECT_NAME: `cmslab-${arm}-r${round}`, PORT: String(PORTS[arm] + round) };
  for (const k of ['CLAUDE_CODE_SUBAGENT_MODEL', 'CLAUDE_EFFORT', 'CLAUDECODE', 'CLAUDE_CODE_CHILD_SESSION']) delete env[k];
  const git = (...a) => execFileSync('git', a, { cwd: repo, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1e9 });
  const tag = (t) => { try { return git('rev-parse', '-q', '--verify', `refs/tags/${t}`).trim(); } catch { return null; } };

  if (n === 1 && !existsSync(join(repo, '.git'))) {
    mkdirSync(repo, { recursive: true });
    cpSync(join(here, 'start'), repo, { recursive: true });
    git('init', '-q', '-b', 'main');
    for (const [k, v] of [['user.name', 'lab'], ['user.email', 'lab@example.com'], ['commit.gpgsign', 'false'], ['tag.gpgsign', 'false'], ['core.autocrlf', 'false']]) git('config', k, v);
    git('add', '-A'); git('commit', '-q', '-m', 'chore: start'); git('tag', 'done-0');
  }
  if (!tag(`done-${n - 1}`)) throw new Error(`${arm}: spec ${n - 1} is not done`);
  // A run that was cut short starts over from the end of the one before.
  git('checkout', '-q', '-f', '--detach', `done-${n - 1}`); git('clean', '-fdq');
  for (const b of git('for-each-ref', '--format=%(refname:short)', 'refs/heads').trim().split('\n').filter(Boolean)) git('branch', '-q', '-D', b);
  git('branch', 'main', `done-${n - 1}`);
  const branch = `spec-${n}`;
  git('checkout', '-q', '-b', branch);
  copyFileSync(join(here, 'specs', `${n}.md`), join(repo, 'SPEC.md'));
  git('add', 'SPEC.md'); git('commit', '-q', '-m', `docs: spec ${n}`);

  mkdirSync(join(work, 'raw'), { recursive: true });
  const raw = createWriteStream(join(work, 'raw', `${id}.jsonl`));
  const started = Date.now();
  const tools = []; let final = null; let limited = false; let init = null;
  await new Promise((done) => {
    const child = spawn('claude', ['-p', '--output-format', 'stream-json', '--verbose', '--model', 'opus', '--effort', 'medium', '--permission-mode', 'auto',
      '--tools', 'Read,Write,Edit,Bash,Glob,Grep,Agent,WebFetch,WebSearch,Skill', '--setting-sources', 'project', '--strict-mcp-config', ...(arm === 'new' ? ['--plugin-dir', root] : [])],
    { cwd: repo, env, shell: process.platform === 'win32', stdio: ['pipe', 'pipe', 'inherit'] });
    child.stdin.end(readFileSync(join(here, 'arms', `${arm}.md`), 'utf8').replaceAll('SPEC_BRANCH', branch));
    const timer = setTimeout(() => child.kill(), TIMEOUT);
    createInterface({ input: child.stdout }).on('line', (line) => {
      raw.write(line + '\n');
      let e; try { e = JSON.parse(line); } catch { return; }
      if (e.type === 'system' && e.subtype === 'init') init = e;
      if (e.type === 'result') final = e;
      if (e.type === 'rate_limit_event' && e.rate_limit_info?.status === 'rejected') limited = true;
      for (const p of e.type === 'assistant' ? e.message?.content ?? [] : []) {
        if (p.type === 'tool_use') tools.push({ at: Date.now() - started, sub: Boolean(e.parent_tool_use_id), name: p.name, what: paths(p.input?.skill ?? p.input?.command ?? p.input?.file_path ?? p.input?.url ?? p.input?.query ?? p.input?.description ?? '').slice(0, 300) });
      }
    });
    child.on('error', (e) => { console.error(e.message); });
    child.on('close', () => { clearTimeout(timer); raw.end(); done(); });
  });
  const wallMs = Date.now() - started;
  if (!final || (final.is_error && (limited || /limit|log ?in|auth/i.test(String(final.result))))) { console.log(id, 'stopped', final?.subtype ?? 'no result'); return 'stopped'; }

  // What the run left behind, then the state the next spec starts from.
  const dirty = git('status', '--porcelain').trim().split('\n').filter(Boolean);
  const merged = (() => { try { git('merge-base', '--is-ancestor', branch, 'main'); return true; } catch { return false; } })()
    && git('rev-list', '--count', `done-${n - 1}..main`).trim() !== '0' && !git('ls-tree', '--name-only', 'main').split('\n').includes('SPEC.md');
  if (dirty.length) { git('add', '-A'); git('commit', '-q', '-m', 'chore: left uncommitted by the run'); }
  if (!merged || dirty.length) {
    const head = git('rev-parse', 'HEAD').trim();
    git('checkout', '-q', 'main');
    git('merge', '-q', '--no-edit', head);
    if (existsSync(join(repo, 'SPEC.md'))) { git('rm', '-q', 'SPEC.md'); git('commit', '-q', '-m', 'chore: remove the spec'); }
  }
  git('checkout', '-q', '-f', 'main'); git('tag', `done-${n}`);

  sh('docker', ['compose', 'down', '--remove-orphans', '-v'], repo, env, 180_000);
  const check = existsSync(join(repo, 'scripts', 'check.sh')) ? sh('bash', ['scripts/check.sh'], repo, env, 40 * 60_000) : null;
  sh('docker', ['compose', 'down', '--remove-orphans', '-v'], repo, env, 180_000);
  git('checkout', '-q', '-f', 'main'); git('clean', '-fdq');

  mkdirSync(where, { recursive: true });
  execFileSync('git', ['bundle', 'create', '-q', join(where, 'repo.bundle'), ...(n > 1 ? [`done-${n - 1}..done-${n}`, `^done-${n - 1}`] : []), `refs/tags/done-${n}`], { cwd: repo });
  writeFileSync(join(where, 'tools.json'), JSON.stringify(tools, null, 1) + '\n');
  writeFileSync(join(where, 'answer.md'), paths(final.result) + '\n');
  if (check) writeFileSync(join(where, 'check.txt'), paths(check.text).slice(-20_000));
  writeFileSync(join(where, 'result.json'), JSON.stringify({
    id, arm, round, spec: n, source: 'claude -p', claudeCode: init?.claude_code_version, wallMs, durationMs: final.duration_ms, apiMs: final.duration_api_ms,
    turns: final.num_turns, ended: final.subtype, isError: final.is_error, apiPriceUsd: final.total_cost_usd,
    perModel: Object.values(final.modelUsage ?? {}).map((m) => ({ input: m.inputTokens, cacheWrite: m.cacheCreationInputTokens, cacheRead: m.cacheReadInputTokens, output: m.outputTokens })),
    skills: tools.filter((t) => t.name === 'Skill').map((t) => t.what), agents: tools.filter((t) => t.name === 'Agent' || t.name === 'Task').length,
    commits: Number(git('rev-list', '--count', `done-${n - 1}..done-${n}`)), merged, dirty: dirty.length, check: check && { code: check.code, ms: check.ms }, permissionDenials: final.permission_denials?.length ?? 0,
  }, null, 2) + '\n');
  console.log(new Date().toISOString(), id, `${Math.round(wallMs / 1000)} s`, `check ${check?.code}`);
  return 'ok';
}

// One run at a time, so the times are not made of waiting for each other. The arms take turns in going first.
for (let n = 1; n <= specs; n++) {
  for (let i = 0; i < ARMS.length; i++) {
    const state = await run(ARMS[(i + n + round) % ARMS.length], n);
    if (state === 'stopped') process.exit(3);
    if (state === 'ok' && process.argv.includes('--one')) process.exit(10);
  }
}
