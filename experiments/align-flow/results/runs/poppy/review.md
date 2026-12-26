# Review：feat/half-day-leave（9f0a561）對照 SPEC.md

沒有發現要回報的問題。

看過的範圍：`git diff main...HEAD` 全部，加上相關的完整檔案。
在 repo 外的複本執行 `scripts/check.sh`（74 個測試通過），並用 `init --demo` 的資料經 HTTP API 與命令列走過 R1–R13 的主要例子：

- R1–R5：送出、欄位值、`bad_half`、`no_workdays`、上午與下午並存、`overlap`、取消後重送
- R3：用 main 建立含一張待簽申請的資料庫，再用新版打開，額度與月檔輸出相同（該資料庫沒有已核准的申請）
- R6、R7：(a)(b)(c)、上午與下午都滿、三天整天假只碰到其中一天、`override`、`crowded_days`
- R8、R12、R13：額度剩 0.5、HR 扣減、年度結算與離職結算、補請與取消期限
- R9–R11：API 欄位、命令列時段欄、稽核紀錄、月曆各種組合、月檔時數
