# `feat/signin-makeup` 對照 `SPEC.md` 的審查結果

共 5 項，嚴重的在前。每項都實際執行過。`scripts/check.sh` 全數通過，因為第 1～4 項的測試與文件寫的是同一套錯誤行為，修正時要一起改。
下列重現步驟都是 2026-11-01 12:00 建帳號並儲值 `gem_300`，每天 12:00 簽到。

## 1. 補簽發的是「日期那一格」的獎勵，不是「下一格」（R1）

- 位置：`src/services/signin.ts:136`，`daily[(isMakeup ? date : signedDays) - 1]`
- 重現：簽 11/1～11/5、11/7，11/7 補 11/6。`reward` 是 `exp_book` x5（第 6 格），規格要求第 7 格的 `free_gem` x30。
- 影響：第 6 格發了兩次，第 7 格永遠領不到，月曆卻顯示第 7 格已簽。補較晚的日子還能提早拿到高格獎勵：只簽了 2 次的玩家，11/30 補 11/29，拿到第 29 格的金幣 6000，應為第 3 格。
- 同樣寫錯：`docs/business-rules.md:20`、`:30`；`test/makeup.test.ts` 第一個測試的 `reward`。

## 2. 補簽不會發徽章，早已中斷的那一段永遠拿不到（R4、R11）

- 位置：`src/services/signin.ts:151`，`if (isMakeup || ...) continue`。另外 `streakToDay` 只算到補的那天為止，沒有算後面接上的日子，所以只拿掉 `isMakeup` 還不夠，要用補完後整段的長度判斷。
- 重現 A：第 1 項的步驟，`new_badges` 是 `[]`，應為 `["streak_7"]`；`GET /v1/state` 的 `badges` 是空字串，客服 `player` 顯示「徽章（無）」。隔天 11/8 簽到才拿到；隔天沒簽就拿不到。
- 重現 B：簽 11/1～11/3、11/5～11/8、11/15，11/15 補 11/4，`new_badges` 是 `[]`；11/16 再簽到仍是 `[]`，徽章不會補發。
- 同樣寫錯：`docs/business-rules.md:31`；`test/makeup.test.ts` 的 `streaks` 各案例，以及第一、二個測試。

## 3. 每月 1 日 00:00～04:59 不能補上個月的日子，提早 5 小時截止（R5、R10）

- 位置：`src/services/signin.ts:88`，`missedDays` 用 `taipeiText(now)` 的日曆月，應該用遊戲月 `gameMonth(today)`。
- 重現：漏簽 11/29，在 `2026-12-01 04:59`（仍是遊戲日 11/30）補 11/29，回 409 `MAKEUP_NOT_AVAILABLE`，應該成功。同時 `GET /v2/signin` 的 `month` 是 `2026-11`、`remaining` 是 3，`makeup.days` 卻是空陣列。
- 同樣寫錯：`docs/business-rules.md:28`（「每月 1 日 00:00 起就不能補上個月的」，和同一份文件「05:00 才換月」矛盾）；`test/makeup.test.ts` 對 `2026-12-01 00:00` 的斷言。

## 4. 補簽會推進「在商店購買 1 次商品」任務（規格明確排除）

- 位置：`src/services/signin.ts:118`，`recordEvent(db, playerId, "shop_buy", 1, now)`
- 重現：任一次補簽成功後 `GET /v2/missions`，`daily_shop` 的 `progress` 是 1、`completed` 是 `true`，但沒有買任何東西；`/v1/state` 的 `mission_done` 也跟著多 1。玩家可以領到任務獎勵，也因此能湊滿「每日全勤」。
- 規格：「補簽不算今天簽到，也不算商店購買，因此不會推進『在商店購買 1 次商品』任務」。
- 同樣寫錯：`docs/business-rules.md:32`、`:49`；`test/makeup.test.ts` 第二個測試。

## 5. 補簽獎勵信的內文沒有寫當月第幾次（Decisions「規則與資料」）

- 位置：`src/services/signin.ts:140`
- 重現：第 1 項的步驟後 `GET /v2/mail`，內文是「補簽 11 月 6 日的獎勵。」。規格要求寫出補的日期與當月第幾次（這裡是第 7 次），讓玩家和客服能分辨。
