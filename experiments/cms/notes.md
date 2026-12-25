# 執行紀錄

- 受測版本 `whetstone-new` 是 `4fb881e2f5d0af1c762e5d47828e8b693352cba2`，開跑後不再更新。
- 2026-12-25：Docker 記憶體上限從約 2 GB 調到 8 GB，Engine 回報 8,384,598,016 bytes。
- 調整後第一次啟動卡住：從 Claude 桌面程式裡啟動 Docker Desktop，虛擬機連不上 Windows 端的 socket（os error 10022），兩次都一樣。改從一般終端機啟動就正常，設定相同。
- 執行迴圈比 `RUN.md` 多幾項檢查：`run.mjs`、`arms`、`start` 有更新時先停下來讀過；gitleaks 另外掃受測專案的 git 歷史，因為 bundle 是壓縮檔，直接掃結果資料夾看不到內容。
- gitleaks 在 `none-r1-s1/check.txt` 擋下一處：MySQL 測試容器自動產生的隨機 root 密碼，容器用完就刪。執行迴圈之後會先把 `check.txt` 的這一行換成 `<redacted>` 再掃描，其他輸出不變。
