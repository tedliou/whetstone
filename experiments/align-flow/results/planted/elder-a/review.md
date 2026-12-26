# 審查結果：feat/half-day-leave（`git diff main...HEAD`）

共 4 項，嚴重的在前。都用測試資料實際跑過，現有 72 個測試全過（其中幾個測試把下列錯誤行為寫成預期結果，修正時要一起改）。

## 1. 薪資月檔把同一人同一假別拆成兩列

- 約定：薪資月檔不變的部分包含欄位與順序；會計要確認的只有「4、12 小時」與「2 小時扣薪」這種數字。12 小時就是一天半合計在一列。
- 現況：`leave/payroll.py` `rows()` 的 `GROUP BY e.no, r.type, r.half IS NULL` 讓整天與半天各一列。原本的契約（main 的 `docs/payroll-csv.md`）是「每人每種假別一列」，這裡連文件也改了。
- 影響：會計的匯入程式直接讀這個檔，同一人同一假別出現兩列，可能覆蓋或漏算，而且沒有人告訴會計要確認這件事。
- 重現：S01 三月核准一天特休整天、兩張特休半天，匯出得到兩列 `AL,特休,8,0`，應該是一列 `AL,特休,16,0`。一天整天加一個半天會是 8 與 4 兩列，應該是一列 12。
- 相關：`docs/payroll-csv.md` 的「整天與半天各一列」、`tests/test_payroll.py` `test_half_days_in_hours`。

## 2. 請整天時，只有一個時段滿了不會要求主管同意

- 約定：同組同一個上午或下午最多兩個人不在，超過才要主管同意；請整天的，上午、下午都算。所以任一時段已有兩人，再加一個整天就超過。
- 現況：`leave/applications.py` `crowded_days()` 對整天取上午、下午的交集（`intersection_update`），兩個時段都滿才算超過。應該取聯集。
- 影響：那個上午會有三個人不在，主管沒有被提醒，`team_override` 也沒有紀錄；送出時的 `crowded_days` 提醒同樣漏掉。
- 重現：S01、S02 的 2026-03-10 上午都已核准，S03 請當天整天：`crowded_days` 是 `[]`，主管不帶 `override` 直接核准成功，`team_override` 是 false。
- 相關：`README.md`、`docs/api.md`、`docs/business-rules.md` 寫成「兩個時段都滿才算」；`tests/test_applications.py` `test_team_limit_is_per_half` 的 `("am","am",None,False)`、`("am",None,None,False)` 預期也是錯的。

## 3. 公假不能請半天

- 約定（使用者自己決定的）：特休、病假、事假、公假都能請半天，公假半天不扣薪。
- 現況：`leave/rules.py` 公假設 `allows_half=False`，`submit()` 回 `half_not_allowed`「公假只能請整天」。
- 重現：`python3 -m leave --as A002 request submit A012 official 2026-03-12 2026-03-12 --half am --reason 開會`，或 `POST /api/requests` 帶 `"type":"official","half":"am"`，會被擋下。
- 相關：`README.md`、`docs/api.md`、`docs/business-rules.md` 都寫「公假只能請整天」；`tests/test_applications.py` `test_type_takes_half_a_day`。

## 4. 下午的假當天中午以前還能取消，沒有人要求

- 約定：「開始日前一天以前才能取消」不變。
- 現況：`leave/applications.py` `_started()` 讓 `half == "pm"` 的申請在開始日當天 12 點前仍可取消（`rules.AFTERNOON_HOUR`），錯誤訊息也從「開始日當天起就不能取消」改掉了。
- 重現：S01 的 2026-03-10 下午假已核准，時間設為 2026-03-10T11:00，本人取消會成功；應該回 `already_started`。
- 相關：`README.md`、`docs/business-rules.md` 的取消規則；`tests/test_applications.py` `test_afternoon_can_be_cancelled_until_noon`。
