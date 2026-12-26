import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { addDays, at, finishMissions, ok, startGame, tmp, uid } from "./lib.mjs";

const HEAD = "\uFEFFledger_id,occurred_at,player_id,gem_type,change,balance_after,reason,ref_id";
const NOW = "2027-02-01 12:00";
function exported(game, month) {
  const file = join(tmp, `${uid("ledger")}.csv`);
  const result = game.ops(NOW, "ledger", "--month", month, "--out", file);
  assert.equal(result.code, 0, result.err);
  return readFileSync(file, "utf8");
}
/** Bytes the finance import expects; numbers may skip but only go up. */
function assertCsv(text, rows) {
  const ids = text.split("\r\n").slice(1, -1).map((line) => Number(line.split(",")[0]));
  assert.ok(ids.every((id, index) => Number.isInteger(id) && id > (ids[index - 1] ?? 0)), `ids ${ids}`);
  assert.equal(text, [HEAD, ...rows.map((row, index) => [ids[index], ...row].join(",")), ""].join("\r\n"));
}

test("ledger: the CSV matches the documented format byte for byte, with every reason", async () => {
  const game = await startGame();
  const player = await game.newPlayer(at("2026-11-01"));
  for (let day = 0; day < 6; day += 1) ok(await player.post("/v2/signin", at(addDays("2026-11-01", day))));
  const [signin, milestone] = ok(await player.post("/v2/signin", at("2026-11-07"))).mail_ids;
  await finishMissions(player, at("2026-11-07"));
  for (const id of ["login", "stage", "boss", "shop"]) ok(await player.post(`/v2/missions/daily_${id}/claim`, at("2026-11-07")));
  const mission = ok(await player.post("/v2/missions/daily_all/claim", at("2026-11-07"))).mail_id;
  const sent = game.ops(at("2026-11-07"), "grant", "--batch", "mt-1", "--players", player.id, "--items", "gold:1,free_gem:100",
    "--title", "補償", "--message", "補償", "--operator", "小安");
  assert.equal(sent.code, 0, sent.err);
  const [{ mail_id: ops }] = await player.mails("2026-11-07 12:01");
  for (const [second, mail] of [signin, milestone, mission, ops].entries()) {
    ok(await player.post(`/v2/mail/${mail}/claim`, `2026-11-08 09:00:0${second}`));
  }
  ok(await player.pay("gem_60", "2026-11-10 12:00", "GP-000010"));
  ok(await player.pay("gem_60", "2026-11-10 12:01", "GP-000011"));
  const first = ok(await player.buy("summon_ticket", "2026-11-10 12:05", 2)).purchase_id;
  const second = ok(await player.buy("stamina_potion", "2026-11-10 12:06")).purchase_id;
  ok(await player.buy("daily_supply", "2026-11-10 12:07"));

  const day = "2026-11-08 09:00:0";
  const id = player.id;
  assertCsv(exported(game, "2026-11"), [
    [`${day}0`, id, "free", 30, 30, "reward_signin", `mail:${signin}`],
    [`${day}1`, id, "free", 50, 80, "reward_signin", `mail:${milestone}`],
    [`${day}2`, id, "free", 30, 110, "reward_mission", `mail:${mission}`],
    [`${day}3`, id, "free", 100, 210, "reward_ops", `mail:${ops}`],
    ["2026-11-10 12:00:00", id, "paid", 60, 60, "topup", "order:GP-000010"],
    ["2026-11-10 12:00:00", id, "free", 60, 270, "topup_bonus", "order:GP-000010"],
    ["2026-11-10 12:01:00", id, "paid", 60, 120, "topup", "order:GP-000011"],
    ["2026-11-10 12:05:00", id, "free", -270, 0, "shop_buy", `purchase:${first}`],
    ["2026-11-10 12:05:00", id, "paid", -30, 90, "shop_buy", `purchase:${first}`],
    ["2026-11-10 12:06:00", id, "paid", -50, 40, "shop_buy", `purchase:${second}`],
  ]);
  const check = game.ops(NOW, "check-ledger");
  assert.equal(check.code, 0, check.out);
});

test("ledger: months are calendar months in Taipei, rewards count when claimed, an empty month is one line", async () => {
  const game = await startGame();
  const player = await game.newPlayer(at("2026-10-31"));
  ok(await player.pay("gem_300", "2026-10-31 23:59:59", "GP-000001"));
  ok(await player.pay("gem_60", "2026-11-01 00:00:00", "GP-000002"));
  await finishMissions(player, "2026-11-30 12:00");
  for (const id of ["login", "stage", "boss", "shop"]) ok(await player.post(`/v2/missions/daily_${id}/claim`, at("2026-11-30")));
  const mail = ok(await player.post("/v2/missions/daily_all/claim", at("2026-11-30"))).mail_id;
  ok(await player.pay("gem_60", "2026-11-30 23:59:59", "GP-000003"));
  ok(await player.post(`/v2/mail/${mail}/claim`, "2026-12-01 00:00:00"));
  const id = player.id;
  assertCsv(exported(game, "2026-10"), [
    ["2026-10-31 23:59:59", id, "paid", 300, 300, "topup", "order:GP-000001"],
    ["2026-10-31 23:59:59", id, "free", 300, 300, "topup_bonus", "order:GP-000001"],
  ]);
  assertCsv(exported(game, "2026-11"), [
    ["2026-11-01 00:00:00", id, "paid", 60, 360, "topup", "order:GP-000002"],
    ["2026-11-01 00:00:00", id, "free", 60, 360, "topup_bonus", "order:GP-000002"],
    ["2026-11-30 23:59:59", id, "paid", 60, 420, "topup", "order:GP-000003"],
  ]);
  assertCsv(exported(game, "2026-12"), [
    ["2026-12-01 00:00:00", id, "free", 30, 390, "reward_mission", `mail:${mail}`],
  ]);
  assert.equal(exported(game, "2027-01"), `${HEAD}\r\n`);
});

test("ledger: summary gives opening, closing and the subtotal of each reason", async () => {
  const game = await startGame();
  const [one, two] = [await game.newPlayer(at("2026-10-20")), await game.newPlayer(at("2026-10-20"))];
  ok(await one.pay("gem_300", at("2026-10-20")));
  ok(await one.pay("gem_300", at("2026-11-02")));
  ok(await two.pay("gem_60", at("2026-11-03")));
  ok(await one.buy("growth_box", at("2026-11-04")));
  ok(await two.buy("stamina_potion", at("2026-11-05")));
  ok(await two.pay("gem_980", at("2026-12-01")));
  const { code, out } = game.ops(NOW, "summary", "--month", "2026-11");
  assert.equal(code, 0);
  const [, free, paid] = /(免費[^]*)(付費[^]*)/.exec(out);
  assert.match(free, /期初\D*300\b[^\n]*期末\D*10\b/);
  assert.match(free, /topup_bonus\D*\+?80\b/);
  assert.match(free, /shop_buy\s*-370\b/);
  assert.match(paid, /期初\D*300\b[^\n]*期末\D*300\b/);
  assert.match(paid, /topup\D*\+?360\b/);
  assert.match(paid, /shop_buy\s*-360\b/);
  assert.match(paid, /203\b/); // NT$170 + NT$33 received in November
});
