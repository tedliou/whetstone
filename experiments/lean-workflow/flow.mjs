// Runs the whole flow (specify, implement, deliver) of two skill versions on the same request.
//   node flow.mjs --work <dir outside any git repo> --out <results dir> --old <checkout of db8da74> --new <checkout of this branch> [--rounds 3]
// Opens real PRs in the private sandbox repo that tests/e2e uses. Merges nothing.
import { spawn, execFileSync } from 'node:child_process';
import { createWriteStream, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createInterface } from 'node:readline';

const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? d : process.argv[i + 1]; };
const work = resolve(arg('work')); const out = resolve(arg('out'));
const roots = { old: resolve(arg('old')), new: resolve(arg('new')) };
const REPO = 'tedliou/whetstone-sandbox';

const request = (id) => `/whetstone:specify

We already aligned on this feature for this repo, so do not ask about it again:

- A new module \`src/duration.js\` exports \`formatDuration(seconds)\`: \`0 s\`, \`45 s\`, \`1 min\`, \`1 min 5 s\`, \`1 h\`, \`2 h 3 min\`. Seconds are left out from one hour on. Fractions are rounded down. A negative or non-finite value throws a RangeError.
- \`greet --uptime <seconds>\` prints \`Up for <duration>\` and exits 0. A value that is not a number prints an error on stderr and exits 1.
- Everything else stays the same.

Settled already: one spec; base main; branch named per the repo's convention; build it in this session; mark the PR ready when it is done. Approve your own split. Go all the way from specify through implement and deliver without asking me anything.

Test run ${id}: end the spec slug with -${id}.`;

function run(arm, round) {
  const id = `flow-${arm}-r${round}`;
  if (existsSync(join(out, id, 'result.json'))) return Promise.resolve('skipped');
  const dir = join(work, 'flow', id);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(join(work, 'raw'), { recursive: true });
  execFileSync('git', ['clone', '-q', '--depth', '50', '--no-single-branch', `https://github.com/${REPO}`, dir]);
  const raw = createWriteStream(join(work, 'raw', `${id}.jsonl`));
  const started = Date.now();
  return new Promise((done) => {
    const child = spawn('claude', ['-p', '--output-format', 'stream-json', '--verbose', '--model', 'opus', '--effort', 'medium',
      '--permission-mode', 'auto', '--setting-sources', 'project', '--strict-mcp-config', '--plugin-dir', roots[arm]],
      { cwd: dir, shell: process.platform === 'win32', stdio: ['pipe', 'pipe', 'inherit'] });
    child.stdin.end(request(`${arm}${round}${Math.floor(started / 60000) % 100000}`));
    const timer = setTimeout(() => child.kill(), 60 * 60_000);
    const marks = []; let final = null; let agents = 0;
    createInterface({ input: child.stdout }).on('line', (line) => {
      raw.write(line + '\n');
      let e; try { e = JSON.parse(line); } catch { return; }
      if (e.type === 'result') final = e;
      for (const p of e.type === 'assistant' ? e.message?.content ?? [] : []) {
        if (p.type !== 'tool_use') continue;
        if (p.name === 'Skill') marks.push({ at: Date.now() - started, skill: p.input?.skill, sub: Boolean(e.parent_tool_use_id) });
        if (p.name === 'Agent' || p.name === 'Task') agents++;
      }
    });
    child.on('close', () => {
      clearTimeout(timer); raw.end();
      if (!final) return done('failed');
      let ready = null; let tests = null;
      try {
        const branch = execFileSync('git', ['branch', '--show-current'], { cwd: dir, encoding: 'utf8' }).trim();
        const pr = JSON.parse(execFileSync('gh', ['api', `repos/${REPO}/pulls?state=all&head=${REPO.split('/')[0]}:${branch}`], { encoding: 'utf8' }))[0];
        ready = pr ? !pr.draft : null;
        execFileSync('git', ['fetch', '-q', 'origin', 'main'], { cwd: dir });
        tests = execFileSync('git', ['diff', '--numstat', 'origin/main...HEAD'], { cwd: dir, encoding: 'utf8' }).trim().split('\n').map((l) => l.split('\t')).map(([a, , f]) => ({ added: Number(a), file: f }));
      } catch { /* left as null */ }
      mkdirSync(join(out, id), { recursive: true });
      writeFileSync(join(out, id, 'result.json'), JSON.stringify({
        id, arm, round, source: 'claude -p, whole flow', wallMs: Date.now() - started, durationMs: final.duration_ms, apiMs: final.duration_api_ms,
        turns: final.num_turns, ended: final.subtype, isError: final.is_error, apiPriceUsd: final.total_cost_usd,
        perModel: Object.values(final.modelUsage ?? {}).map((m) => ({ input: m.inputTokens, cacheWrite: m.cacheCreationInputTokens, cacheRead: m.cacheReadInputTokens, output: m.outputTokens, usd: m.costUSD })),
        skills: marks, agents, prReady: ready, changed: tests, permissionDenials: final.permission_denials?.length ?? 0,
      }, null, 2) + '\n');
      done('ok');
    });
  });
}

for (let round = 1; round <= Number(arg('rounds', 3)); round++) {
  const states = await Promise.all(['old', 'new'].map((arm) => run(arm, round)));
  console.log(new Date().toISOString(), `flow r${round}`, `old=${states[0]} new=${states[1]}`);
  if (states.includes('failed')) process.exit(3);
}
