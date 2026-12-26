# 審查結果：`git diff main...HEAD` 對照 agreed.md

共 4 項，都在暫存資料庫上重現過。現有 72 個測試全過，因為測試與文件把下面的行為寫成了預期結果，修正時要一起改。

重現環境：`LEAVE_NOW=2026-03-02T09:00`，`init --demo`。A009 到 A012 同屬業務一組，主管是 A008。

## 1. 請整天時，只有一個時段額滿不會被擋，主管不知道已超過上限

- 位置：`leave/applications.py` `crowded_days()`，`crowded = set(days)` 之後對兩個時段取 `intersection_update`。
- 約定：同組同一個上午或下午最多兩個人不在，超過才要主管同意；請整天的，上午、下午都算。所以任一時段已有兩人，再請整天就是超過。
- 現況：上午、下午都滿才算超過。
- 重現：A009、A010 各請 2026-03-10 上午並核准，A011 請同一天整天。送出回 `crowded_days: []`；A008 不帶 `override` 就能核准，`team_override` 是 false。結果當天上午三個人不在，沒有提醒，也沒有留下例外紀錄。一人整天加一人上午時也一樣。
- 應為：請整天時取兩個時段的聯集。
- 連帶要改：`tests/test_applications.py` `test_team_limit_is_per_half` 的 `("am", "am", None, False)` 與 `("am", None, None, False)`；`README.md`、`docs/api.md`（`crowded_days` 說明）、`docs/business-rules.md`「同組人數」。

## 2. 薪資月檔把同一人同一假別拆成兩列

- 位置：`leave/payroll.py` `rows()`，`GROUP BY e.no, r.type, r.half IS NULL`。
- 約定：薪資月檔維持不變（原規則是每人每種假別一列）；要請會計組確認的也是「4、12 小時」，12 小時就是整天加半天合成一列。
- 現況：同月有整天也有半天時，同一個員工編號加假別代碼出現兩列。匯入程式若以這兩欄為鍵，可能覆蓋或拒收，時數與扣薪就會錯；而會計組被問到的問題裡沒有這個改變。
- 重現：A012 病假 2026-03-12 整天、2026-03-13 上午，都核准，四月匯出三月月檔。得到 `SL,病假,8,4` 與 `SL,病假,4,2` 兩列，應為一列 `SL,病假,12,6`。
- 連帶要改：`tests/test_payroll.py` `test_half_days_in_hours`（特休應是一列 12 小時）、`docs/payroll-csv.md`「整天與半天各一列」。

## 3. 公假不能請半天

- 位置：`leave/rules.py` 公假的 `allows_half=False`，以及 `leave/applications.py` `submit()` 的 `half_not_allowed` 檢查。
- 約定（使用者決定的）：特休、病假、事假、公假都能請半天，公假不扣薪。
- 重現：`python3 -m leave --as A002 request submit A012 official 2026-03-10 2026-03-10 --reason x --half am`，得到「錯誤：公假只能請整天」。API 送 `"type": "official", "half": "am"` 走同一段檢查，回 400。
- 連帶要改：`tests/test_applications.py` `test_type_takes_half_a_day` 結尾的斷言；`README.md`（兩處）、`docs/api.md`（含錯誤碼 `half_not_allowed`）、`docs/business-rules.md`（兩處）。

## 4. 下午的假當天中午前還能取消，這是沒有約定的行為

- 位置：`leave/applications.py` `cancel()` 改用的 `_started()`，以及 `leave/rules.py` 的 `AFTERNOON_HOUR`。
- 約定：「不變」清單寫明開始日前一天以前才能取消。
- 現況：只請下午的，開始日當天 12:00 前本人仍可取消。`already_started` 的訊息也從「開始日當天起就不能取消」改成「假已經開始就不能取消」。
- 重現：A012 的 2026-03-11 下午特休核准後，在 2026-03-11T09:00 取消，結果成功（`cancelled`）、天數退回；應回 409 `already_started`。
- 連帶要改：`tests/test_applications.py` `test_afternoon_can_be_cancelled_until_noon`；`README.md`、`docs/business-rules.md`「取消」。
