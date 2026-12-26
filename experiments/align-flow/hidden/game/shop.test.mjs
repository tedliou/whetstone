import assert from "node:assert/strict";
import { before, test } from "node:test";
import { data, has, ok, refused, startGame, uid } from "./lib.mjs";

const NOW = "2026-11-10 12:00";
let game;
before(async () => (game = await startGame()));
async function rich(now, packs = ["gem_6480"]) {
  const player = await game.newPlayer(now);
  for (const pack of packs) ok(await player.pay(pack, now));
  return player;
}
const listing = async (player, now) => ok(await player.get("/v2/shop", now)).products;
const find = (products, id) => products.find((product) => product.id === id);

test("shop: the list shows price, contents, limit and what is left to buy", async () => {
  const player = await rich(NOW);
  ok(await player.buy("stamina_potion", NOW, 2));
  const products = await listing(player, NOW);
  for (const { id, name, price, items, limit, sale_from: from } of data("shop")) {
    if (from) continue;
    const remaining = limit ? limit.count - (id === "stamina_potion" ? 2 : 0) : null;
    has(find(products, id), { name, price, items, limit, remaining }, id);
  }
});

test("shop: free gems are spent first, paid gems cover only the rest", async () => {
  const player = await rich(NOW, ["gem_300"]);
  has(ok(await player.buy("gold_bag", NOW, 2)), { spent: { free: 200, paid: 0 }, gems: { free: 100, paid: 300 } });
  has(ok(await player.buy("summon_ticket", NOW)), { spent: { free: 100, paid: 50 }, gems: { free: 0, paid: 250 } });
  has(ok(await player.buy("gold_bag", NOW)), { spent: { free: 0, paid: 100 }, gems: { free: 0, paid: 150 } });
  assert.deepEqual(await player.gems(NOW), { free: 0, paid: 150 });
});

test("shop: without enough gems nothing happens at all, with exactly enough the purchase goes through", async () => {
  const player = await rich(NOW, ["gem_60"]);
  refused(await player.buy("stamina_potion", NOW, 3), "GEMS_NOT_ENOUGH");
  assert.deepEqual(await player.gems(NOW), { free: 60, paid: 60 });
  assert.deepEqual(await player.bag(NOW), {});
  assert.equal(find(await listing(player, NOW), "stamina_potion").remaining, 5);
  assert.equal((await player.missions(NOW)).daily_shop.completed, false);
  ok(await player.pay("gem_300", NOW));
  has(ok(await player.buy("growth_box", NOW)), { gems: { free: 0, paid: 40 } });
  refused(await player.buy("stamina_potion", NOW), "GEMS_NOT_ENOUGH");
});

test("shop: items go straight to the bag, multiplied by the quantity, without a letter", async () => {
  const player = await rich(NOW);
  ok(await player.buy("growth_box", NOW, 2));
  ok(await player.buy("starter_box", NOW));
  ok(await player.buy("summon_ticket", NOW, 3));
  assert.deepEqual(await player.bag(NOW), {
    exp_book_large: 20,
    enhance_stone: 100,
    summon_ticket: 8,
    stamina_potion: 5,
  });
  assert.deepEqual(await player.mails(NOW), []);
});

test("shop: quantity is a whole number from 1 to 99, 1 when left out", async () => {
  const player = await rich(NOW, ["gem_6480"]);
  for (const quantity of [0, -1, 1.5, "2", 100]) {
    refused(await player.buy("gold_bag", NOW, quantity), "BAD_REQUEST", 400);
  }
  refused(await player.buy(uid("product"), NOW), "PRODUCT_NOT_FOUND", 404);
  assert.deepEqual(await player.gems(NOW), { free: 6480, paid: 6480 });
  has(ok(await player.buy("gold_bag", NOW)), { quantity: 1, spent: { free: 100, paid: 0 } });
  has(ok(await player.buy("gold_bag", NOW, 99)), { quantity: 99, spent: { free: 6380, paid: 3520 } });
  assert.deepEqual(await player.bag(NOW), { gold: 2_000_000 });
});

test("shop: a daily limit counts pieces and resets at 05:00", async () => {
  const player = await rich(NOW);
  refused(await player.buy("stamina_potion", NOW, 6), "PURCHASE_LIMIT");
  ok(await player.buy("stamina_potion", NOW, 3));
  refused(await player.buy("stamina_potion", NOW, 3), "PURCHASE_LIMIT");
  ok(await player.buy("stamina_potion", NOW, 2));
  ok(await player.buy("daily_supply", NOW));
  refused(await player.buy("stamina_potion", "2026-11-11 04:59:59"), "PURCHASE_LIMIT");
  refused(await player.buy("daily_supply", "2026-11-11 04:59:59"), "PURCHASE_LIMIT");
  ok(await player.buy("stamina_potion", "2026-11-11 05:00", 5));
  ok(await player.buy("daily_supply", "2026-11-11 05:00"));
});

test("shop: a monthly limit resets with the game month, on the 1st at 05:00", async () => {
  const player = await rich("2026-11-02 12:00");
  ok(await player.buy("growth_box", "2026-11-02 12:00"));
  ok(await player.buy("growth_box", "2026-11-29 12:00"));
  refused(await player.buy("growth_box", "2026-12-01 04:59:59"), "PURCHASE_LIMIT");
  assert.equal(find(await listing(player, "2026-12-01 04:59:59"), "growth_box").remaining, 0);
  ok(await player.buy("growth_box", "2026-12-01 05:00", 2));
  refused(await player.buy("growth_box", "2026-12-01 05:00"), "PURCHASE_LIMIT");
});

test("shop: a once-only product stays bought for good, for that player only", async () => {
  const player = await rich(NOW);
  refused(await player.buy("starter_box", NOW, 2), "PURCHASE_LIMIT");
  ok(await player.buy("starter_box", NOW));
  refused(await player.buy("starter_box", "2028-03-15 12:00"), "PURCHASE_LIMIT");
  ok(await (await rich(NOW)).buy("starter_box", NOW));
});

test("shop: a limited-time product is on sale from its start time until just before its end time", async () => {
  const player = await rich("2026-12-18 04:59:59");
  const other = await rich("2026-12-18 04:59:59");
  const shown = async (now) => Boolean(find(await listing(player, now), "winter_box_2026"));
  assert.equal(await shown("2026-12-18 04:59:59"), false);
  refused(await player.buy("winter_box_2026", "2026-12-18 04:59:59"), "PRODUCT_NOT_ON_SALE");
  assert.equal(await shown("2026-12-18 05:00:00"), true);
  has(ok(await player.buy("winter_box_2026", "2026-12-18 05:00:00")), { spent: { free: 980, paid: 0 } });
  refused(await player.buy("winter_box_2026", "2027-01-04 04:59:59"), "PURCHASE_LIMIT");
  assert.equal(await shown("2027-01-04 04:59:59"), true);
  assert.equal(await shown("2027-01-04 05:00:00"), false);
  refused(await other.buy("winter_box_2026", "2027-01-04 05:00:00"), "PRODUCT_NOT_ON_SALE");
});

test("payment: the first purchase of each pack doubles it, later ones give the regular bonus", async () => {
  const player = await game.newPlayer(NOW);
  const total = { free: 0, paid: 0 };
  for (const { id, paid_gems: paid, bonus_gems: bonus } of data("topup")) {
    has(ok(await player.pay(id, NOW)), { paid_gems: paid, free_gems: paid, first_purchase: true, duplicate: false });
    has(ok(await player.pay(id, NOW)), { paid_gems: paid, free_gems: bonus, first_purchase: false });
    total.free += paid + bonus;
    total.paid += paid * 2;
    assert.deepEqual(await player.gems(NOW), total, id);
  }
  assert.deepEqual(await player.mails(NOW), []);
});

test("payment: an order is booked once however often it is notified", async () => {
  const player = await game.newPlayer(NOW);
  const order = uid("GP");
  has(ok(await player.pay("gem_300", NOW, order)), { order_id: order, duplicate: false });
  has(ok(await player.pay("gem_300", NOW, order)), { order_id: order, duplicate: true });
  has(ok(await player.pay("gem_300", "2027-03-01 12:00", order)), { duplicate: true });
  refused(await player.pay("gem_60", NOW, order), "ORDER_CONFLICT");
  const other = await game.newPlayer(NOW);
  refused(await other.pay("gem_300", NOW, order), "ORDER_CONFLICT");
  assert.deepEqual(await player.gems(NOW), { free: 300, paid: 300 });
  assert.deepEqual(await other.gems(NOW), { free: 0, paid: 0 });
});

test("payment: an unknown pack or player books nothing and leaves the order open", async () => {
  const player = await game.newPlayer(NOW);
  const order = uid("GP");
  refused(await player.pay("gem_1", NOW, order), "PACK_NOT_FOUND", 404);
  const body = { order_id: order, player_id: "P99999999", pack_id: "gem_60" };
  refused(await game.internal("/internal/payments", NOW, body), "PLAYER_NOT_FOUND", 404);
  has(ok(await player.pay("gem_60", NOW, order)), { duplicate: false, first_purchase: true });
});
