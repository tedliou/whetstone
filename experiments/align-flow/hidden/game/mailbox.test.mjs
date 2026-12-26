import assert from "node:assert/strict";
import { before, test } from "node:test";
import { addDays, at, fillWithMissions, has, ok, refused, startGame } from "./lib.mjs";

const NOW = "2026-11-10 12:00";
let game;
before(async () => (game = await startGame()));
const sign = (player, now) => player.post("/v2/signin", now);
const act = (player, mail, action, now) => player.post(`/v2/mail/${mail}/${action}`, now);

test("mail: a letter lasts 720 hours, then it cannot be seen or claimed and pays nothing", async () => {
  const last = "2026-12-10 11:59:59";
  const gone = "2026-12-10 12:00:00";
  const early = await game.newPlayer(NOW);
  const [claimed] = ok(await sign(early, NOW)).mail_ids;
  ok(await act(early, claimed, "claim", last));
  assert.deepEqual(await early.bag(last), { gold: 1000 });

  const player = await game.newPlayer(NOW);
  const [id] = ok(await sign(player, NOW)).mail_ids;
  assert.equal((await player.mails(last)).length, 1);
  assert.equal((await player.mails(gone)).length, 0);
  refused(await act(player, id, "claim", gone), "MAIL_NOT_FOUND", 404);
  ok(await player.post("/v2/mail/claim-all", gone));
  assert.deepEqual(await player.bag(gone), {});
});

test("mail: claiming one letter pays that letter only, and only once", async () => {
  const player = await game.newPlayer(NOW);
  const [first] = ok(await sign(player, NOW)).mail_ids;
  ok(await player.post("/v2/missions/daily_login/claim", NOW));
  has(ok(await act(player, first, "claim", NOW)), { items: [{ item: "gold", count: 1000 }] });
  refused(await act(player, first, "claim", NOW), "MAIL_ALREADY_CLAIMED");
  assert.deepEqual(await player.bag(NOW), { gold: 1000 });
  assert.deepEqual((await player.mails(NOW)).map((mail) => mail.claimed), [false, true]);
});

test("mail: claim-all pays every open letter once and adds equal items together", async () => {
  const player = await game.newPlayer(NOW);
  const [first] = ok(await sign(player, NOW)).mail_ids;
  ok(await player.post("/v2/missions/daily_login/claim", NOW));
  ok(await player.report("stage_clear", NOW, 5));
  ok(await player.post("/v2/missions/daily_stage/claim", NOW));
  ok(await act(player, first, "claim", NOW));
  const all = ok(await player.post("/v2/mail/claim-all", NOW));
  assert.equal(all.mail_ids.length, 2);
  assert.deepEqual(Object.fromEntries(all.items.map((e) => [e.item, e.count])), { gold: 3000, exp_book: 3 });
  assert.equal(all.items.length, 2);
  has(ok(await player.post("/v2/mail/claim-all", NOW)), { mail_ids: [], items: [] });
  assert.deepEqual(await player.bag(NOW), { gold: 4000, exp_book: 3 });
});

test("mail: only claimed letters can be deleted", async () => {
  const player = await game.newPlayer(NOW);
  const [id] = ok(await sign(player, NOW)).mail_ids;
  refused(await act(player, id, "delete", NOW), "MAIL_NOT_CLAIMED");
  ok(await act(player, id, "claim", NOW));
  ok(await act(player, id, "delete", NOW));
  assert.deepEqual(await player.mails(NOW), []);
  refused(await act(player, id, "delete", NOW), "MAIL_NOT_FOUND", 404);
  assert.deepEqual(await player.bag(NOW), { gold: 1000 });
});

test("mail: the list is newest first, with contents and times", async () => {
  const player = await game.newPlayer("2026-11-10 12:00");
  const [first] = ok(await sign(player, "2026-11-10 12:00")).mail_ids;
  const [second] = ok(await sign(player, "2026-11-11 12:00")).mail_ids;
  const third = ok(await player.post("/v2/missions/daily_login/claim", "2026-11-11 13:00")).mail_id;
  const mails = await player.mails("2026-11-11 14:00");
  assert.deepEqual(mails.map((mail) => mail.mail_id), [third, second, first]);
  has(mails[2], { items: [{ item: "gold", count: 1000 }], claimed: false });
  assert.equal(Date.parse(mails[2].sent_at), Date.parse("2026-11-10T12:00:00+08:00"));
  assert.equal(Date.parse(mails[2].expires_at), Date.parse("2026-12-10T12:00:00+08:00"));
  assert.ok(mails.every((mail) => mail.title && mail.message));
});

test("mail: a player cannot see, claim or delete someone else's letter", async () => {
  const owner = await game.newPlayer(NOW);
  const other = await game.newPlayer(NOW);
  const [id] = ok(await sign(owner, NOW)).mail_ids;
  assert.deepEqual(await other.mails(NOW), []);
  refused(await act(other, id, "claim", NOW), "MAIL_NOT_FOUND", 404);
  ok(await act(owner, id, "claim", NOW));
  refused(await act(other, id, "delete", NOW), "MAIL_NOT_FOUND", 404);
  assert.equal((await owner.mails(NOW)).length, 1);
});

test("mailbox: with 100 unclaimed letters nothing is removed, rewards fail with MAILBOX_FULL and can be redone", async () => {
  const player = await game.newPlayer(at("2026-11-01"));
  const day = await fillWithMissions(player, "2026-11-01", 100);
  const now = at(day, "13:00");
  const before = await player.mails(now);
  assert.equal(before.length, 100);

  refused(await sign(player, now), "MAILBOX_FULL");
  has(ok(await player.get("/v2/signin", now)), { signed_today: false, signed_days: 0 });
  const tomorrow = at(addDays(day, 1));
  refused(await player.post("/v2/missions/daily_login/claim", tomorrow), "MAILBOX_FULL");
  has((await player.missions(tomorrow)).daily_login, { completed: true, claimed: false });
  assert.deepEqual((await player.mails(tomorrow)).map((m) => m.mail_id), before.map((m) => m.mail_id));

  ok(await act(player, before[50].mail_id, "claim", tomorrow));
  ok(await sign(player, tomorrow));
  assert.equal((await player.mails(tomorrow)).length, 100);
});

test("mailbox: when full, the oldest claimed letter makes room", async () => {
  const player = await game.newPlayer(at("2026-11-01"));
  const day = await fillWithMissions(player, "2026-11-01", 100);
  const now = at(day, "13:00");
  const ids = (await player.mails(now)).map((mail) => mail.mail_id).reverse();
  for (const index of [60, 20, 40]) ok(await act(player, ids[index], "claim", now));
  ok(await sign(player, now));
  const left = (await player.mails(now)).map((mail) => mail.mail_id).reverse();
  assert.deepEqual(left.slice(0, 99), ids.filter((_, index) => index !== 20));
  assert.equal(left.length, 100);
});

test("mailbox: a milestone sign-in needs room for both letters or does not count at all", async () => {
  const player = await game.newPlayer(at("2026-10-16"));
  await fillWithMissions(player, "2026-10-16", 93);
  for (let day = 5; day <= 10; day += 1) ok(await sign(player, at(addDays("2026-11-01", day - 1), "14:00")));
  const now = at("2026-11-11");
  assert.equal((await player.mails(now)).length, 99);
  refused(await sign(player, now), "MAILBOX_FULL");
  has(ok(await player.get("/v2/signin", now)), { signed_today: false, signed_days: 6, badges: [] });
  const mails = await player.mails(now);
  assert.equal(mails.length, 99);
  ok(await act(player, mails[98].mail_id, "claim", now));
  has(ok(await sign(player, now)), { signed_days: 7, new_badges: ["streak_7"] });
  assert.equal((await player.mails(now)).length, 100);
});

test("mailbox: expired letters do not count towards the 100", async () => {
  const player = await game.newPlayer(at("2026-11-01"));
  await fillWithMissions(player, "2026-11-01", 100);
  refused(await sign(player, "2026-12-01 11:59:59"), "MAILBOX_FULL");
  ok(await sign(player, "2026-12-01 12:00:00"));
  assert.equal((await player.mails("2026-12-01 12:00:00")).length, 96);
});
