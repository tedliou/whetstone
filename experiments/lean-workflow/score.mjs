// Scores finished runs. Costs no tokens.
//   node score.mjs --results <dir with run folders> --hidden <dir with <task>.test.mjs> --out scores.json [--only <text>]
// Rebuilds each run from its final.patch, then measures it on this machine.
import { execFileSync, spawn } from 'node:child_process';
import { availableParallelism, tmpdir } from 'node:os';
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { setup } from './setup.mjs';

const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? d : process.argv[i + 1]; };
const results = resolve(arg('results'));
const hidden = resolve(arg('hidden'));
const out = resolve(arg('out'));
const only = arg('only', '');
const MAX_MUTANTS = 60;
const TEST_FILE = /(^|\/)(test|tests|__tests__)\/|\.(test|spec)\.[cm]?js$/;

const walk = (dir, base = dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
  e.name === '.git' || e.name === 'node_modules' ? [] : e.isDirectory() ? walk(join(dir, e.name), base) : [relative(base, join(dir, e.name)).replaceAll('\\', '/')]);

/** Runs node's test runner; returns { pass: [names], fail: [names], ms }. A crash or a timeout fails everything. */
function test(cwd, args, env = {}, limit = 60_000) {
  return new Promise((done) => {
    const t = Date.now();
    const child = spawn('node', ['--test', '--test-reporter=tap', ...args], { detached: true, stdio: ['ignore', 'pipe', 'ignore'], cwd, env: { ...process.env, NODE_OPTIONS: '--max-old-space-size=256', ...env } });
    let text = '';
    const timer = setTimeout(() => {
      // The whole group: a seeded endless loop runs in a grandchild and would keep a core busy.
      try { process.kill(-child.pid, 'SIGKILL'); } catch {}
    }, limit);
    child.stdout.on('data', (d) => (text += d));
    child.on('close', () => {
      clearTimeout(timer);
      const pass = [], fail = [];
      // Leaf tests only: a suite or file line is followed by "type: 'suite'", or holds subtests.
      const lines = text.split('\n');
      const path = [];
      for (let i = 0; i < lines.length; i++) {
        const sub = lines[i].match(/^( *)# Subtest: (.*)$/);
        if (sub) { const depth = sub[1].length / 4; path.length = depth; path[depth] = { name: sub[2], leaf: true }; if (depth) path[depth - 1].leaf = false; continue; }
        const m = lines[i].match(/^( *)(not ok|ok) \d+ - (.*?)(?: # .*)?$/);
        if (!m) continue;
        const depth = m[1].length / 4;
        if (path[depth]?.leaf === false) { path[depth].leaf = true; continue; }
        const name = path.slice(0, depth).map((p) => p?.name).concat(m[3]).join(' > ');
        (m[2] === 'ok' ? pass : fail).push(name);
      }
      done({ pass, fail, ms: Date.now() - t });
    });
  });
}

const blank = (code) => // Same length, with strings and comments replaced by spaces; template text too.
  code.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*|'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|\/(?![*/\s])(?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^/\\\n[])+\/[gimsuy]*(?=[.,;)\s])|`(?:\\[\s\S]|\$\{[^}]*\}|[^`\\])*`/g,
    (s) => s[0] === '`' ? s.replace(/\$\{[^}]*\}|[^$\n]|\$/g, (p) => (p.startsWith('${') ? p : ' ')) : s.replace(/[^\n]/g, ' '));

const RULES = [
  [/<=/g, '<'], [/>=/g, '>'], [/(?<![<=>-])<(?![<=/])/g, '<='], [/(?<![=>-])>(?![>=])/g, '>='],
  [/===/g, '!=='], [/!==/g, '==='], [/&&/g, '||'], [/\|\|/g, '&&'],
  [/(?<=[\w)\]] )\+(?= [\w(])/g, '-'], [/(?<=[\w)\]] )-(?= [\w(])/g, '+'], [/(?<=[\w)\]] )\*(?= [\w(])/g, '/'], [/(?<=[\w)\]] )\/(?= [\w(])/g, '*'],
  [/\btrue\b/g, 'false'], [/\bfalse\b/g, 'true'],
  [/(?<![\w.])\d[\d_]*(?:\.\d+)?(?![\w.])/g, (n) => String(Number(n.replaceAll('_', '')) + 1)],
  [/(?<=\bif \()(?=[^)])/g, '!'], [/\bMath\.min\b/g, 'Math.max'], [/\bMath\.max\b/g, 'Math.min'],
  [/\bMath\.(floor|round|ceil)\b/g, (m) => (m === 'Math.floor' ? 'Math.ceil' : 'Math.floor')],
];

/** Lines a run added or changed in one file. */
function changedLines(cwd, file) {
  const diff = execFileSync('git', ['diff', '--cached', '-U0', 'start', '--', file], { cwd, encoding: 'utf8' });
  const set = new Set();
  for (const m of diff.matchAll(/^@@ -\S+ \+(\d+)(?:,(\d+))? @@/gm)) for (let i = 0; i < Number(m[2] ?? 1); i++) set.add(Number(m[1]) + i);
  return set;
}

function mutants(cwd, files) {
  const all = [];
  for (const file of files) {
    const code = readFileSync(join(cwd, file), 'utf8');
    const lines = changedLines(cwd, file);
    const plain = blank(code);
    for (const [re, to] of RULES) for (const m of plain.matchAll(re)) {
      const line = code.slice(0, m.index).split('\n').length;
      if (!lines.has(line)) continue;
      const text = typeof to === 'function' ? to(m[0]) : to;
      all.push({ file, line, code: code.slice(0, m.index) + text + code.slice(m.index + m[0].length) });
    }
  }
  if (all.length <= MAX_MUTANTS) return all;
  return Array.from({ length: MAX_MUTANTS }, (_, i) => all[Math.floor((i * all.length) / MAX_MUTANTS)]);
}

async function pool(items, size, fn) {
  const res = []; let i = 0;
  await Promise.all(Array.from({ length: size }, async () => { while (i < items.length) { const k = i++; res[k] = await fn(items[k], k); } }));
  return res;
}

/** The fewest tests (greedy) that still catch every mutant the suite catches. */
function needed(kills) {
  let left = kills.filter((k) => k.length); const keep = [];
  while (left.length) {
    const count = {};
    for (const k of left) for (const n of k) count[n] = (count[n] ?? 0) + 1;
    const best = Object.entries(count).sort((a, b) => b[1] - a[1])[0][0];
    keep.push(best); left = left.filter((k) => !k.includes(best));
  }
  return keep;
}

async function score(id) {
  const meta = JSON.parse(readFileSync(join(results, id, 'result.json'), 'utf8'));
  const tmp = mkdtempSync(join(tmpdir(), 'lab-'));
  const repo = join(tmp, 'repo');
  setup(meta.task, repo);
  const before = await test(repo, []);
  if (readFileSync(join(results, id, 'final.patch'), 'utf8').trim()) execFileSync('git', ['apply', '--index', '--whitespace=nowarn', join(results, id, 'final.patch')], { cwd: repo });
  const files = walk(repo);
  const testFiles = files.filter((f) => TEST_FILE.test(f));
  const src = files.filter((f) => /\.[cm]?js$/.test(f) && !TEST_FILE.test(f));
  const env = { REPO: repo };
  const hiddenFile = join(hidden, `${meta.task}${meta.step ? `-${meta.step}` : ''}.test.mjs`);
  const accept = await test(tmp, [hiddenFile], env);
  const runs = [];
  for (let i = 0; i < 3; i++) runs.push(await test(repo, []));
  const own = runs[0];
  const add = (match) => execFileSync('git', ['diff', '--cached', '--numstat', 'start'], { cwd: repo, encoding: 'utf8' }).trim().split('\n').filter(Boolean)
    .map((l) => l.split('\t')).filter(([, , f]) => match(f)).reduce((s, [a]) => s + (Number(a) || 0), 0);

  // Wording check: reword every user-facing text the run or the project defined, behaviour unchanged.
  let wording = null;
  const copyFile = { inbox: 'src/messages.js', setting: 'src/panel.js' }[meta.task];
  if (copyFile && existsSync(join(repo, copyFile))) {
    const p = join(repo, copyFile); const code = readFileSync(p, 'utf8');
    const re = meta.task === 'inbox' ? /(?<=:\s*)(['"`])((?:\\.|(?!\1).)+)\1(?=,?\s*(?:\n|\}))/g : /(?<=label:\s*)(['"`])((?:\\.|(?!\1).)+)\1/g;
    writeFileSync(p, code.replace(re, (_, q, t) => `${q}${t} zz${q}`));
    const w = await test(repo, []);
    writeFileSync(p, code);
    wording = own.pass.filter((n) => !w.pass.includes(n));
  }

  const limit = 10_000 + 3 * Math.max(accept.ms, ...runs.map((r) => r.ms));

  // In a chain only the last step gets seeded faults, over everything the chain wrote.
  const list = meta.step && meta.step < 5 ? [] : mutants(repo, src);
  const both = await pool(list, Math.max(2, Math.floor(availableParallelism() / 2)), async (m, k) => {
    const dir = join(tmp, `m${k}`);
    cpSync(repo, dir, { recursive: true, filter: (s) => !s.endsWith('.git') });
    writeFileSync(join(dir, m.file), m.code);
    const [a, b] = await Promise.all([test(dir, [], {}, limit), test(tmp, [hiddenFile], { REPO: dir }, limit)]);
    rmSync(dir, { recursive: true, force: true });
    return { at: `${m.file}:${m.line}`, own: own.pass.filter((n) => !a.pass.includes(n)), hidden: accept.pass.filter((n) => !b.pass.includes(n)).length };
  });
  const real = both.filter((m) => m.own.length || m.hidden);
  const keep = needed(real.map((m) => m.own));
  const testLines = add((f) => TEST_FILE.test(f));
  const srcLines = add((f) => /\.[cm]?js$/.test(f) && !TEST_FILE.test(f));
  rmSync(tmp, { recursive: true, force: true });
  const added = own.pass.length + own.fail.length - before.pass.length;
  return {
    ...meta,
    acceptPass: accept.pass.length, acceptTotal: accept.pass.length + accept.fail.length, acceptFailed: accept.fail,
    ownPass: own.pass.length, ownFailed: own.fail, testsAdded: added,
    testLines, srcLines, testFiles: testFiles.length,
    suiteMs: runs.map((r) => r.ms).sort((a, b) => a - b)[1],
    mutants: real.length, caught: real.filter((m) => m.own.length).length, missed: real.filter((m) => !m.own.length).map((m) => m.at),
    needed: keep.length, total: own.pass.length,
    wording: wording?.length ?? null, wordingTests: wording,
  };
}

const old = existsSync(out) ? JSON.parse(readFileSync(out, 'utf8')) : [];
const ids = readdirSync(results).filter((d) => d.includes(only) && existsSync(join(results, d, 'result.json')) && !old.some((o) => o.id === d && o.source));
for (const id of ids) {
  const s = await score(id);
  old.push(s);
  writeFileSync(out, JSON.stringify(old, null, 1) + '\n');
  console.log([id, `accept ${s.acceptPass}/${s.acceptTotal}`, `tests +${s.testsAdded} (${s.testLines} lines)`, `suite ${s.suiteMs}ms`, `caught ${s.caught}/${s.mutants}`, `needed ${s.needed}/${s.total}`, `wording ${s.wording}`, s.acceptFailed.join('; '), s.ownFailed.length ? `OWN FAIL ${s.ownFailed}` : ''].join(' | '));
}
