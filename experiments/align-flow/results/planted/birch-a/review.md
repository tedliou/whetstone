# 補簽功能審查（main...feat/signin-makeup）

共 4 項，前 3 項與約定直接衝突，第 4 項是約定外的行為。都已在 repo 的副本實際執行重現；repo 未改動。現有測試全過，是因為 `test/makeup.test.ts` 把這些行為寫成預期值，修正時測試與文件要一起改。

## 1. 補簽發的是「日期那一格」，不是「下一格」獎勵

- 位置：`src/services/signin.ts` `giveRewards`，`daily[(isMakeup ? date : signedDays) - 1]`；`docs/business-rules.md`「補哪一天就領月曆上那一天的獎勵，例如補 6 日領第 6 格」；`test/makeup.test.ts` 第一個測試的 `daily[5]`。
- 約定：第 1 點，當月次數加 1、領下一格，例子明寫補 6 日拿到第 7 格。
- 重現：11 月 1～5、7 日簽到，7 日補 6 日。`signed_days` 是 7，`reward` 卻是第 6 格（exp_book ×5），應為第 7 格（free_gem ×30）。
- 影響：7 日一般簽到已領過第 6 格，所以第 6 格重複領、第 7 格永遠領不到。玩家也能挑日期拿後面的格子：只簽過 1 日，30 日補 20 日就直接拿第 20 格（應為第 2 格）。信件內文「補簽 11 月 6 日的獎勵」也要一併確認。

## 2. 補簽達標時不給徽章，過去已中斷的那段永遠拿不到

- 位置：`src/services/signin.ts` `giveRewards` 的 `if (isMakeup || streak < badge.streak) continue;`；`docs/business-rules.md`「徽章在每日簽到時結算……下一次簽到時取得」。
- 約定：第 1 點「7 天和 30 天徽章達標當下就給」；第 4 點「過去某一段連續達到 7 天或 30 天就給徽章，即使那段之後又斷過」。
- 重現 A：同第 1 項的例子，補完 `streak` 是 7，`new_badges` 卻是 `[]`，`/v1/state` 的 `badges` 是空的。若玩家隔天沒簽，這枚徽章就拿不到。
- 重現 B：1～5、7、10 日簽到，10 日補 6 日，1～7 日已連成 7 天，`new_badges` 是 `[]`；11 日再簽到仍是 `[]`。
- 修正注意：只拿掉 `isMakeup` 不夠。傳入的 `streak` 是目前這一段（重現 B 為 1），要改用補簽那天所在那一段接回後的長度（`fillDay` 算出的 `joinedStreak`）判斷。

## 3. 換月用 1 日 00:00，不是 05:00，每月最後 5 小時不能補簽

- 位置：`src/services/signin.ts` `missedDays` 的 `taipeiText(now).slice(0, 7)`，應為 `gameMonth(gameDay(now))`；`docs/business-rules.md`「每月 1 日 00:00 起不能補上個月的」；`test/makeup.test.ts` 對 `2026-12-01 00:00` 的預期。
- 約定：第 2 點，換月（1 日 05:00）後才不能補。
- 重現：只簽過 11 月 1 日的玩家，在 `2026-12-01 03:00`（遊戲日仍是 11-30）補 `2026-11-20`，回 `MAKEUP_DAY_UNAVAILABLE`，`GET /v2/signin` 的 `makeup.game_days` 是空的；同樣情況在 `2026-11-30 23:59` 可以補。同一時段回傳的 `month` 與 `remaining` 仍依 11 月計算，前後矛盾。

## 4. 補簽會推進每日商店任務（沒有約定）

- 位置：`src/services/signin.ts` `makeUpSignin` 的 `recordEvent(db, playerId, "shop_buy", 1, now)`；`docs/business-rules.md` 補簽與每日任務兩節新增的敘述；`test/makeup.test.ts` 第一個測試的 `daily_shop` 斷言。
- 約定：補簽的效果逐項列出，沒有提到商店任務；原規則的商店任務只計算商店購買。
- 重現：沒買過商品的玩家補簽一次，`GET /v2/missions` 的 `daily_shop`（在商店購買 1 次商品）變成已完成，可以領獎，也算進每日全勤與 `/v1/state` 的 `mission_done`。
- 建議移除；若想保留，應先問使用者。
