import assert from "node:assert/strict";
import { before, test } from "node:test";
import { addDays, at, has, ok, startGame } from "./lib.mjs";

const NOW = "2026-11-10 12:00";
let game;
before(async () => (game = await startGame()));

test("v1 state: a 1.x client gets exactly the documented example, playing through /v2", async () => {
  const player = await game.newPlayer(NOW, "1.8.0");
  ok(await player.pay("gem_60", NOW));
  ok(await player.post("/v2/signin", NOW));
  ok(await player.post("/v2/mail/claim-all", NOW));
  ok(await player.post("/v2/missions/daily_login/claim", NOW));
  has(ok(await player.get("/v1/state", NOW)), {
    uid: "P00000001",
    name: "旅人00000001",
    gem: 120,
    gold: 1000,
    sign_today: 1,
    sign_days: 1,
    sign_streak: 1,
    badges: "",
    mail_count: 1,
    mission_done: 1,
    mission_total: 5,
    server_time: 1794283200,
    reset_time: 1794344400,
  });
});

test("v1 state: streak, badges, red dot and mission count follow their documented meaning", async () => {
  const player = await game.newPlayer(at("2026-11-01"), "1.9.2");
  const v1 = async (now) => ok(await player.get("/v1/state", now));
  has(await v1(at("2026-11-01")), { gem: 0, gold: 0, sign_today: 0, sign_days: 0, sign_streak: 0, mail_count: 0 });
  for (let day = 0; day < 30; day += 1) ok(await player.post("/v2/signin", at(addDays("2026-11-01", day))));
  const now = "2026-12-01 05:00";
  has(await v1("2026-12-01 04:59:59"), { sign_today: 1, sign_days: 30, sign_streak: 30, mail_count: 34 });
  ok(await player.report("boss_win", now));
  ok(await player.post("/v2/missions/daily_boss/claim", now));
  has(await v1(now), {
    sign_today: 0,
    sign_days: 0,
    sign_streak: 30,
    badges: "streak_7,streak_30",
    mission_done: 2,
    mail_count: 35,
    reset_time: Date.parse("2026-12-02T05:00:00+08:00") / 1000,
  });
  has(await v1("2026-12-01 12:00"), { mail_count: 34 });
  has(await v1("2026-12-02 05:00"), { sign_streak: 0, mission_done: 1, badges: "streak_7,streak_30" });
});

test("v2 state: gems by kind, bag, sign-in, missions and mailbox at a glance", async () => {
  const player = await game.newPlayer(NOW);
  ok(await player.pay("gem_300", NOW));
  ok(await player.buy("gold_bag", NOW));
  ok(await player.post("/v2/signin", NOW));
  ok(await player.post("/v2/missions/daily_shop/claim", NOW));
  const state = await player.state(NOW);
  has(state, {
    player: { id: player.id, badges: [] },
    gems: { free: 200, paid: 300 },
    bag: [{ item: "gold", count: 20000 }],
    signin: { signed_today: true, signed_days: 1, streak: 1 },
    missions: { completed: 2, claimable: 1, total: 5 },
    mailbox: { unclaimed: 2, limit: 100 },
  });
  assert.equal(Date.parse(state.server_time), Date.parse("2026-11-10T12:00:00+08:00"));
  assert.equal(Date.parse(state.resets_at), Date.parse("2026-11-11T05:00:00+08:00"));
});
