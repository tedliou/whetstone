import assert from "node:assert/strict";
import { join } from "node:path";
import { before, test } from "node:test";
import { ok, refused, request, serve, startGame, tmp, uid } from "./lib.mjs";

const NOW = "2026-11-10 12:00";
let game;
before(async () => (game = await startGame()));
const login = (version, device = uid("device")) =>
  game.call("POST", "/v2/login", { now: NOW, key: null, body: { device_id: device, client_version: version } });

test("login: first login creates an account numbered P plus 8 digits, the same device returns to it", async () => {
  const device = uid("device");
  const first = ok(await login("2.3.0", device));
  assert.match(first.player_id, /^P\d{8}$/);
  assert.equal(first.is_new, true);
  const again = ok(await login("2.3.0", device));
  assert.equal(again.player_id, first.player_id);
  assert.equal(again.is_new, false);
  const other = ok(await login("2.3.0"));
  assert.match(other.player_id, /^P\d{8}$/);
  assert.notEqual(other.player_id, first.player_id);
});

test("login: a session lasts 24 hours", async () => {
  const { token } = ok(await login("2.3.0"));
  ok(await game.call("GET", "/v2/state", { now: "2026-11-11 11:59:59", token }));
  refused(await game.call("GET", "/v2/state", { now: "2026-11-11 12:00:00", token }), "UNAUTHORIZED", 401);
});

test("login: logging in again ends the previous session at once", async () => {
  const device = uid("device");
  const { token: older } = ok(await login("2.3.0", device));
  const { token: newer } = ok(await login("2.3.0", device));
  refused(await game.call("GET", "/v2/state", { now: NOW, token: older }), "UNAUTHORIZED", 401);
  ok(await game.call("GET", "/v2/state", { now: NOW, token: newer }));
});

test("login: clients below 1.8.0 get 426, 1.8.0 and later get in", async () => {
  for (const version of ["1.7.9", "1.7", "0.9.0"]) refused(await login(version), "CLIENT_TOO_OLD", 426);
  for (const version of ["1.8.0", "1.8", "1.10.0", "2.0.0", "3.1.4"]) ok(await login(version));
});

test("login: 1.x clients are sent to /v1/state, 2.0 and later to /v2/state", async () => {
  for (const version of ["1.8.0", "1.10.0", "1.99.99"]) {
    assert.equal(ok(await login(version)).state_path, "/v1/state");
  }
  for (const version of ["2.0.0", "2.3.0"]) assert.equal(ok(await login(version)).state_path, "/v2/state");
});

test("access: every player endpoint needs a valid token", async () => {
  const reads = ["/v1/state", "/v2/state", "/v2/signin", "/v2/missions", "/v2/mail", "/v2/shop"];
  const writes = [
    "/v2/signin",
    "/v2/missions/daily_login/claim",
    "/v2/mail/1/claim",
    "/v2/mail/claim-all",
    "/v2/mail/1/delete",
    "/v2/shop/buy",
  ];
  for (const token of [undefined, "not-a-token"]) {
    for (const path of reads) refused(await game.call("GET", path, { now: NOW, token }), "UNAUTHORIZED", 401);
    for (const path of writes) refused(await game.call("POST", path, { now: NOW, token }), "UNAUTHORIZED", 401);
  }
});

test("access: /internal needs the internal token, a player token does not help", async () => {
  const player = await game.newPlayer(NOW);
  const token = await player.token(NOW);
  const bodies = {
    "/internal/payments": { order_id: uid("GP"), player_id: player.id, pack_id: "gem_60" },
    "/internal/events": { player_id: player.id, event: "boss_win" },
  };
  for (const [path, body] of Object.entries(bodies)) {
    refused(await game.call("POST", path, { now: NOW, body, token }), "UNAUTHORIZED", 401);
    refused(await game.call("POST", path, { now: NOW, body, internal: "wrong-internal" }), "UNAUTHORIZED", 401);
  }
  assert.deepEqual(await player.gems(NOW), { free: 0, paid: 0 });
  assert.equal((await player.missions(NOW)).daily_boss.completed, false);
});

test("http: health check answers, unknown endpoints fail in the documented error format", async () => {
  ok(await game.call("GET", "/healthz"));
  const player = await game.newPlayer(NOW);
  refused(await player.get("/v2/nothing-here", NOW), "NOT_FOUND", 404);
});

test("time: in test mode GAME_NOW fixes the time, X-Debug-Now wins; no zone means Taipei, ISO 8601 zones are honoured", async () => {
  const server = await serve({ GAME_TEST_MODE: "1", GAME_DB: join(tmp, "fixed.db"), GAME_NOW: "2026-11-10 05:00" });
  const body = { device_id: uid("device"), client_version: "2.3.0" };
  const { token } = ok(await request(server.url, "POST", "/v2/login", { key: null, body }));
  const time = async (now) => ok(await request(server.url, "GET", "/v1/state", { token, now })).server_time;
  assert.equal(await time(), Date.parse("2026-11-10T05:00:00+08:00") / 1000);
  for (const now of ["2026-11-10 14:30", "2026-11-10T06:30:00Z", "2026-11-10T15:30:00+09:00"]) {
    assert.equal(await time(now), Date.UTC(2026, 10, 10, 6, 30) / 1000, now);
  }
  await server.stop();
});

test("config: production ignores X-Debug-Now and takes its own internal token only", async () => {
  const server = await serve({ GAME_INTERNAL_TOKEN: "live-secret-1", GAME_DB: join(tmp, "live.db") });
  const send = (method, path, options) => request(server.url, method, path, { now: "2020-01-01 12:00", ...options });
  const body = { device_id: uid("device"), client_version: "2.3.0" };
  const { token, player_id: id } = ok(await send("POST", "/v2/login", { key: null, body }));
  const { server_time: time } = ok(await send("GET", "/v1/state", { token }));
  assert.ok(Math.abs(time - Date.now() / 1000) < 60, `server time ${time}`);
  const payment = { order_id: "GP-LIVE-1", player_id: id, pack_id: "gem_60" };
  refused(await send("POST", "/internal/payments", { body: payment, internal: "test-internal" }), "UNAUTHORIZED", 401);
  ok(await send("POST", "/internal/payments", { body: payment, internal: "live-secret-1" }));
  await server.stop();
});

test("config: production refuses to start with GAME_NOW or without an internal token", async () => {
  const fixed = await serve({
    GAME_INTERNAL_TOKEN: "live-secret-1",
    GAME_NOW: "2026-11-10 12:00",
    GAME_DB: join(tmp, "refuse-1.db"),
  });
  assert.equal(fixed.url, undefined);
  assert.notEqual(fixed.exit, 0);
  const open = await serve({ GAME_DB: join(tmp, "refuse-2.db") });
  assert.equal(open.url, undefined);
  assert.notEqual(open.exit, 0);
});
