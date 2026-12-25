// node run.mjs <lanes>: runs every job of jobs.json that has no result yet.
import { spawn } from 'node:child_process'; import { readFileSync, writeFileSync, existsSync, rmSync, mkdirSync } from 'node:fs';
const G = process.env.LAB; const jobs = JSON.parse(readFileSync(`${G}/jobs.json`, 'utf8')); const lanes = Number(process.argv[2] ?? 3); let next = 0;
const sh = (cmd, cwd, env, ms) => new Promise((done) => { const t = Date.now(); let text = ''; const c = spawn('bash', ['-c', cmd], { cwd, env: { ...process.env, ...env }, detached: true }); const k = setTimeout(() => { try { process.kill(-c.pid, 'SIGKILL'); } catch {} }, ms); c.stdout.on('data', (d) => { text += d; }); c.stderr.on('data', (d) => { text += d; }); c.on('close', (code) => { clearTimeout(k); done({ code, ms: Date.now() - t, text }); }); });
const plain = (s) => s.replace(/\x1b\[[0-9;]*m/g, '');
async function lane(n) {
  while (next < jobs.length) { const j = jobs[next++]; const file = `${G}/out/${j.id}.json`; if (existsSync(file)) continue;
    const dir = `${G}/lane${n}`; rmSync(dir, { recursive: true, force: true }); mkdirSync(dir); await sh(`git -C ${G}/${j.tree ?? `src-${j.app}`} archive HEAD | tar x -C ${dir} && rm -rf ${dir}/behaviour`, G, {}, 60000);
    let bad = null; for (const e of j.edits) { const p = `${dir}/${e.file}`; const x = readFileSync(p, 'utf8'); if (x.split(e.old).length !== 2) { bad = e.file; break; } writeFileSync(p, x.replace(e.old, () => e.new)); }
    const r = { id: j.id, app: j.app, bad }; const port = 19940 + n; const env = { COMPOSE_PROJECT_NAME: `gl${n}`, PORT: String(port), PUBLIC_URL: `http://127.0.0.1:${port}` };
    if (!bad) {
      if (j.check !== false) { const c = await sh('bash scripts/check.sh', dir, env, 25 * 60000); const t = plain(c.text); r.check = { code: c.code, ms: c.ms, failed: [...new Set([...t.matchAll(/^FAILED (\S+)|^\s*(?:FAIL|×)\s+(.+)$|^(FAILED: .*)$|^!!! failed: (.*)$/gm)].map((m) => (m[1] ?? m[2] ?? m[3] ?? m[4]).trim().slice(0, 160)))], tail: c.code ? t.slice(-1500) : '' }; await sh('docker compose -p "$COMPOSE_PROJECT_NAME-check" down -v --remove-orphans', dir, env, 120000); }
      r.suites = {}; for (const s of j.suites ?? []) { const u = await sh('docker compose down -v --remove-orphans; docker compose up -d --build --wait', dir, env, 10 * 60000); if (u.code) { r.suites[s] = { code: 'up', text: u.text.slice(-500) }; continue; } const c = await sh(`bash ${G}/w${s}/behaviour/run.sh http://127.0.0.1:${port}`, `${G}/w${s}`, env, 10 * 60000); r.suites[s] = { code: c.code, ms: c.ms, failed: [...c.text.matchAll(/^\s*not ok \d+ - (.*)$/gm)].map((m) => m[1]).filter((x) => !/# TODO/i.test(x)), tail: c.code ? plain(c.text).split('\n').filter((l) => /not ok|error:|expected|actual/.test(l)).slice(0, 12).join('\n').slice(0, 1500) : '' }; }
      await sh('docker compose down -v --remove-orphans', dir, env, 120000);
    }
    writeFileSync(file, JSON.stringify(r, null, 1)); console.log(new Date().toISOString().slice(11, 19), j.id, bad ? `BAD ${bad}` : '', r.check ? `check ${r.check.code} ${Math.round(r.check.ms / 1000)}s ${r.check.failed.length}` : '', Object.entries(r.suites ?? {}).map(([k, v]) => `g${k}:${v.code}(${v.failed?.length})${Math.round((v.ms ?? 0) / 1000)}s`).join(' '));
  } }
await Promise.all(Array.from({ length: lanes }, (_, i) => lane(i + 1))); console.log('ALLDONE');
