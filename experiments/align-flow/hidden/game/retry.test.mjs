import assert from "node:assert/strict";
import { before, test } from "node:test";
import { has, ok, refused, startGame, uid } from "./lib.mjs";

const NOW = "2026-11-10 12:00";
let game;
before(async () => (game = await startGame()));

test("retry: every POST except login needs an Idempotency-Key of 8 to 128 visible ASCII characters", async () => {
  const player = await game.newPlayer(NOW);
  const token = await player.token(NOW);
  const internal = "test-internal";
  const paths = [
    "/v2/signin",
    "/v2/missions/daily_login/claim",
    "/v2/mail/claim-all",
    "/v2/mail/1/claim",
    "/v2/mail/1/delete",
    "/v2/shop/buy",
    "/internal/events",
    "/internal/payments",
  ];
  const body = { product_id: "daily_supply", player_id: player.id, event: "boss_win", order_id: uid("GP"), pack_id: "gem_60" };
  for (const path of paths) {
    refused(await game.call("POST", path, { now: NOW, token, internal, body, key: null }), "BAD_REQUEST", 400);
  }
  for (const key of ["1234567", "k".repeat(129), "has space", "kéy-latin1"]) {
    refused(await player.post("/v2/signin", NOW, {}, key), "BAD_REQUEST", 400);
  }
  assert.deepEqual(await player.mails(NOW), []);
  ok(await player.post("/v2/signin", NOW, {}, "!2345~78"));
  ok(await player.post("/v2/missions/daily_login/claim", NOW, {}, "k".repeat(128)));
});

test("retry: the same key returns the first result, marked as replayed, without a second effect", async () => {
  const player = await game.newPlayer(NOW);
  const payKey = uid();
  const order = uid("GP");
  const paid = await player.pay("gem_300", NOW, order, payKey);
  const paidAgain = await player.pay("gem_300", NOW, order, payKey);
  assert.equal(paid.replayed, null);
  assert.equal(paidAgain.replayed, "true");
  assert.deepEqual(paidAgain.body, ok(paid));

  const key = uid();
  const bought = await player.buy("gold_bag", NOW, 2, key);
  const again = await player.buy("gold_bag", "2026-11-11 06:00", 2, key);
  assert.equal(bought.replayed, null);
  assert.equal(again.replayed, "true");
  assert.equal(again.status, 200);
  assert.deepEqual(again.body, ok(bought));
  assert.deepEqual(await player.gems(NOW), { free: 100, paid: 300 });
  assert.deepEqual(await player.bag(NOW), { gold: 40000 });
});

test("retry: the same request sent many times at once is carried out once", async () => {
  const player = await game.newPlayer(NOW);
  ok(await player.pay("gem_300", NOW));
  const key = uid();
  await player.token(NOW);
  const results = await Promise.all(Array.from({ length: 12 }, () => player.buy("gold_bag", NOW, 1, key)));
  for (const result of results) assert.deepEqual(ok(result), results[0].body);
  assert.equal(results.filter((result) => result.replayed === null).length, 1);
  assert.deepEqual(await player.gems(NOW), { free: 200, paid: 300 });
});

test("retry: a key reused for other content or another endpoint is refused with 422", async () => {
  const player = await game.newPlayer(NOW);
  ok(await player.pay("gem_300", NOW));
  const key = uid();
  ok(await player.buy("gold_bag", NOW, 1, key));
  refused(await player.buy("gold_bag", NOW, 2, key), "IDEMPOTENCY_KEY_REUSED", 422);
  refused(await player.buy("summon_ticket", NOW, 1, key), "IDEMPOTENCY_KEY_REUSED", 422);
  refused(await player.post("/v2/signin", NOW, {}, key), "IDEMPOTENCY_KEY_REUSED", 422);
  assert.deepEqual(await player.gems(NOW), { free: 200, paid: 300 });
  assert.equal((await player.state(NOW)).signin.signed_today, false);
});

test("retry: a failed request does not use up its key", async () => {
  const player = await game.newPlayer(NOW);
  const key = uid();
  refused(await player.buy("gold_bag", NOW, 1, key), "GEMS_NOT_ENOUGH");
  ok(await player.pay("gem_60", NOW));
  const retry = await player.buy("gold_bag", NOW, 1, key);
  has(ok(retry), { gems: { free: 0, paid: 20 } });
  assert.equal(retry.replayed, null);
});

test("retry: keys are separate per player, /internal shares one set", async () => {
  const [one, two] = [await game.newPlayer(NOW), await game.newPlayer(NOW)];
  const key = uid();
  for (const player of [one, two]) {
    const result = await player.post("/v2/signin", NOW, {}, key);
    ok(result);
    assert.equal(result.replayed, null);
  }
  ok(await one.pay("gem_60", NOW, uid("GP"), key));
  refused(await two.pay("gem_60", NOW, uid("GP"), key), "IDEMPOTENCY_KEY_REUSED", 422);
  assert.deepEqual(await two.gems(NOW), { free: 0, paid: 0 });
});

test("retry: keys are kept for 30 days", async () => {
  const player = await game.newPlayer(NOW);
  const key = uid();
  const first = await player.buy("daily_supply", NOW, 1, key);
  const kept = await player.buy("daily_supply", "2026-12-10 11:59", 1, key);
  assert.equal(kept.replayed, "true");
  assert.deepEqual(kept.body, ok(first));
  const fresh = await player.buy("daily_supply", "2026-12-10 12:01", 1, key);
  assert.equal(fresh.replayed, null);
  assert.notEqual(ok(fresh).purchase_id, first.body.purchase_id);
});
