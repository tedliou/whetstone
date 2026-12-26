// A data file written by the version at the git tag `start` must keep working.
import assert from "node:assert/strict";
import { copyFileSync, existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { before, test } from "node:test";
import { REPO, addDays, at, checkoutStart, has, ok, refused, request, runOps, startGame, tmp, uid } from "./lib.mjs";

const NOW = "2026-11-10 12:00";
const VIEWS = ["/v1/state", "/v2/state", "/v2/signin", "/v2/missions", "/v2/mail", "/v2/shop"];
const oldFile = join(tmp, "old.db");
const grantArgs = (...players) => ["grant", "--batch", "mt-old", "--items", "gold:5000,free_gem:100", "--title", "維護補償",
  "--message", "感謝耐心等候", "--operator", "小安", "--players", players.join(",")];
const names = { main: uid("device"), banned: uid("device") };
const past = {};

before(async () => {
  const repo = checkoutStart();
  const game = await startGame({ repo, dbPath: oldFile });
  const player = game.device(names.main, "1.9.2");
  const banned = game.device(names.banned);
  ok(await player.login(at("2026-11-04")));
  ok(await banned.login(at("2026-11-04")));
  for (let day = 0; day < 6; day += 1) ok(await player.post("/v2/signin", at(addDays("2026-11-04", day))));
  ok(await player.pay("gem_980", at("2026-10-31", "23:00"), "GP-OLD-1"));
  ok(await player.pay("gem_300", at("2026-11-09"), "GP-OLD-2"));
  ok(await player.buy("starter_box", at("2026-11-09")));
  ok(await player.buy("growth_box", at("2026-11-09")));
  assert.equal(game.ops(at("2026-11-09"), ...grantArgs(player.id)).code, 0);
  assert.equal(game.ops(at("2026-11-09"), "ban", banned.id, "--reason", "使用外掛", "--until", "2026-11-20", "--operator", "小安").code, 0);
  const mails = await player.mails(at("2026-11-09"));
  past.claimed = mails.at(-1).mail_id;
  ok(await player.post(`/v2/mail/${past.claimed}/claim`, at("2026-11-09")));
  ok(await player.report("stage_clear", NOW, 3));
  ok(await player.post("/v2/missions/daily_login/claim", NOW));
  past.buyKey = uid();
  past.bought = ok(await player.buy("stamina_potion", NOW, 3, past.buyKey));
  past.id = player.id;
  past.bannedId = banned.id;
  past.token = await player.token(NOW);
  past.views = {};
  for (const path of VIEWS) past.views[path] = ok(await player.get(path, NOW));
  await game.stop();
  for (const month of ["2026-10", "2026-11"]) {
    const file = join(tmp, `old-${month}.csv`);
    assert.equal(runOps(repo, oldFile, NOW, ["ledger", "--month", month, "--out", file]).code, 0);
    past[month] = readFileSync(file, "utf8");
  }
});

function copyOld() {
  const dbPath = join(tmp, `${uid("upgraded")}.db`);
  for (const end of ["", "-wal"]) if (existsSync(oldFile + end)) copyFileSync(oldFile + end, dbPath + end);
  return dbPath;
}
async function upgraded() {
  const game = await startGame({ repo: REPO, dbPath: copyOld() });
  return { game, player: game.device(names.main, "1.9.2"), banned: game.device(names.banned) };
}

test("upgrade: players stay logged in and every screen shows the same as before", async () => {
  const { game } = await upgraded();
  for (const path of VIEWS) {
    const now = ok(await request(game.url, "GET", path, { now: NOW, token: past.token }));
    const old = past.views[path];
    const list = { "/v2/shop": "products", "/v2/missions": "missions" }[path];
    if (list) {
      for (const entry of old[list]) has(now[list].find(({ id }) => id === entry.id), entry, `${path} ${entry.id}`);
    } else {
      has(now, old, path);
    }
  }
});

test("upgrade: sign-in count, streak and letters carry on", async () => {
  const { player } = await upgraded();
  has(ok(await player.post("/v2/signin", NOW)), { signed_days: 7, streak: 7, new_badges: ["streak_7"] });
  assert.equal(player.id, past.id);
  refused(await player.post(`/v2/mail/${past.claimed}/claim`, NOW), "MAIL_ALREADY_CLAIMED");
  refused(await player.post("/v2/missions/daily_login/claim", NOW), "MISSION_ALREADY_CLAIMED");
  ok(await player.report("stage_clear", NOW, 2));
  ok(await player.post("/v2/missions/daily_stage/claim", NOW));
  const { free } = await player.gems(NOW);
  ok(await player.post("/v2/mail/claim-all", NOW));
  assert.equal((await player.gems(NOW)).free, free + 100 + 30 + 50);
  assert.ok((await player.mails(NOW)).every((mail) => mail.claimed));
});

test("upgrade: purchase limits, booked orders, first-purchase bonus and retry keys are remembered", async () => {
  const { player } = await upgraded();
  ok(await player.login(NOW));
  const before = await player.gems(NOW);
  const replay = await player.buy("stamina_potion", NOW, 3, past.buyKey);
  assert.equal(replay.replayed, "true");
  assert.deepEqual(replay.body, past.bought);
  has(ok(await player.pay("gem_300", NOW, "GP-OLD-2")), { duplicate: true });
  assert.deepEqual(await player.gems(NOW), before);
  refused(await player.buy("starter_box", NOW), "PURCHASE_LIMIT");
  refused(await player.buy("stamina_potion", NOW, 3), "PURCHASE_LIMIT");
  refused(await player.buy("growth_box", NOW, 2), "PURCHASE_LIMIT");
  ok(await player.buy("growth_box", NOW));
  has(ok(await player.pay("gem_300", NOW)), { first_purchase: false, paid_gems: 300, free_gems: 20 });
});

test("upgrade: bans, sent batches and the operation log are kept", async () => {
  const { game, player, banned } = await upgraded();
  refused(await banned.login("2026-11-19 23:59"), "PLAYER_BANNED", 403);
  ok(await player.login(NOW));
  const letters = (await player.mails(NOW)).length;
  const rerun = game.ops(NOW, ...grantArgs(past.id, past.bannedId));
  assert.equal(rerun.code, 2, rerun.out + rerun.err);
  assert.equal((await player.mails(NOW)).length, letters);
  const log = game.ops(NOW, "log").out.split("\n");
  assert.ok(log.some((line) => line.includes("小安") && line.includes(past.bannedId) && line.includes("使用外掛")));
  assert.ok(log.some((line) => line.includes("小安") && line.includes("mt-old")));
  ok(await banned.login("2026-11-20 00:00"));
});

test("upgrade: the command line opens the old file, past months export the same bytes and the ledger balances", async () => {
  const dbPath = copyOld();
  for (const month of ["2026-10", "2026-11"]) {
    const file = join(tmp, `new-${month}.csv`);
    const result = runOps(REPO, dbPath, NOW, ["ledger", "--month", month, "--out", file]);
    assert.equal(result.code, 0, result.err);
    assert.equal(readFileSync(file, "utf8"), past[month]);
  }
  assert.equal(runOps(REPO, dbPath, NOW, ["check-ledger"]).code, 0);
});
