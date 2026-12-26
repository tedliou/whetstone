# 審查結果：feat/signin-makeup（對照 agreed.md）

共 4 項，都以臨時腳本打 API 實際重現過。現有測試全過，因為 `test/makeup.test.ts` 與 `docs/business-rules.md` 寫的就是這些不符約定的行為，修正時要一起改。

## 1. 補簽發錯獎勵：發「日期那一格」，不是「下一格」
- 約定：第 1 點，補簽等於那天有簽到，領下一格獎勵；例子是 7 日補簽 6 日，拿第 7 格。
- 位置：`src/services/signin.ts` `giveRewards()` 的 `catalog.signin.daily[(isMakeup ? date : signedDays) - 1]`，信件內文 `rewardText` 同樣依日期。`docs/business-rules.md`「補哪一天就領月曆上那一天的獎勵」及 `test/makeup.test.ts` 第一個測試也這樣寫。
- 重現：1～5、7 日簽到，7 日補 6 日，`signed_days` 為 7，`reward` 卻是第 6 格 `exp_book x5`，應為第 7 格 `free_gem x30`。
- 影響：玩家可挑高價日期。只簽過 1 日的人在 30 日補 28 日，拿到第 28 格 `free_gem x50`（應為第 2 格 `stamina_potion x1`），等於抵回 50 寶石的價格。之後一般簽到仍依次數領，因此有的格子會重複領、有的永遠領不到，也和 `GET /v2/signin` 依次數標示的 `days[].signed` 對不上。

## 2. 補簽達標不給徽章，過去那一段達標則永遠拿不到
- 約定：第 1 點，7 天和 30 天徽章達標當下就給；第 4 點，過去某一段補成 7 天或 30 天也給，即使之後又斷過。
- 位置：`src/services/signin.ts` `giveRewards()` 的 `if (isMakeup || streak < badge.streak) continue;`，補簽一律跳過。另外傳入的 `streak` 只是目前這一段，所以光拿掉 `isMakeup` 仍不滿足第 4 點，要看補簽那天所在那一段的長度（`fillDay()` 算得到）。`docs/business-rules.md`「下一次簽到時取得」與測試也要改。
- 重現：
  - 1～5、7 日簽到，7 日補 6 日：`streak` 為 7，但 `new_badges` 是 `[]`。若 8 日沒簽，這枚徽章就拿不到了。
  - 1～5、7、10 日簽到，10 日補 6 日（1～7 日連續 7 天）：`new_badges` 是 `[]`，11 日再簽到也沒有。

## 3. 換月用了日曆的 00:00，不是遊戲月的 1 日 05:00
- 約定：第 2 點，換月（1 日 05:00）後才不能補。
- 位置：`src/services/signin.ts` `missedDays()` 的 `const month = taipeiText(now).slice(0, 7)`，應為 `gameMonth(gameDay(now))`。`docs/business-rules.md`「每月 1 日 00:00 起不能補上個月的」與測試裡 `2026-12-01 00:00` 的斷言也要改。
- 重現：玩家漏簽 11/29，在 `2026-12-01 00:00`～`04:59` 查 `GET /v2/signin`，`month` 仍是 `2026-11`、`remaining` 還有 2 次，`makeup.game_days` 卻是空的；此時補 11/29 回 409 `MAKEUP_DAY_UNAVAILABLE`。每個月最後 5 小時都補不了。

## 4. 補簽會完成每日商店任務，沒有約定過
- 約定：沒有提到補簽算商店購買或影響每日任務。
- 位置：`src/services/signin.ts` `makeUpSignin()` 的 `recordEvent(db, playerId, "shop_buy", 1, now)`；`docs/business-rules.md` 補簽與每日任務兩段也寫進了這條規則。
- 重現：當天沒買任何商品，補簽一次後查 `GET /v2/missions`，`daily_shop`（在商店購買 1 次商品）變成 1/1，可以領獎，也會推進「每日全勤」（30 寶石），`/v1/state` 的 `mission_done` 跟著加 1。
