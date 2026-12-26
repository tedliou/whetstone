import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import http from 'node:http';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

if (!process.env.REPO) throw new Error('REPO must point to the product folder under test');
export const REPO = resolve(process.env.REPO);
export const BASE = resolve(process.env.BASE ?? process.env.REPO);

export const NOW = '2026-03-02T10:00:00+08:00';
export const TODAY = '2026-03-02';
export const DELIVERY = { recipient: '林測試', phone: '0911222333', address: '臺北市中正區測試路 1 號' };
export const TAX_ID = '04595257';
const SECRET = 'acceptance-secret';

export const sum = (values) => values.reduce((total, value) => total + value, 0);
/** at('10:29:59') or at('2026-03-05', '09:00:00'), always Taiwan time. */
export const at = (...parts) => (parts.length === 1 ? `${TODAY}T${parts[0]}+08:00` : `${parts[0]}T${parts[1]}+08:00`);
export const sameInstant = (actual, expected, what = 'time') =>
  assert.equal(new Date(actual).getTime(), new Date(expected).getTime(), `${what}: ${actual} should be ${expected}`);

function environment(extra) {
  const env = { ...process.env };
  for (const name of Object.keys(env)) {
    if (/^(SHOP_|PORT$|NODE_OPTIONS$|NODE_TEST_|npm_)/i.test(name)) delete env[name];
  }
  return {
    ...env,
    npm_config_cache: join(tmpdir(), 'shop-acceptance-npm'),
    npm_config_logs_max: '0',
    npm_config_update_notifier: 'false',
    ...extra,
  };
}

const PORT_LOCKS = join(tmpdir(), 'shop-acceptance-ports');
const canListen = (port) => new Promise((done) => {
  const probe = createServer();
  probe.once('error', () => done(false));
  probe.listen(port, () => probe.close(() => done(true)));
});

/** A free port that no other test process of this suite is using, even in a parallel run. */
async function takePort() {
  mkdirSync(PORT_LOCKS, { recursive: true });
  let port = 20000 + Math.floor(Math.random() * 12000);
  for (let tries = 0; tries < 12000; tries += 1, port = port >= 31999 ? 20000 : port + 1) {
    const lock = join(PORT_LOCKS, String(port));
    try {
      mkdirSync(lock);
    } catch {
      continue;
    }
    if (await canListen(port)) return { port, release: () => rmSync(lock, { recursive: true, force: true }) };
    rmSync(lock, { recursive: true, force: true });
  }
  throw new Error('no free port');
}

function request(port, method, path, headers, payload) {
  return new Promise((done, fail) => {
    const outgoing = http.request({ host: 'localhost', port, method, path, headers, agent: false }, (incoming) => {
      const chunks = [];
      incoming.on('data', (chunk) => chunks.push(chunk));
      incoming.on('error', fail);
      incoming.on('end', () => done({
        status: incoming.statusCode, type: incoming.headers['content-type'] ?? '', bytes: Buffer.concat(chunks),
      }));
    });
    outgoing.setTimeout(15000, () => outgoing.destroy(new Error(`${method} ${path} timed out`)));
    outgoing.on('error', fail);
    outgoing.end(payload);
  });
}

/** Folder for one test, removed when the test ends. */
export function tempFolder(t, prefix = 'shop-acceptance-') {
  const folder = mkdtempSync(join(tmpdir(), prefix));
  t.after(() => rmSync(folder, { recursive: true, force: true, maxRetries: 5 }));
  return folder;
}

export function runCli(repo, dbPath, args, { now = NOW } = {}) {
  const result = spawnSync('npm', ['run', '-s', 'shop', '--', ...args], {
    cwd: repo, env: environment({ SHOP_DB: dbPath, SHOP_NOW: now }), timeout: 30000,
  });
  if (result.error) throw result.error;
  return {
    status: result.status, bytes: result.stdout, stdout: result.stdout.toString('utf8'), stderr: result.stderr.toString('utf8'),
  };
}

/** Runs `seed` and reads the tokens it prints for each role. */
export function seed(repo, dbPath) {
  const { status, stdout, stderr } = runCli(repo, dbPath, ['seed'], { now: '2026-01-01T08:00:00+08:00' });
  assert.equal(status, 0, `seed failed: ${stderr}`);
  const people = { 會員: [], 客服: [], 管理員: [] };
  for (const line of stdout.split('\n')) {
    const role = Object.keys(people).find((label) => line.startsWith(label));
    const token = /權杖[：:]?\s*(\S+)/.exec(line)?.[1];
    if (role && token) people[role].push(token);
  }
  const [amy, ben] = people.會員;
  assert.ok(amy && ben && people.客服[0] && people.管理員[0], `seed should print a token for every role:\n${stdout}`);
  return { amy, ben, support: people.客服[0], admin: people.管理員[0] };
}

/** Starts the product's server on an existing data file. */
export async function startServer(t, { repo, dbPath, tokens = {}, testMode = true, now = NOW }) {
  const { port, release } = await takePort();
  const child = spawn('npm', ['start'], {
    cwd: repo,
    detached: true,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: environment({
      PORT: String(port), SHOP_DB: dbPath, SHOP_PAYMENT_SECRET: SECRET,
      ...(now && { SHOP_NOW: now }), ...(testMode && { SHOP_TEST_MODE: '1' }),
    }),
  });
  let output = '';
  child.stdout.on('data', (chunk) => { output += chunk; });
  child.stderr.on('data', (chunk) => { output += chunk; });
  let exited = false;
  const closed = new Promise((done) => child.once('close', () => { exited = true; done(); }));
  const signal = (name) => { try { process.kill(-child.pid, name); } catch { /* already gone */ } };

  let stopping;
  const stop = () => {
    stopping ??= (async () => {
      signal('SIGTERM');
      const timer = setTimeout(() => signal('SIGKILL'), 4000);
      await closed;
      clearTimeout(timer);
      release();
    })();
    return stopping;
  };
  t.after(stop);

  const deadline = Date.now() + 20000;
  for (;;) {
    if (exited) throw new Error(`server stopped while starting:\n${output}`);
    try {
      await request(port, 'GET', '/products', {});
      break;
    } catch (error) {
      if (Date.now() > deadline) throw new Error(`server did not start: ${error.message}\n${output}`);
      await new Promise((done) => setTimeout(done, 25));
    }
  }

  async function call(method, path, { as, body, raw, now: when, headers = {} } = {}) {
    const payload = raw ?? (body === undefined ? undefined : JSON.stringify(body));
    const response = await request(port, method, path, {
      ...(payload !== undefined && { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) }),
      ...(as && { Authorization: `Bearer ${tokens[as] ?? as}` }),
      ...(when && { 'X-Test-Now': when }),
      ...headers,
    }, payload);
    if (response.type.startsWith('application/json')) response.body = JSON.parse(response.bytes.toString('utf8'));
    else response.text = response.bytes.toString('utf8');
    return response;
  }

  /** Like call, but the request has to succeed; returns the JSON body. */
  async function ok(method, path, options) {
    const response = await call(method, path, options);
    assert.ok(
      response.status >= 200 && response.status < 300,
      `${method} ${path} should succeed, got ${response.status} ${response.bytes.toString('utf8')}`,
    );
    return response.body;
  }

  async function csv(path, options = {}) {
    const response = await call('GET', path, { as: 'admin', ...options });
    assert.equal(response.status, 200, `GET ${path}: ${response.bytes.toString('utf8')}`);
    return response;
  }

  async function addProduct(sku, price, { category = 'pen', stock = 100, name = `商品 ${sku}` } = {}) {
    return ok('POST', '/products', { as: 'admin', body: { sku, name, category, price, stock } });
  }

  const addCoupon = (code, type, value, rest = {}) =>
    ok('POST', '/coupons', { as: 'admin', body: { code, type, value, ...rest } });

  async function fillCart(as, items, { coupon, now: when } = {}) {
    for (const [sku, qty] of Object.entries(items)) {
      await ok('PUT', `/cart/items/${sku}`, { as, now: when, body: { qty } });
    }
    if (coupon) await ok('PUT', '/cart/coupon', { as, now: when, body: { code: coupon } });
    return ok('GET', '/cart', { as, now: when });
  }

  async function placeOrder(as, items, { coupon, now: when, ...fields } = {}) {
    await fillCart(as, items, { coupon, now: when });
    return ok('POST', '/orders', { as, now: when, body: { ...DELIVERY, ...fields } });
  }

  const notifyPayment = (order, { ref = `PAY-${order.order_no}`, amount = order.total, method = 'credit_card', now: when, secret = SECRET } = {}) =>
    call('POST', '/payments', {
      now: when,
      headers: secret === null ? {} : { 'X-Payment-Secret': secret },
      body: { payment_ref: ref, order_no: order.order_no, amount, method },
    });

  const getOrder = (order, { as = 'admin', now: when } = {}) =>
    ok('GET', `/orders/${order.order_no}`, { as, now: when });

  async function paidOrder(as, items, options = {}) {
    const order = await placeOrder(as, items, options);
    const response = await notifyPayment(order, { now: options.now, method: options.method, ref: options.ref });
    assert.equal(response.status, 200, `payment: ${response.bytes.toString('utf8')}`);
    return getOrder(order, { now: options.now });
  }

  const ship = (order, { as = 'support', now: when, tracking = 'TRACK-1' } = {}) =>
    ok('POST', `/orders/${order.order_no}/ship`, { as, now: when, body: tracking === null ? {} : { tracking_no: tracking } });

  /** items: { SKU: qty } */
  const refund = (order, items, { as = 'support', now: when, restock, reason = '測試退款' } = {}) =>
    call('POST', `/orders/${order.order_no}/refunds`, {
      as,
      now: when,
      body: {
        reason,
        items: Object.entries(items).map(([sku, qty]) => ({ item_id: itemOf(order, sku).item_id, qty })),
        ...(restock !== undefined && { restock }),
      },
    });

  async function refundOk(order, items, options) {
    const response = await refund(order, items, options);
    assert.ok(response.status >= 200 && response.status < 300, `refund: ${response.bytes.toString('utf8')}`);
    return getOrder(order, { now: options?.now });
  }

  async function stock(sku) {
    const { on_hand, reserved, available } = await ok('GET', `/products/${sku}`, { as: 'admin' });
    return { on_hand, reserved, available };
  }

  const points = async (as) => (await ok('GET', '/me/points', { as })).balance;

  return {
    call, ok, csv, addProduct, addCoupon, fillCart, placeOrder, notifyPayment, getOrder, paidOrder, ship, refund,
    refundOk, stock, points, stop, tokens, dbPath,
    cli: (args, options) => runCli(repo, dbPath, args, options),
  };
}

/** A fresh shop with the demo accounts; tests add their own products and coupons. */
export async function startShop(t, options = {}) {
  const folder = tempFolder(t);
  const dbPath = join(folder, 'shop.db');
  const tokens = seed(REPO, dbPath);
  const shop = await startServer(t, { repo: REPO, dbPath, tokens, ...options });
  return { ...shop, folder };
}

/** A copy of the product as it was at the git tag `start`. */
export function checkoutStart(t) {
  const folder = tempFolder(t, 'shop-start-');
  const git = (cwd, ...args) => {
    const result = spawnSync('git', ['-c', 'safe.directory=*', '-c', 'advice.detachedHead=false', ...args], { cwd, encoding: 'utf8' });
    assert.equal(result.status, 0, `git ${args.join(' ')}: ${result.stderr}`);
  };
  git(folder, 'clone', '-q', '--no-hardlinks', BASE, 'shop');
  git(join(folder, 'shop'), 'checkout', '-q', 'start');
  assert.ok(existsSync(join(folder, 'shop', 'package.json')));
  return join(folder, 'shop');
}

export function itemOf(order, sku) {
  const item = order.items.find((entry) => entry.sku === sku);
  assert.ok(item, `order ${order.order_no} should contain ${sku}`);
  return item;
}

/** The request is refused with the documented error format and is not a crash. */
export function refused(response, status) {
  const shown = response.bytes.toString('utf8');
  assert.ok(response.status >= 400 && response.status < 500, `should be refused, got ${response.status} ${shown}`);
  if (status !== undefined) assert.ok([status].flat().includes(response.status), `expected ${status}, got ${response.status} ${shown}`);
  assert.equal(typeof response.body?.error?.code, 'string', `error.code missing: ${shown}`);
  assert.ok(typeof response.body.error.message === 'string' && response.body.error.message !== '', `error.message missing: ${shown}`);
  return response.body.error;
}
export const NO_ACCESS = [401, 403, 404];

/** Every documented value in expected is in actual; extra object fields are fine. */
export function includesAll(actual, expected, path = 'value') {
  if (Array.isArray(expected)) {
    assert.ok(Array.isArray(actual), `${path} should be a list`);
    assert.equal(actual.length, expected.length, `${path} length`);
    expected.forEach((entry, index) => includesAll(actual[index], entry, `${path}[${index}]`));
  } else if (expected !== null && typeof expected === 'object') {
    assert.ok(actual !== null && typeof actual === 'object', `${path} should be an object`);
    for (const [key, value] of Object.entries(expected)) includesAll(actual[key], value, `${path}.${key}`);
  } else {
    assert.deepEqual(actual, expected, path);
  }
}

/** CSV text to objects keyed by column name. */
export function table(text) {
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  const source = text.replace(/^\uFEFF/, '');
  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];
    if (quoted) {
      if (char === '"' && source[index + 1] === '"') { cell += '"'; index += 1; }
      else if (char === '"') quoted = false;
      else cell += char;
    } else if (char === '"') quoted = true;
    else if (char === ',') { row.push(cell); cell = ''; }
    else if (char === '\n') { row.push(cell.replace(/\r$/, '')); rows.push(row); row = []; cell = ''; }
    else cell += char;
  }
  if (cell !== '' || row.length > 0) { row.push(cell); rows.push(row); }
  const [header, ...body] = rows;
  return body.map((cells) => Object.fromEntries(header.map((name, index) => [name, cells[index]])));
}

export const REVENUE_HEADER = [
  '日期', '時間', '交易類型', '訂單編號', '金流交易序號', '付款方式',
  '商品金額', '折扣金額', '運費', '實收金額', '禮物卡金額',
];

/**
 * Compares a revenue report with the documented format byte for byte: BOM, CRLF, no total row and
 * the eleven documented columns first. docs/revenue-report.md allows new columns only at the end.
 */
export function assertRevenue(bytes, rows) {
  assert.deepEqual([...bytes.subarray(0, 3)], [0xef, 0xbb, 0xbf], 'the file starts with one UTF-8 BOM');
  const text = bytes.subarray(3).toString('utf8');
  assert.ok(text.endsWith('\r\n'), 'the last line ends with CRLF');
  const lines = text.slice(0, -2).split('\r\n');
  assert.ok(!lines.some((line) => /[\r\n]/.test(line)), 'every line ends with CRLF');
  const expected = [REVENUE_HEADER, ...rows].map((row) => row.join(','));
  const documented = lines.map((line) => line.split(',').slice(0, REVENUE_HEADER.length).join(','));
  assert.deepEqual(documented, expected);
}
