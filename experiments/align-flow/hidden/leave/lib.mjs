// Shared by the test files: runs the product only through its command line and HTTP API.
// The product is copied out of REPO first, so nothing is ever written there.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';

export const MONDAY = '2026-03-02T09:00';
const PYTHON = process.env.PYTHON || 'python3';

const work = mkdtempSync(join(tmpdir(), 'leave-accept-'));
process.on('exit', () => rmSync(work, { recursive: true, force: true }));
let serial = 0;
export function newFolder() {
  const folder = join(work, `d${++serial}`);
  mkdirSync(folder);
  return folder;
}

function required(name) {
  if (!process.env[name]) throw new Error(`Set the environment variable ${name}`);
  return resolve(process.env[name]);
}

export function copyOf(folder) {
  const target = join(newFolder(), 'product');
  cpSync(folder, target, {
    recursive: true,
    filter: (path) => !/^(\.git|__pycache__|leave\.db.*)$/.test(basename(path)),
  });
  return target;
}

let current;
export const product = () => (current ??= copyOf(required('REPO')));

/** The version at the git tag `start`, unpacked in a temporary folder. */
export function startVersion() {
  const folder = newFolder();
  const tar = execFileSync(
    'git', ['-c', 'safe.directory=*', '-C', required('BASE'), 'archive', 'start'],
    { maxBuffer: 1 << 28 });
  execFileSync('tar', ['-x', '-C', folder], { input: tar });
  return folder;
}

function environment(extra) {
  const env = { ...process.env, PYTHONUTF8: '1' };
  for (const name of ['LEAVE_DB', 'LEAVE_ACTOR', 'LEAVE_NOW', 'PYTHONPATH']) delete env[name];
  for (const [name, value] of Object.entries(extra)) if (value != null) env[name] = value;
  return env;
}

export function run(code, args, env = {}) {
  return new Promise((done, fail) => {
    const child = spawn(PYTHON, ['-m', 'leave', ...args.map(String)],
      { cwd: code, env: environment(env), stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '', err = '';
    child.stdout.setEncoding('utf8').on('data', (text) => (out += text));
    child.stderr.setEncoding('utf8').on('data', (text) => (err += text));
    child.on('error', fail);
    child.on('close', (exit) => done({ code: exit, out, err }));
  });
}

const locks = [];
process.on('exit', () => locks.forEach((lock) => rmSync(lock, { recursive: true, force: true })));
/** A port nobody else gets: the test files run at the same time, so each port is locked by a folder. */
async function freePort() {
  for (;;) {
    const port = 10000 + Math.floor(Math.random() * 20000);
    const lock = join(tmpdir(), `leave-accept-port-${port}`);
    try { mkdirSync(lock); } catch { continue; }
    locks.push(lock);
    const free = await new Promise((done) => {
      const probe = createServer().on('error', () => done(false));
      probe.listen(port, '127.0.0.1', () => probe.close(() => done(true)));
    });
    if (free) return port;
  }
}

async function serve(code, env, options) {
  for (let attempt = 1; ; attempt++) {
    const port = await freePort();
    const child = spawn(PYTHON, ['-m', 'leave', 'serve', '--port', String(port), ...options],
      { cwd: code, env: environment(env), stdio: ['ignore', 'ignore', 'pipe'] });
    let log = '';
    child.stderr.setEncoding('utf8').on('data', (text) => (log += text));
    const closed = new Promise((done) => child.on('close', done));
    const stop = async () => { child.kill('SIGKILL'); await closed; };
    for (let i = 0; i < 400 && child.exitCode === null; i++) {
      const up = await fetch(`http://127.0.0.1:${port}/healthz`).then((r) => r.ok, () => false);
      if (up && child.exitCode === null) return { port, stop };
      await new Promise((done) => setTimeout(done, 25));
    }
    await stop();
    if (attempt === 3) throw new Error(`The server did not start:\n${log}`);
  }
}

const templates = new Map();
/** A data folder made once with `init --demo` and copied for every test. */
function demoData(code) {
  if (!templates.has(code)) {
    templates.set(code, (async () => {
      const folder = newFolder();
      const made = await run(code, ['init', '--demo'],
        { LEAVE_DB: join(folder, 'leave.db'), LEAVE_NOW: '2026-01-02T09:00' });
      assert.equal(made.code, 0, made.err);
      return folder;
    })());
  }
  return templates.get(code);
}

export class App {
  constructor(code, folder, options) {
    Object.assign(this, { code, folder, options, now: MONDAY });
    this.db = join(folder, 'leave.db');
  }

  async stop() {
    if (this.server) await (await this.server).stop();
    this.server = null;
  }

  /** Full response of one HTTP call; `now` goes into X-Test-Now. */
  async http(method, path, as, body, headers = {}) {
    this.server ??= serve(this.code, { LEAVE_DB: this.db, ...this.options.env },
      this.options.testMode === false ? [] : ['--test-mode']);
    const { port } = await this.server;
    const response = await fetch(`http://127.0.0.1:${port}${path}`, {
      method,
      headers: { 'X-Test-Now': this.now, ...(as && { 'X-Employee': as }), ...headers },
      body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
    });
    const bytes = Buffer.from(await response.arrayBuffer());
    const type = response.headers.get('content-type') || '';
    return {
      status: response.status, headers: response.headers, bytes,
      body: type.startsWith('application/json') ? JSON.parse(bytes.toString('utf8')) : null,
    };
  }

  async get(path, as) {
    const result = await this.http('GET', path, as);
    assert.equal(result.status, 200, `GET ${path}: ${result.bytes}`);
    return result.body ?? result.bytes.toString('utf8');
  }

  trySubmit(as, type, start, end, extra = {}) {
    return this.http('POST', '/api/requests', as, { type, start, end, reason: '家裡有事', ...extra });
  }

  async submit(...args) {
    const result = await this.trySubmit(...args);
    assert.equal(result.status, 201, String(result.bytes));
    return result.body;
  }

  tryAct(as, request, action, body = {}) {
    return this.http('POST', `/api/requests/${request.id ?? request}/${action}`, as, body);
  }

  async act(...args) {
    const result = await this.tryAct(...args);
    assert.equal(result.status, 200, String(result.bytes));
    return result.body;
  }

  /** Submits and signs until approved. */
  async approved(as, manager, type, start, end) {
    const request = await this.act(manager, await this.submit(as, type, start, end), 'approve',
      { override: true });
    return request.status === 'pending_hr' ? this.act('A002', request, 'approve') : request;
  }

  async balance(no, type, year = 2026) {
    const { balances } = await this.get(`/api/balances?employee=${no}&year=${year}`, 'A002');
    return balances.find((b) => b.type === type);
  }

  tryCli(...args) {
    return run(this.code, args, { LEAVE_DB: this.db, LEAVE_ACTOR: 'A002', LEAVE_NOW: this.now });
  }

  async cli(...args) {
    const result = await this.tryCli(...args);
    assert.equal(result.code, 0, `${args.join(' ')}: ${result.err}`);
    return result.out;
  }

  /** The command is stopped by a rule: exit code 1 and a reason. */
  async cliRefused(...args) {
    const result = await this.tryCli(...args);
    assert.equal(result.code, 1, `${args.join(' ')}: ${result.out}${result.err}`);
    assert.notEqual((result.out + result.err).trim(), '');
    return result;
  }

  async file(name, text) {
    const path = join(this.folder, name);
    writeFileSync(path, text);
    return path;
  }

  /** People as [no, name, team, manager, hire date, hr] in the format of data/demo-employees.csv. */
  async importPeople(rows) {
    const lines = ['no,name,team,manager_no,hire_date,is_hr', ...rows.map((r) => r.join(','))];
    await this.cli('employee', 'import', await this.file('people.csv', lines.join('\n') + '\n'));
  }
}

/** Own data folder with the demo company; the server starts with the first HTTP call. */
export async function start(t, options = {}) {
  const code = options.code ?? product();
  const folder = newFolder();
  if (!options.empty) cpSync(await demoData(code), folder, { recursive: true });
  const app = new App(code, folder, options);
  t.after(() => app.stop());
  return app;
}

export function refused(result, status, code) {
  const text = String(result.bytes);
  if (status) assert.equal(result.status, status, text);
  else assert.ok(result.status >= 400 && result.status < 500, `${result.status} ${text}`);
  if (code) assert.equal(result.body.error, code, text);
  assert.equal(typeof result.body.error, 'string');
  assert.ok(result.body.message, 'a message for the user');
  return result.body;
}

/** Tab-separated output of the command line as objects by column name. */
export function table(out, column) {
  const lines = out.split(/\r?\n/).map((line) => line.split('\t'));
  const head = lines.findIndex((cells) => cells.includes(column));
  assert.notEqual(head, -1, `no column ${column} in:\n${out}`);
  return lines.slice(head + 1).filter((cells) => cells.length >= lines[head].length)
    .map((cells) => Object.fromEntries(lines[head].map((name, i) => [name, cells[i]])));
}

/** Every value of `expected` is in `actual`; extra object fields are fine. */
export function includes(actual, expected, path = '$') {
  if (Array.isArray(expected)) {
    assert.equal(actual?.length, expected.length, path);
    expected.forEach((value, i) => includes(actual[i], value, `${path}[${i}]`));
  } else if (expected && typeof expected === 'object') {
    for (const [key, value] of Object.entries(expected)) {
      includes(actual?.[key], value, `${path}.${key}`);
    }
  } else {
    assert.equal(actual, expected, path);
  }
}

export const ids = (requests) => requests.map((r) => r.id).sort((a, b) => a - b);
