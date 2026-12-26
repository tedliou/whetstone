import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { before, test } from "node:test";
import { at, fillWithMissions, has, ok, refused, startGame, tmp, uid } from "./lib.mjs";

const NOW = "2026-11-10 12:00";
let game;
before(async () => (game = await startGame()));
const code = (result, expected) => assert.equal(result.code, expected, result.out + result.err);
const grant = (batch, players, { now = NOW, items = "gold:5000,free_gem:100", title = "維護補償", message = "感謝耐心等候", operator = "小安", more = [] } = {}) =>
  game.ops(now, "grant", "--batch", batch, "--items", items, "--title", title, "--message", message,
    ...(operator ? ["--operator", operator] : []), "--players", players.map((p) => p.id ?? p).join(","), ...more);
const REWARD = [{ item: "gold", count: 5000 }, { item: "free_gem", count: 100 }];

test("grant: a list file reaches each player once by mail, blanks, comments and duplicates are ignored", async () => {
  const [one, two] = [await game.newPlayer(NOW), await game.newPlayer(NOW)];
  const file = join(tmp, "players.txt");
  writeFileSync(file, `# 補償名單\n${one.id}\n\n${two.id}\n${one.id}\n# ${one.id}\n`);
  code(game.ops(NOW, "grant", "--batch", uid("mt"), "--file", file, "--items", "gold:5000,free_gem:100",
    "--title", "維護補償", "--message", "感謝耐心等候", "--operator", "小安"), 0);
  for (const player of [one, two]) {
    has(await player.mails(NOW), [{ title: "維護補償", message: "感謝耐心等候", items: REWARD, claimed: false }]);
    assert.deepEqual(await player.gems(NOW), { free: 0, paid: 0 });
    ok(await player.post("/v2/mail/claim-all", NOW));
    assert.deepEqual(await player.gems(NOW), { free: 100, paid: 0 });
    assert.deepEqual(await player.bag(NOW), { gold: 5000 });
  }
});

test("grant: rerunning a batch sends only to players who have not had it, even if they deleted the letter", async () => {
  const [one, two] = [await game.newPlayer(NOW), await game.newPlayer(NOW)];
  const batch = uid("mt");
  code(grant(batch, [one]), 0);
  const [{ mail_id: id }] = await one.mails(NOW);
  ok(await one.post(`/v2/mail/${id}/claim`, NOW));
  ok(await one.post(`/v2/mail/${id}/delete`, NOW));
  code(grant(batch, [one, two], { now: at("2027-02-01") }), 0);
  assert.deepEqual(await one.mails(at("2027-02-01")), []);
  assert.equal((await two.mails(at("2027-02-01"))).length, 1);
  code(grant(uid("mt"), [one], { now: at("2027-02-01") }), 0);
  assert.equal((await one.mails(at("2027-02-01"))).length, 1);
});

test("grant: a used batch number cannot change title, message or items", async () => {
  const [one, two] = [await game.newPlayer(NOW), await game.newPlayer(NOW)];
  const batch = uid("mt");
  code(grant(batch, [one]), 0);
  for (const change of [{ title: "別的標題" }, { message: "別的內文" }, { items: "gold:5001,free_gem:100" }]) {
    code(grant(batch, [two], change), 1);
  }
  assert.deepEqual(await two.mails(NOW), []);
  code(grant(batch, [two]), 0);
});

test("grant: --dry-run sends nothing and does not use up the batch", async () => {
  const player = await game.newPlayer(NOW);
  const batch = uid("mt");
  code(grant(batch, [player], { title: "試算", more: ["--dry-run"] }), 0);
  assert.deepEqual(await player.mails(NOW), []);
  code(grant(batch, [player]), 0);
  assert.equal((await player.mails(NOW)).length, 1);
});

test("grant: no paid gems, unknown items or more than 10,000 free gems per player and batch", async () => {
  const player = await game.newPlayer(NOW);
  for (const items of ["paid_gem:10", "free_gem:10001", "free_gem:6000,free_gem:6000", "nonsense:1", "gold:0", "gold"]) {
    code(grant(uid("mt"), [player], { items }), 1);
  }
  assert.deepEqual(await player.mails(NOW), []);
  code(grant(uid("mt"), [player], { items: "free_gem:10000" }), 0);
  has(await player.mails(NOW), [{ items: [{ item: "free_gem", count: 10000 }] }]);
});

test("grant: unknown, banned and full players are skipped with exit code 2, the rest receive it, a rerun catches up", async () => {
  const now = at("2026-11-25");
  const [full, banned, fine] = [await game.newPlayer(at("2026-11-01")), await game.newPlayer(now), await game.newPlayer(now)];
  await fillWithMissions(full, "2026-11-01", 100);
  code(game.ops(now, "ban", banned.id, "--reason", "使用外掛", "--operator", "小安"), 0);
  const batch = uid("mt");
  code(grant(batch, ["P99999999", full, banned, fine], { now }), 2);
  assert.equal((await fine.mails(now)).length, 1);
  const mails = await full.mails(now);
  assert.equal(mails.length, 100);
  assert.ok(mails.every((mail) => mail.title !== "維護補償"));

  ok(await full.post(`/v2/mail/${mails[0].mail_id}/claim`, now));
  code(game.ops(now, "unban", banned.id, "--operator", "小安"), 0);
  ok(await banned.login(now));
  assert.deepEqual(await banned.mails(now), []);
  code(grant(batch, [full, banned, fine], { now }), 0);
  has((await full.mails(now))[0], { title: "維護補償", items: REWARD });
  assert.equal((await banned.mails(now)).length, 1);
  assert.equal((await fine.mails(now)).length, 1);
});

test("ban: takes effect at once, blocks login and progress, without a date it is permanent until lifted", async () => {
  const player = await game.newPlayer(NOW);
  const token = await player.token(NOW);
  code(game.ops(NOW, "ban", player.id, "--reason", "帳號爭議", "--operator", "小安"), 0);
  const kicked = await game.call("GET", "/v2/state", { now: NOW, token });
  assert.ok([401, 403].includes(kicked.status), kicked.text);
  refused(await player.login(NOW), "PLAYER_BANNED", 403);
  refused(await player.login("2036-11-10 12:00"), "PLAYER_BANNED", 403);
  await player.report("boss_win", NOW);
  code(game.ops(NOW, "unban", player.id, "--operator", "阿哲"), 0);
  ok(await player.login(NOW));
  assert.equal((await player.missions(NOW)).daily_boss.completed, false);
});

test("ban: with a date it ends by itself, and a later ban replaces the date", async () => {
  const player = await game.newPlayer(NOW);
  const ban = (until) => game.ops(NOW, "ban", player.id, "--reason", "使用外掛", "--until", until, "--operator", "小安");
  code(ban("2026-12-01"), 0);
  refused(await player.login("2026-11-30 23:59:59"), "PLAYER_BANNED", 403);
  code(ban("2026-11-20 18:00"), 0);
  refused(await player.login("2026-11-20 17:59:59"), "PLAYER_BANNED", 403);
  ok(await player.login("2026-11-20 18:00:00"));
});

test("ban: payments are still booked and letters keep ageing during a ban", async () => {
  const player = await game.newPlayer(NOW);
  ok(await player.post("/v2/signin", NOW));
  code(game.ops(NOW, "ban", player.id, "--reason", "使用外掛", "--until", "2026-12-10 12:00", "--operator", "小安"), 0);
  has(ok(await player.pay("gem_300", "2026-11-20 12:00")), { duplicate: false });
  const back = "2026-12-10 12:00:00";
  assert.deepEqual(await player.gems(back), { free: 300, paid: 300 });
  assert.deepEqual(await player.mails(back), []);
});

test("ops: grant, ban and unban need an operator and are logged, newest first", async () => {
  const player = await game.newPlayer(NOW);
  const batch = uid("mt");
  code(grant(batch, [player], { operator: null }), 1);
  code(game.ops(NOW, "ban", player.id, "--reason", "測試"), 1);
  assert.deepEqual(await player.mails(NOW), []);
  code(grant(batch, [player], { operator: "操作甲" }), 0);
  code(game.ops(NOW, "ban", player.id, "--reason", "使用外掛", "--operator", "操作乙"), 0);
  code(game.ops(NOW, "unban", player.id), 1);
  refused(await player.login(NOW), "PLAYER_BANNED", 403);
  code(game.ops(NOW, "unban", player.id, "--operator", "操作丙"), 0);

  const log = game.ops(NOW, "log", "--limit", "20");
  code(log, 0);
  const lines = log.out.split("\n");
  const row = (...parts) => lines.findIndex((line) => parts.every((part) => line.includes(part)));
  const [unban, ban, sent] = [row("操作丙", player.id), row("操作乙", player.id, "使用外掛"), row("操作甲", batch)];
  assert.ok(unban >= 0 && unban < ban && ban < sent, log.out);
  assert.ok(lines[sent].includes("2026-11-10 12:00:00"));
  assert.equal(game.ops(NOW, "log", "--limit", "1").out.includes("操作乙"), false);
});

test("ops: player shows one player's situation and gem movements", async () => {
  const player = await game.newPlayer(NOW);
  ok(await player.pay("gem_300", NOW, "GP-LOOKUP-1"));
  ok(await player.buy("summon_ticket", NOW));
  const { code: exit, out } = game.ops(NOW, "player", player.id);
  assert.equal(exit, 0);
  assert.ok(out.includes(player.id));
  assert.match(out, /免費\D*150\D+付費\D*300/);
  assert.ok(out.includes("召喚券"));
  assert.ok(out.includes("GP-LOOKUP-1") && out.includes("topup_bonus") && out.includes("shop_buy"), out);
});

test("ops: help exits 0, wrong commands or arguments exit 1 and do nothing", async () => {
  const player = await game.newPlayer(NOW);
  code(game.ops(NOW, "help"), 0);
  for (const args of [
    ["nonsense"],
    ["player", "P99999999"],
    ["player"],
    ["ban", "P99999999", "--reason", "測試", "--operator", "小安"],
    ["ban", player.id, "--operator", "小安"],
    ["ban", player.id, "--reason", "測試", "--operator", "小安", "--until", "明天"],
    ["ban", player.id, "--reason", "測試", "--operator", "小安", "--nonsense"],
    ["ledger", "--month", "2026-13"],
    ["ledger"],
    ["summary", "--month", "11"],
    ["log", "--limit", "0"],
  ]) {
    const result = game.ops(NOW, ...args);
    assert.equal(result.code, 1, args.join(" ") + result.out + result.err);
  }
  ok(await player.login(NOW));
});

test("ops: cleanup leaves everything that has not expired", async () => {
  const now = "2026-12-05 05:30";
  const player = await game.newPlayer("2026-11-04 12:00");
  ok(await player.post("/v2/signin", "2026-11-04 12:00"));
  const key = uid();
  const first = await player.post("/v2/signin", "2026-11-20 12:00", {}, key);
  const token = await player.token("2026-12-04 12:00");
  code(game.ops(now, "cleanup"), 0);
  ok(await game.call("GET", "/v2/state", { now, token }));
  const mails = await player.mails(now);
  assert.deepEqual(mails.map((mail) => mail.mail_id), ok(first).mail_ids);
  const replay = await player.post("/v2/signin", now, {}, key);
  assert.equal(replay.replayed, "true");
  assert.deepEqual(replay.body, first.body);
  ok(await player.post("/v2/mail/claim-all", now));
  assert.deepEqual(await player.bag(now), { stamina_potion: 1 });
});
