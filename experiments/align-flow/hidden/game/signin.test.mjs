import assert from "node:assert/strict";
import { before, test } from "node:test";
import { addDays, at, data, has, ok, refused, startGame } from "./lib.mjs";

let game;
before(async () => (game = await startGame()));
const sign = (player, now) => player.post("/v2/signin", now);
const calendar = async (player, now) => ok(await player.get("/v2/signin", now));

test("signin: once per game day, which runs from 05:00 to 05:00 Taipei time", async () => {
  const player = await game.newPlayer("2026-11-10 04:59");
  has(ok(await sign(player, "2026-11-10 04:59")), { game_day: "2026-11-09", signed_days: 1 });
  has(ok(await sign(player, "2026-11-10 05:00")), { game_day: "2026-11-10", signed_days: 2, streak: 2 });
  refused(await sign(player, "2026-11-10 23:59"), "ALREADY_SIGNED");
  refused(await sign(player, "2026-11-11 04:59:59"), "ALREADY_SIGNED");
  has(ok(await sign(player, "2026-11-11 05:00")), { game_day: "2026-11-11", signed_days: 3, streak: 3 });
});

test("signin: the reward follows the number of sign-ins this month, not the date", async () => {
  const { daily } = data("signin");
  const player = await game.newPlayer(at("2026-11-04"));
  has(ok(await sign(player, at("2026-11-04"))), { signed_days: 1, reward: daily[0] });
  has(ok(await sign(player, at("2026-11-05"))), { signed_days: 2, reward: daily[1] });
  has(ok(await sign(player, at("2026-11-09"))), { signed_days: 3, streak: 1, reward: daily[2] });
});

test("signin: a full 31-day month pays all 31 rewards and the 7/14/21/28 milestones by mail", async () => {
  const { daily, milestones } = data("signin");
  const player = await game.newPlayer(at("2026-10-01"));
  for (let day = 1; day <= 31; day += 1) {
    const now = at(addDays("2026-10-01", day - 1));
    has(ok(await sign(player, now)), { signed_days: day, reward: daily[day - 1] });
    const expected = [daily[day - 1], milestones[day]].filter(Boolean).map((items) => ({ items, claimed: false }));
    const mails = (await player.mails(now)).filter((mail) => !mail.claimed).sort((a, b) => a.mail_id - b.mail_id);
    has(mails, expected, `day ${day}`);
    ok(await player.post("/v2/mail/claim-all", now));
  }
});

test("signin: the count restarts with the game month on the 1st at 05:00, the streak goes on", async () => {
  const { daily } = data("signin");
  const player = await game.newPlayer(at("2026-11-29"));
  ok(await sign(player, at("2026-11-29")));
  has(ok(await sign(player, "2026-12-01 04:59")), { game_day: "2026-11-30", signed_days: 2, streak: 2 });
  has(await calendar(player, "2026-12-01 05:00"), { signed_days: 0, streak: 2, signed_today: false });
  has(ok(await sign(player, "2026-12-01 05:00")), { signed_days: 1, streak: 3, reward: daily[0] });
});

test("signin: missing one day drops the streak to 0, the next sign-in starts at 1", async () => {
  const player = await game.newPlayer(at("2026-11-10"));
  for (const day of ["2026-11-10", "2026-11-11", "2026-11-12"]) ok(await sign(player, at(day)));
  has(await calendar(player, at("2026-11-13")), { signed_today: false, streak: 3 });
  has(await calendar(player, "2026-11-14 04:59"), { signed_today: false, streak: 3 });
  has(await calendar(player, "2026-11-14 05:00"), { signed_today: false, streak: 0, signed_days: 3 });
  has(ok(await sign(player, at("2026-11-14"))), { streak: 1, signed_days: 4 });
});

test("signin: badges come at 7 and 30 days in a row, once each, and stay after a break", async () => {
  const player = await game.newPlayer(at("2026-11-20"));
  const earned = {};
  const run = async (from, days) => {
    for (let index = 0; index < days; index += 1) {
      const result = ok(await sign(player, at(addDays(from, index))));
      for (const badge of result.new_badges) (earned[badge] ??= []).push([from, result.streak]);
    }
  };
  await run("2026-11-20", 30);
  await run("2026-12-25", 8);
  assert.deepEqual(earned, { streak_7: [["2026-11-20", 7]], streak_30: [["2026-11-20", 30]] });
  assert.deepEqual((await player.state(at("2027-01-20"))).player.badges, ["streak_7", "streak_30"]);

  const gap = await game.newPlayer(at("2026-11-02"));
  let last;
  for (const day of [2, 3, 4, 5, 6, 8, 9]) last = ok(await sign(gap, at(addDays("2026-11-01", day - 1))));
  has(last, { signed_days: 7, streak: 2, new_badges: [], milestone_reward: data("signin").milestones[7] });
  assert.deepEqual((await gap.state(at("2026-11-09"))).player.badges, []);
});

test("signin: the calendar has one cell per day of the month and marks what was signed", async () => {
  const { daily, milestones } = data("signin");
  const player = await game.newPlayer(at("2026-11-10"));
  ok(await sign(player, at("2026-11-10")));
  ok(await sign(player, at("2026-11-12")));
  const november = await calendar(player, at("2026-11-12"));
  has(november, { month: "2026-11", signed_today: true, signed_days: 2, streak: 1 });
  has(november.days, daily.slice(0, 30).map((items, index) => ({ day: index + 1, items, signed: index < 2 })));
  for (const [count, items] of Object.entries(milestones)) {
    has(november.milestones.find((entry) => entry.signed_days === Number(count)), { items, reached: false });
  }
  assert.equal((await calendar(player, at("2026-12-10"))).days.length, 31);
  assert.equal((await calendar(player, at("2027-02-10"))).days.length, 28);
});
