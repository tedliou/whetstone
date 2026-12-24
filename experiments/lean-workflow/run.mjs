// Runs the experiment with headless Claude Code.
//   node run.mjs --work <dir outside any git repo> --out <results dir> [--rounds 6] [--one <task>]
// It skips runs whose result.json exists, so it can be started again after a stop.
// Before going on with this plan, do parts two and three of experiments/pc/RUN.md (the whole flow, in the lab folder only).
// It exits 3 when the usage limit or the login stops it, and 0 when the plan is done.
import { spawn, execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync, createWriteStream } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createInterface } from 'node:readline';
import { blocks } from './plan.mjs';
import { prompt } from './prompt.mjs';
import { setup } from './setup.mjs';

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i < 0 ? fallback : process.argv[i + 1];
};
const here = dirname(fileURLToPath(import.meta.url));
const work = resolve(arg('work'));
const out = resolve(arg('out'));
const rounds = Number(arg('rounds', 4));
const only = arg('one');
const TIMEOUT = 40 * 60_000;
const FLAGS = [
  '-p', '--output-format', 'stream-json', '--verbose',
  '--model', 'opus', '--effort', 'medium',
  '--permission-mode', 'auto',
  '--tools', 'Read,Write,Edit,Bash,Glob,Grep,Agent',
  '--setting-sources', 'project', '--strict-mcp-config', '--disable-slash-commands',
];

const clean = (text, dir) =>
  String(text).replaceAll(dir, '<repo>').replaceAll(dir.replaceAll('\\', '/'), '<repo>')
    // Git Bash writes E:\\x as /e/x.
    .replaceAll(dir.replaceAll('\\', '/').replace(/^([A-Za-z]):/, (_, d) => `/${d.toLowerCase()}`), '<repo>')
    // Claude Code names its project folder after the path: E--lab-runs-x.
    .replaceAll(dir.replace(/[^A-Za-z0-9]/g, '-'), '<repo>')
    .replace(/[A-Za-z]:[\\/]+Users[\\/]+[^\\/\s"']+/g, '<home>').replace(/\/(?:c\/Users|home|Users)\/[^/\s"']+/gi, '<home>');

function runOne(task, arm, round, step = 0) {
  const chain = `${task}-${arm}-r${round}`;
  const id = step ? `${chain}-s${step}` : chain;
  const dir = join(work, 'runs', chain);
  const resultDir = join(out, id);
  if (existsSync(join(resultDir, 'result.json'))) return Promise.resolve('skipped');
  if (step > 1) nextSpec(task, dir, step);
  else {
    rmSync(dir, { recursive: true, force: true });
    setup(task, dir);
  }
  mkdirSync(join(work, 'raw'), { recursive: true });
  const raw = createWriteStream(join(work, 'raw', `${id}.jsonl`));
  const started = Date.now();

  return new Promise((done) => {
    // --session-id is left out on purpose; every run is a new session.
    const before = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: dir, encoding: 'utf8' }).trim();
    const child = spawn('claude', FLAGS, { cwd: dir, shell: process.platform === 'win32', stdio: ['pipe', 'pipe', 'pipe'] });
    const timer = setTimeout(() => child.kill(), TIMEOUT);
    const tools = [];
    let final = null;
    let init = null;
    let limited = false;
    child.stdin.end(prompt(arm));
    child.stderr.on('data', (d) => raw.write(JSON.stringify({ stderr: String(d) }) + '\n'));
    createInterface({ input: child.stdout }).on('line', (line) => {
      raw.write(line + '\n');
      let e;
      try { e = JSON.parse(line); } catch { return; }
      if (e.type === 'system' && e.subtype === 'init') init = e;
      if (e.type === 'rate_limit_event' && e.rate_limit_info?.status === 'rejected') limited = true;
      if (e.type === 'result') final = e;
      if (e.type === 'assistant') {
        for (const part of e.message?.content ?? []) {
          if (part.type !== 'tool_use') continue;
          const what = part.input?.command ?? part.input?.file_path ?? part.input?.pattern ?? part.input?.description ?? '';
          tools.push({ at: Date.now() - started, sub: Boolean(e.parent_tool_use_id), name: part.name, what: clean(what, dir).slice(0, 300) });
        }
      }
    });
    child.on('error', () => {});
    child.on('close', () => {
      clearTimeout(timer);
      raw.end();
      if (!final || (final.is_error && !final.usage?.output_tokens)) return done(limited ? 'limited' : 'failed');
      if (final.is_error && (limited || /limit|log ?in|auth/i.test(String(final.result)))) return done('limited');
      const git = (...args) => execFileSync('git', args, { cwd: dir, encoding: 'utf8', maxBuffer: 1e8 });
      const dirty = git('status', '--porcelain').trim() !== '';
      const commits = git('log', '--format=%s', `${before}..HEAD`).trim().split('\n').filter(Boolean);
      git('add', '-A');
      mkdirSync(resultDir, { recursive: true });
      writeFileSync(join(resultDir, 'final.patch'), git('diff', '--cached', '--binary', 'start'));
      writeFileSync(join(resultDir, 'tools.json'), JSON.stringify(tools, null, 1) + '\n');
      const u = final.usage ?? {};
      writeFileSync(join(resultDir, 'result.json'), JSON.stringify({
        id, task, arm, round, step, source: 'claude -p',
        claudeCode: init?.claude_code_version, platform: process.platform, node: process.version,
        skillsLoaded: init?.skills?.length ?? null, mcpServers: init?.mcp_servers?.length ?? null,
        wallMs: Date.now() - started, durationMs: final.duration_ms, apiMs: final.duration_api_ms,
        turns: final.num_turns, ended: final.subtype, isError: final.is_error,
        apiPriceUsd: final.total_cost_usd,
        // Tokens of the main session; perModel below also counts subagents.
        tokens: { input: u.input_tokens, cacheWrite: u.cache_creation_input_tokens, cacheRead: u.cache_read_input_tokens, output: u.output_tokens },
        perModel: Object.values(final.modelUsage ?? {}).map((m) => ({ input: m.inputTokens, cacheWrite: m.cacheCreationInputTokens, cacheRead: m.cacheReadInputTokens, output: m.outputTokens, usd: m.costUSD })),
        permissionDenials: final.permission_denials?.length ?? 0,
        dirty, commits,
      }, null, 2) + '\n');
      done('ok');
    });
  });
}

/** Puts the next spec of a chain in place, as the user would, in its own commit. */
function nextSpec(task, dir, step) {
  const git = (...args) => execFileSync('git', args, { cwd: dir, stdio: 'pipe' });
  copyFileSync(join(here, 'chains', task, `${step}.md`), join(dir, 'SPEC.md'));
  git('add', '-A');
  git('commit', '-q', '--allow-empty', '-m', `docs(spec): step ${step}`);
}

/** The steps of one arm of a chain. A chain cut short by a stop starts over next time. */
async function runChain(task, arm, round, steps) {
  const done = (step) => existsSync(join(out, `${task}-${arm}-r${round}-s${step}`, 'result.json'));
  if (done(steps)) return 'skipped';
  for (let step = 1; step <= steps; step++) rmSync(join(out, `${task}-${arm}-r${round}-s${step}`), { recursive: true, force: true });
  for (let step = 1; step <= steps; step++) {
    const state = await runOne(task, arm, round, step);
    if (state !== 'ok') return state;
  }
  return 'ok';
}

let failures = 0;
for (const { round, task, arms, steps } of blocks(rounds)) {
  if (only && (task !== only || round > 1)) continue;
  const states = await Promise.all(arms.map((arm) => (steps ? runChain(task, arm, round, steps) : runOne(task, arm, round))));
  console.log(new Date().toISOString(), `r${round}`, task, arms.map((a, i) => `${a}=${states[i]}`).join(' '));
  if (states.includes('limited')) process.exit(3);
  failures = states.every((s) => s === 'failed') ? failures + 1 : 0;
  if (failures === 2) process.exit(3);
  // The caller commits and pushes after each block.
  if (process.argv.includes('--block') && states.some((s) => s !== 'skipped')) process.exit(10);
}
