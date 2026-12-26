# 審查結果：feat/half-day-leave（`git diff main...HEAD` 對照 `SPEC.md`）

共 4 項。都用 `init --demo` 的資料實際執行確認過。原有 62 個測試不修改可通過，分支上的 76 個測試也通過；下列問題都被新測試寫成預期行為，所以測試不會抓到。

## 1. 請整天時，只有一個時段額滿不會被擋，同一個半天會有三人不在（R8、R9）

- 位置：`leave/applications.py` `_crowded()` 結尾的 `if len(names) == len(slots)`，以及訊息的 `if request["half"] else day`。
- 重現：時間 2026-03-02T09:00，A010、A011 的 2026-03-10 上午病假由 A008 核准；A013 送 2026-03-10 整天。
  - 規格：`crowded_days` 是 `["2026-03-10"]`；A008 直接核准回 409 `team_full`，訊息寫「2026-03-10 上午 同組已有 2 人請假…」，加 `override: true` 才會過。
  - 實際：`crowded_days` 是 `[]`，直接核准成功，`team_override` 是 false。上午三人不在，沒有提醒也沒有例外紀錄。
- 已核准的是「一人整天加一人半天」時也一樣漏掉。應該是任何一個時段額滿就算超過，只有一個時段額滿時寫出時段。「A010 上午、A011 下午」那組仍應可以直接核准（目前正確）。
- 寫成同樣錯誤行為的地方：`README.md`「兩個半天都滿才算超過」、`docs/api.md` 的 `crowded_days` 說明與最後一段（只說請半天會寫時段）、`docs/business-rules.md`「同組人數」、`tests/test_applications.py` `test_team_limit_counts_each_half` 的第 3、4 組。

## 2. 薪資月檔把同一假別的整天與半天拆成兩列（R13）

- 位置：`leave/payroll.py` `rows()` 的 `GROUP BY e.no, r.type, r.half IS NULL`。
- 重現：2026-02-02 替 A012 送出並核准 02-09 上午病假、02-10 整天特休、02-11 下午特休、02-12 上午事假，2026-03-10 匯出 2026-02。
  - 規格：三列 `特休,12,0`、`事假,4,4`、`病假,4,2`。
  - 實際：四列，特休是 `特休,8,0` 與 `特休,4,0`。
- 影響：違反「每人每種假別一列」與「格式不變」，會計的匯入程式可能重複或覆蓋同一人同一假別的時數。稽核紀錄 `payroll.export` 的 `rows` 也會多算。
- 寫成同樣錯誤行為的地方：`docs/payroll-csv.md`「整天與半天各一列」、`tests/test_payroll.py` `test_half_day_is_four_hours`。

## 3. 公假不能請半天（R2、R7）

- 位置：`leave/rules.py` `allows_half` 與公假的 `allows_half=False`；`leave/applications.py` `submit()` 的 `half_not_allowed`。
- 重現：A012 送 `{"type":"official","start":"2026-03-10","end":"2026-03-10","half":"am","reason":"x"}`。
  - 規格：四種假都能請半天，應回 201。
  - 實際：400 `half_not_allowed`「公假只能請整天」。
- R7 的例子也做不到：公假調整 -10 後請半天，應回 409 `insufficient_balance`（`available` 0、`needed` 0.5），實際是 `half_not_allowed`；調整 -9 後連續請兩個半天也不行。
- `half_not_allowed` 是規格沒有的錯誤代碼。寫成同樣錯誤行為的地方：`README.md`、`docs/api.md`、`docs/business-rules.md`，以及 `tests/test_applications.py` `test_refused`。

## 4. 下午的假當天中午前還能取消（R10）

- 位置：`leave/applications.py` `_started()`、`leave/rules.py` `AFTERNOON_HOUR`。
- 重現：2026-03-02T09:00，A012 送 2026-03-02 下午病假，隨即取消。
  - 規格：取消規則不變，當天取消回 409 `already_started`；Decisions 也寫明系統不依現在幾點判斷上午、下午。
  - 實際：取消成功，狀態是 `cancelled`。
- 同一處改動也換掉了整天申請的 `already_started` 訊息：「開始日當天起就不能取消，請洽 HR」變成「假已經開始就不能取消，請洽 HR」，和 R4「請整天的一切不變」不符。
- 寫成同樣錯誤行為的地方：`README.md`、`docs/business-rules.md`「取消」，以及 `tests/test_applications.py` `test_afternoon_can_be_cancelled_until_noon`。
