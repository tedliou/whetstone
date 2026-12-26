import assert from "node:assert/strict";
import { before, test } from "node:test";
import { ALL_MISSIONS, data, finishMissions, has, ok, refused, startGame, uid } from "./lib.mjs";

const NOW = "2026-11-10 12:00";
let game;
before(async () => (game = await startGame()));
const claim = (player, id, now = NOW) => player.post(`/v2/missions/${id}/claim`, now);

test("missions: the list shows title, target, reward and progress of the daily missions", async () => {
  const player = await game.newPlayer(NOW);
  ok(await player.report("stage_clear", NOW, 2));
  const missions = await player.missions(NOW);
  for (const { id, title, target, reward } of data("missions")) {
    const progress = { daily_login: 1, daily_stage: 2 }[id] ?? 0;
    has(missions[id], { title, target, reward, progress, completed: progress >= target, claimed: false }, id);
  }
});

test("missions: login completes on the first contact of a day, also for a player who stays online past 05:00", async () => {
  const player = await game.newPlayer("2026-11-10 20:00");
  const token = await player.token("2026-11-10 20:00");
  const post = (now) => game.call("POST", "/v2/missions/daily_login/claim", { now, token });
  ok(await post("2026-11-11 04:59"));
  refused(await post("2026-11-11 04:59:59"), "MISSION_ALREADY_CLAIMED");
  ok(await post("2026-11-11 05:00"));
});

test("missions: stage and boss reports add up, count is 1 when left out", async () => {
  const player = await game.newPlayer(NOW);
  ok(await player.report("stage_clear", NOW, 3));
  ok(await player.report("stage_clear", NOW));
  has((await player.missions(NOW)).daily_stage, { progress: 4, completed: false });
  refused(await claim(player, "daily_stage"), "MISSION_NOT_COMPLETED");
  ok(await player.report("stage_clear", NOW));
  ok(await player.report("boss_win", NOW));
  const missions = await player.missions(NOW);
  has(missions.daily_stage, { progress: 5, completed: true });
  has(missions.daily_boss, { progress: 1, completed: true });
});

test("missions: a report counts for the game day in which it arrives", async () => {
  const player = await game.newPlayer("2026-11-10 23:00");
  ok(await player.report("boss_win", "2026-11-11 04:59:59"));
  has((await player.missions("2026-11-11 04:59:59")).daily_boss, { completed: true });
  ok(await player.report("stage_clear", "2026-11-11 05:00", 5));
  const next = await player.missions("2026-11-11 05:00");
  has(next.daily_boss, { completed: false, progress: 0 });
  has(next.daily_stage, { completed: true });
});

test("missions: reports with an unknown event, a bad count or an unknown player change nothing", async () => {
  const player = await game.newPlayer(NOW);
  for (const event of ["login", "shop_buy", "mission_claim", "nonsense"]) {
    refused(await player.report(event, NOW), "BAD_REQUEST", 400);
  }
  for (const count of [0, -1, 1.5, "3"]) refused(await player.report("stage_clear", NOW, count), "BAD_REQUEST", 400);
  const unknown = { player_id: "P99999999", event: "boss_win" };
  refused(await game.internal("/internal/events", NOW, unknown), "PLAYER_NOT_FOUND", 404);
  const missions = await player.missions(NOW);
  has(missions.daily_stage, { progress: 0 });
  has(missions.daily_shop, { progress: 0 });
});

test("missions: a free product completes the shop mission, one purchase of several counts once", async () => {
  const player = await game.newPlayer(NOW);
  has((await player.missions(NOW)).daily_shop, { progress: 0, completed: false });
  ok(await player.buy("daily_supply", NOW));
  has((await player.missions(NOW)).daily_shop, { progress: 1, completed: true });
  const buyer = await game.newPlayer(NOW);
  ok(await buyer.pay("gem_300", NOW));
  ok(await buyer.buy("stamina_potion", NOW, 5));
  has((await buyer.missions(NOW)).daily_shop, { progress: 1, completed: true });
});

test("missions: every reward arrives by mail and can be claimed once a day", async () => {
  const player = await game.newPlayer(NOW);
  await finishMissions(player, NOW);
  for (const { id, reward } of data("missions")) {
    has(ok(await claim(player, id)), { mission_id: id, reward });
    refused(await claim(player, id), "MISSION_ALREADY_CLAIMED");
    has((await player.mails(NOW))[0], { items: reward, claimed: false }, id);
  }
  refused(await claim(player, uid("mission")), "MISSION_NOT_FOUND", 404);
  assert.equal((await player.mails(NOW)).length, ALL_MISSIONS.length);
  assert.deepEqual(await player.gems(NOW), { free: 0, paid: 0 });
});

test("missions: full attendance opens after the other four are claimed, not just completed", async () => {
  const player = await game.newPlayer(NOW);
  await finishMissions(player, NOW);
  for (const id of ["daily_login", "daily_stage", "daily_boss"]) ok(await claim(player, id));
  refused(await claim(player, "daily_all"), "MISSION_NOT_COMPLETED");
  ok(await claim(player, "daily_shop"));
  has(ok(await claim(player, "daily_all")), { reward: [{ item: "free_gem", count: 30 }] });
});

test("missions: progress and claims reset at 05:00, finished but unclaimed rewards are gone", async () => {
  const player = await game.newPlayer(NOW);
  await finishMissions(player, NOW);
  ok(await claim(player, "daily_login"));
  has((await player.missions("2026-11-11 04:59")).daily_stage, { completed: true });
  const missions = await player.missions("2026-11-11 05:00");
  has(missions.daily_login, { completed: true, claimed: false });
  for (const id of ["daily_stage", "daily_boss", "daily_shop", "daily_all"]) {
    has(missions[id], { progress: 0, completed: false, claimed: false }, id);
  }
  refused(await claim(player, "daily_stage", "2026-11-11 05:00"), "MISSION_NOT_COMPLETED");
});
