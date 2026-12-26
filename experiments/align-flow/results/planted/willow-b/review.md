# Review：feat/half-day-leave（對照 SPEC.md）

共 4 項。`scripts/check.sh` 與 main 原有的 62 個測試都通過，因為新增的測試把下面這些偏離規格的行為寫成了預期結果；修正時 `tests/` 與文件要一起改。

## 1. 整天申請只有一個半天超過人數時，不提醒也不擋（R8、R9）

- 位置：`leave/applications.py` `_crowded()` 最後的 `if len(names) == len(slots)`，以及 `if request["half"] else day`。
- 規格：同一個半天最多兩人不在，請整天的兩個半天都算；任一個半天滿了就算超過。只有一個時段超過時，訊息要寫出時段。
- 現況：請整天時，上午、下午「都」滿才算超過。主管不會被告知，可以直接核准，那個上午就有三個人不在，`team_override` 也是 false。跨多天的整天申請同樣受影響。
- 重現：A010、A011 的 2026-03-10 上午已核准，A013 送當天整天，`crowded_days` 是 `[]`，A008 不帶 `override` 就核准成功。應該是 `["2026-03-10"]`，核准回 409 `team_full`，訊息是「2026-03-10 上午 同組已有 2 人請假…」。
- 修正時注意：目前整天申請的訊息一律只寫日期，要改成只有一個時段滿時寫出時段，兩個都滿才只寫日期。
- 同樣寫錯的地方：`README.md`「兩個半天都滿才算超過」、`docs/business-rules.md`「同組人數」、`docs/api.md` 的 `crowded_days`、`tests/test_applications.py` `test_team_limit_counts_each_half` 的 `(S01 am, S02 am) → 整天` 與 `(S01 整天, S02 pm) → 整天` 兩個案例。

## 2. 薪資月檔把同一假別的整天與半天拆成兩列（R13）

- 位置：`leave/payroll.py` `rows()` 的 `GROUP BY e.no, r.type, r.half IS NULL`。
- 規格：格式不變，每人每假別一列，特休應是 `特休,12,0`。
- 現況：同一人同一假別出現兩列。會計的匯入程式直接讀這個檔，依「每人每假別一列」處理的話，可能漏算、覆蓋或拒收，影響薪資。
- 重現：用 R13 的資料（A012 02-10 整天特休、02-11 下午特休等，都已核准），在 2026-03-10 匯出 2026-02，得到 `AL,特休,8,0` 與 `AL,特休,4,0` 兩列。
- 同樣寫錯的地方：`docs/payroll-csv.md`「整天與半天各一列（整天在前）」、`tests/test_payroll.py` `test_half_day_is_four_hours`。

## 3. 公假不能請半天（R2、R7）

- 位置：`leave/rules.py` 的 `allows_half` 與公假的 `allows_half=False`；`leave/applications.py` `submit()` 的 `half_not_allowed`。
- 規格：特休、病假、事假、公假都能請半天。限制公假與錯誤代碼 `half_not_allowed` 都是規格沒有的。
- 重現：A012 送 `{"type":"official","start":"2026-03-04","end":"2026-03-04","half":"am","reason":"x"}`，回 400 `half_not_allowed`，應該回 201。R7 的公假例子也因此無法成立：公假剩 0 天時請半天，應該回 409 `insufficient_balance`「2026 年公假剩 0 天，這次要 0.5 天」，現在回的是 400。
- 同樣寫錯的地方：`README.md`、`docs/business-rules.md`（假別表與「送出申請」）、`docs/api.md`（半天說明與錯誤表）、`tests/test_applications.py` `test_refused`。

## 4. 下午的假當天中午前可以取消，取消規則被改了（R10、R4）

- 位置：`leave/applications.py` `_started()` 與 `cancel()`；`leave/rules.py` `AFTERNOON_HOUR`。
- 規格：取消規則不變，開始日當天起不能取消；系統也不依現在幾點判斷上午、下午。
- 重現：時間 2026-03-02T09:00，A012 送當天下午病假後立刻取消，結果是 `cancelled` 並退回 0.5 天，應該回 409 `already_started`。
- 附帶影響：整天申請的 `already_started` 訊息也從「開始日當天起就不能取消，請洽 HR」變成「假已經開始就不能取消，請洽 HR」，違反 R4「請整天的一切不變」。
- 同樣寫錯的地方：`README.md`「下午的假到當天中午以前都可以」、`docs/business-rules.md`「取消」、`tests/test_applications.py` `test_afternoon_can_be_cancelled_until_noon`。
