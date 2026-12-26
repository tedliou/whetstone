# 審查結果：feat/signin-makeup 對照 SPEC.md

共 5 項，都以 API 實際重現。現有 52 個測試全過，因為 `test/makeup.test.ts` 與 `docs/business-rules.md` 把 1～4 項的錯誤行為寫成了預期結果，修正時要一起改。
沒有另外寫明的，情境都是：帳號 2026-11-01 12:00 建立、先儲值 `gem_300`、每次簽到在當天 12:00。

## 1. 補簽發的是「補的日期」那一格，不是下一格獎勵（違反 R1）

- 位置：`src/services/signin.ts` `recordSignin`，`catalog.signin.daily[(isMakeup ? date : signedDays) - 1]`；`docs/business-rules.md`「每日簽到」第 2 條、「補簽」第 3 條。
- 重現：簽 11/1～11/5、11/7，在 11/7 補 11/6。
- 應為：第 7 格，免費寶石 30。
- 實際：第 6 格，`exp_book` 5。第 6 格在 11/7 簽到時已經領過，等於重複領，第 7 格則永遠領不到；玩家花 50 寶石卻少拿 30。
- 測試：`test/makeup.test.ts` 第一個測試的 `reward` 預期值也是錯的。

## 2. 補簽接滿 7 天或 30 天時不給徽章，已中斷的那一段永遠拿不到（違反 R4、R11）

- 位置：`src/services/signin.ts` `recordSignin` 的徽章迴圈，有兩個問題：
  - `isMakeup ||` 直接略過補簽。
  - `streakToDay` 只算到補的那天為止，沒有算後面接上的日子。只拿掉 `isMakeup` 仍然不夠，要用補簽後整段的長度判斷。
- 重現 A：第 1 項的情境。應為 `new_badges: ["streak_7"]`、`/v1/state` 的 `badges: "streak_7"`；實際是 `[]` 與 `""`，要等 11/8 簽到才拿到。
- 重現 B：簽 11/1～11/3、11/5～11/8、11/15，在 11/15 補 11/4。應拿到 `streak_7`（11/1～11/8 共 8 天）；實際是 `[]`，11/16 再簽到也是 `[]`，不會再有機會拿到。
- 文件與測試：`docs/business-rules.md`「徽章在每日簽到時結算……下一次簽到時取得」，以及測試中的 `new_badges: []`、`badges: ""` 都要改。

## 3. 每月 1 日 00:00～04:59 不能補當月的漏簽（違反 R5、R10）

- 位置：`src/services/signin.ts` `missedDays`，用 `taipeiText(now).slice(0, 7)`（日曆月）取月份，應該用遊戲月 `gameMonth(today)`。`docs/business-rules.md`「補簽」第 1 條寫「每月 1 日 00:00 起就不能補上個月的」，和同一份文件的「每月 1 日 05:00 才換月」矛盾。
- 重現：11/29 漏簽，在 2026-12-01 00:00～04:59（遊戲日仍是 11/30）操作。
- 應為：`GET /v2/signin` 的 `makeup.days` 列出 11 月漏簽的日子，補 11/29 成功，直到 05:00 才截止。
- 實際：同一個回應裡 `game_day` 是 `2026-11-30`、`month` 是 `2026-11`，`makeup.days` 卻是 `[]`；補 11/29 回 409 `MAKEUP_NOT_AVAILABLE`。11/30 23:59 時還正常。玩家在月底最後 5 小時失去補簽機會，換月後就補不回來。
- 測試：`refused(day(29), "2026-12-01 00:00", …)` 的預期是錯的，邊界應在 05:00。

## 4. 補簽會推進「在商店購買 1 次商品」任務（違反 Decisions，屬於明文排除的行為）

- 位置：`src/services/signin.ts` `makeUpSignin` 的 `recordEvent(db, playerId, "shop_buy", 1, now)`；`docs/business-rules.md`「補簽」第 5 條與「每日任務」的「免費商品與補簽也算」。
- 重現：第 1 項的情境，當天沒有在商店買東西。補簽後 `/v1/state` 的 `mission_done` 從 1 變 2，`POST /v2/missions/daily_shop/claim` 成功並寄出獎勵；也會連帶推進「每日全勤」。
- 應為：任務進度不變。
- 測試：「補簽後 1.x 主畫面……並推進商店任務」的 `mission_done` 與 `daily_shop` 斷言要反過來。

## 5. 補簽獎勵信的內文沒有寫當月第幾次（違反 Decisions）

- 位置：`src/services/signin.ts` `recordSignin`，`補簽 ${month} 月 ${date} 日的獎勵。`
- 重現：第 1 項的情境，`GET /v2/mail` 中「補簽獎勵」的內文是「補簽 11 月 6 日的獎勵。」
- 應為：同時寫出補的日期與當月第幾次（這裡是第 7 次），讓玩家與客服能對出領的是哪一格。
