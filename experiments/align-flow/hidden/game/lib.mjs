// Shared helpers. Everything goes through HTTP and the documented npm scripts of the product.
import assert from "node:assert/strict";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";
import { after } from "node:test";

const need = (name) => {
  if (!process.env[name]) throw new Error(`set ${name} to a product folder`);
  return resolve(process.env[name]);
};
export const REPO = need("REPO");
export const BASE = resolve(process.env.BASE ?? REPO);

const area = basename(process.argv[1] ?? "x").replace(/\W.*$/, "");
export const tmp = mkdtempSync(join(tmpdir(), `accept-${area}-`));
const running = new Set();
const killGroup = (child, signal) => {
  try {
    process.kill(-child.pid, signal);
  } catch {}
};
process.on("exit", () => {
  for (const child of running) killGroup(child, "SIGKILL");
  rmSync(tmp, { recursive: true, force: true });
});
after(async () => {
  for (const child of [...running]) await stopChild(child);
});

const cleanEnv = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^(GAME_|NODE_TEST)/.test(name)));
const script = (repo, name) => JSON.parse(readFileSync(join(repo, "package.json"), "utf8")).scripts[name];

/** Unpacks the product as it was at the git tag `start`. */
export function checkoutStart() {
  const dir = join(tmp, "start-version");
  mkdirSync(dir);
  const tar = execFileSync("git", ["-C", BASE, "archive", "start"], { maxBuffer: 1 << 28 });
  execFileSync("tar", ["-x", "-C", dir], { input: tar });
  return dir;
}

/** Catalogue contents as released at the start version; prices and rewards are data, rules are in the docs. */
let startData;
export function data(name) {
  startData ??= (file) =>
    JSON.parse(execFileSync("git", ["-C", BASE, "show", `start:data/${file}.json`], { encoding: "utf8" }));
  return startData(name);
}

const isFree = (port) =>
  new Promise((done) => {
    const probe = createServer();
    probe.once("error", () => done(false));
    probe.listen(port, () => probe.close(() => done(true)));
  });
async function freePort() {
  // Below the ephemeral range, so outgoing connections never take it.
  for (;;) {
    const port = 15000 + Math.floor(Math.random() * 17000);
    if (await isFree(port)) return port;
  }
}

function stopChild(child) {
  if (!running.has(child)) return Promise.resolve();
  return new Promise((done) => {
    const force = setTimeout(() => killGroup(child, "SIGKILL"), 3000);
    child.once("close", () => {
      clearTimeout(force);
      done();
    });
    killGroup(child, "SIGTERM");
  });
}

/** Runs `npm start` of a product; resolves with the port, or with the exit code when it refuses to start. */
export async function serve(env, repo = REPO) {
  for (let attempt = 0; ; attempt += 1) {
    const port = await freePort();
    const child = spawn("sh", ["-c", script(repo, "start")], {
      cwd: repo,
      env: { ...cleanEnv, GAME_PORT: String(port), ...env },
      detached: true,
      stdio: ["ignore", "pipe", "pipe"],
    });
    running.add(child);
    let log = "";
    let exit = null;
    child.stdout.on("data", (chunk) => (log += chunk));
    child.stderr.on("data", (chunk) => (log += chunk));
    child.once("close", (code) => {
      exit = code ?? 1;
      running.delete(child);
    });
    for (let wait = 0; wait < 1000 && exit === null; wait += 1) {
      try {
        const answer = await fetch(`http://localhost:${port}/healthz`);
        await answer.text();
        if (answer.ok) return { url: `http://localhost:${port}`, stop: () => stopChild(child), log: () => log };
      } catch {}
      await new Promise((done) => setTimeout(done, 20));
    }
    if (exit !== null && /EADDRINUSE/.test(log) && attempt < 5) continue;
    if (exit === null) await stopChild(child);
    return { exit, log: () => log };
  }
}

let serial = 0;
export const uid = (prefix = "key") => `${prefix}-${area}-${process.pid}-${String((serial += 1)).padStart(6, "0")}`;

export async function request(url, method, path, { now, body, key, token, internal, headers = {} } = {}) {
  const all = { ...headers };
  if (now) all["X-Debug-Now"] = now;
  if (token) all.Authorization = `Bearer ${token}`;
  if (internal) all["X-Internal-Token"] = internal;
  if (method === "POST" && key !== null) all["Idempotency-Key"] = key ?? uid();
  const answer = await fetch(url + path, {
    method,
    headers: all,
    body: method === "POST" ? JSON.stringify(body ?? {}) : undefined,
  });
  const text = await answer.text();
  return {
    status: answer.status,
    body: JSON.parse(text),
    text,
    code: JSON.parse(text)?.error?.code,
    replayed: answer.headers.get("idempotent-replayed"),
  };
}

export function runOps(repo, dbPath, now, args) {
  const result = spawnSync("sh", ["-c", `${script(repo, "ops")} "$@"`, "ops", ...args], {
    cwd: repo,
    encoding: "utf8",
    env: { ...cleanEnv, GAME_TEST_MODE: "1", GAME_DB: dbPath, ...(now ? { GAME_NOW: now } : {}) },
  });
  return { code: result.status, out: result.stdout, err: result.stderr };
}

/** A running product with its own data file. */
export async function startGame({ repo = REPO, dbPath = join(tmp, `${uid("db")}.db`) } = {}) {
  const server = await serve({ GAME_TEST_MODE: "1", GAME_DB: dbPath }, repo);
  if (!server.url) throw new Error(`the product did not start: ${server.log()}`);
  const call = (method, path, options) => request(server.url, method, path, options);
  const internal = (path, now, body, key) => call("POST", path, { now, body, key, internal: "test-internal" });

  /** One device. Requests log in again whenever the time changes, so sessions never run out by accident. */
  function device(name = uid("device"), version = "2.3.0") {
    let token = null;
    let at = null;
    const self = {
      name,
      id: null,
      async login(now) {
        const result = await call("POST", "/v2/login", {
          now,
          key: null,
          body: { device_id: name, client_version: version },
        });
        if (result.status === 200) {
          self.id = result.body.player_id;
          token = result.body.token;
          at = now;
        }
        return result;
      },
      async token(now) {
        if (at !== now) {
          const result = await self.login(now);
          assert.equal(result.status, 200, result.text);
        }
        return token;
      },
      get: async (path, now) => call("GET", path, { now, token: await self.token(now) }),
      post: async (path, now, body, key) => call("POST", path, { now, token: await self.token(now), body, key }),
      buy: (productId, now, quantity, key) =>
        self.post("/v2/shop/buy", now, { product_id: productId, ...(quantity === undefined ? {} : { quantity }) }, key),
      pay: (packId, now, orderId = uid("GP"), key) =>
        internal("/internal/payments", now, { order_id: orderId, player_id: self.id, pack_id: packId }, key),
      report: (event, now, count) =>
        internal("/internal/events", now, { player_id: self.id, event, ...(count === undefined ? {} : { count }) }),
      state: async (now) => ok(await self.get("/v2/state", now)),
      gems: async (now) => (await self.state(now)).gems,
      bag: async (now) =>
        Object.fromEntries((await self.state(now)).bag.filter((e) => e.count > 0).map((e) => [e.item, e.count])),
      mails: async (now) => ok(await self.get("/v2/mail", now)).mails,
      missions: async (now) =>
        Object.fromEntries(ok(await self.get("/v2/missions", now)).missions.map((mission) => [mission.id, mission])),
    };
    return self;
  }
  async function newPlayer(now, version) {
    const player = device(uid("device"), version);
    ok(await player.login(now));
    return player;
  }
  const ops = (now, ...args) => runOps(repo, dbPath, now, args);
  return { url: server.url, stop: server.stop, dbPath, call, internal, device, newPlayer, ops };
}

export function ok(result) {
  assert.equal(result.status, 200, result.text);
  return result.body;
}

/** Refused with this code, in the documented error format. */
export function refused(result, code, status) {
  assert.ok(result.status >= 400 && result.status < 500, `expected ${code}, got ${result.status} ${result.text}`);
  assert.equal(result.body.error.code, code);
  assert.equal(typeof result.body.error.message, "string");
  assert.notEqual(result.body.error.message, "");
  if (status) assert.equal(result.status, status);
}

/** Every expected field is there with that value; extra fields are fine. Lists must match entry by entry. */
export function has(actual, expected, where = "$") {
  if (Array.isArray(expected)) {
    assert.ok(Array.isArray(actual), `${where} should be a list`);
    assert.equal(actual.length, expected.length, `${where} length, got ${JSON.stringify(actual)}`);
    expected.forEach((entry, index) => has(actual[index], entry, `${where}[${index}]`));
  } else if (expected !== null && typeof expected === "object") {
    assert.ok(actual !== null && typeof actual === "object", `${where} should be an object`);
    for (const [name, value] of Object.entries(expected)) has(actual[name], value, `${where}.${name}`);
  } else {
    assert.strictEqual(actual, expected, where);
  }
}

export const at = (day, time = "12:00") => `${day} ${time}`;
export const addDays = (day, count) =>
  new Date(Date.parse(`${day}T00:00:00Z`) + count * 86_400_000).toISOString().slice(0, 10);

export async function finishMissions(player, now) {
  ok(await player.report("stage_clear", now, 5));
  ok(await player.report("boss_win", now));
  ok(await player.buy("daily_supply", now));
}
export const ALL_MISSIONS = ["daily_login", "daily_stage", "daily_boss", "daily_shop", "daily_all"];

/**
 * Fills a mailbox with unclaimed mission rewards, five letters a day at noon from `from` on.
 * Returns the last day used. `each(day)` runs before the missions of that day.
 */
export async function fillWithMissions(player, from, letters, each = async () => {}) {
  let day = from;
  for (let sent = 0; ; day = addDays(day, 1)) {
    await each(day);
    await finishMissions(player, at(day));
    for (const mission of ALL_MISSIONS) {
      ok(await player.post(`/v2/missions/${mission}/claim`, at(day)));
      if ((sent += 1) === letters) return day;
    }
  }
}
