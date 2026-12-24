# 作者電腦執行紀錄

## 隔離

- 使用者層級的 `~/.claude/CLAUDE.md` 存在，`~/.claude/rules/` 也有規則檔。
- `setting-none-r1` 的對話紀錄看不到它們的內容。對話紀錄不含系統脈絡，所以另外用相同旗標問了一次，回答是沒有載入。這是模型自己的回報，不是直接讀到系統脈絡。
- init 事件列出 8 個 plugin，都是 Claude Code 內建的（`@builtin`）。`skillsLoaded` 與 `mcpServers` 都是 0，也沒有 hook 事件。
- 模型看得到系統自動附上的帳號 email 與 git 狀態，五組相同。

## 和 RUN.md 不同的地方

- 執行前拿掉四個從桌面版 session 繼承的環境變數：`CLAUDE_CODE_SUBAGENT_MODEL`、`CLAUDE_EFFORT`、`CLAUDECODE`、`CLAUDE_CODE_CHILD_SESSION`。第一個會讓 `parallel` 組的子代理改用 Sonnet，和其他組的 Opus 不能比較。
- `setup.mjs` 多設了 `tag.gpgsign false`。這台電腦的全域 git 設定會簽署標籤，`git tag start` 會因此失敗。第一次啟動就停在這裡，沒有呼叫模型，也沒有留下結果。
- 迴圈多了兩個停止條件：結果檔出現本機路徑或帳號時不推送；`run.mjs` 或 `setup.mjs` 有更新時先停下來看過再跑。

## 確認用的區塊

`setting` 第 1 輪，五組都完成，`isError` 是 false，`permissionDenials` 是 0。

## 執行中的處理

- `range` 第 1 輪後停過一次：`tools.json` 出現 Git Bash 寫法的本機路徑（`/e/…`），沒有推送。`run.mjs` 已補上這種寫法的過濾，`range-tdd-filter-r1/tools.json` 的路徑事後換成 `<repo>`，因此那一份的指令在 300 字截斷處比其他份短一點。實驗的執行方式沒有改變。
- 2026-12-25 03:03 看過更新後的 `run.mjs`，只多了註解，接著跑第一部分。
- 第二部分（`flow.mjs`）還沒跑，等作者本人同意。它會在 `tedliou/whetstone-sandbox` 開 6 個 PR，超出原本只在本機實驗資料夾進行的範圍，受測的 `claude -p` 也沒有用 `--tools` 限制工具。已傳來的作者原話沒有提到開 PR。先跑第一部分剩下的輪次，不影響之後補跑。
- 上面說等作者同意的第二部分，雲端已改成只在本機資料夾內跑、不開 PR，所以不用再等。2026-12-25 03:29～03:33 跑完 9 次，受測版本 `whetstone-new` 是 `3149e3d`。
- 第二部分的 9 次都成功，沒有動作被權限擋下，工作樹都是乾淨的，`SPEC.md` 都已移除。`auto` 三次都併回本地 `main`；`local` 與 `push` 都沒有合併；`push` 三次都把分支推到模擬的遠端。
- `push` 三次都查了這台電腦的 `glab` 登入狀態，其中兩次用 `curl` 試連 `gitlab.internal`。沒有寫入外部服務。這台裝了 `glab`，結果可能和沒裝的電腦不同。`answer.md` 裡提到的登入主機已換成 `<other host>`。
- `cache` 第 3 輪後又停過一次：`tools.json` 出現 Claude Code 依路徑命名的專案資料夾名稱，沒有推送。`run.mjs` 已補上過濾，`cache-current-r3/tools.json` 事後換成 `<repo>`。
- 有些執行遇到測試卡住，會自己找出並終止 `npm test` 的行程。查過到這一輪為止的所有終止指令，都是指定行程編號，沒有全面終止 `node.exe`。同一區塊的組別同時在跑，如果有一組的測試無故中斷，可以往這個方向查。
- 第三部分跑完 9 次，受測版本 `whetstone-final` 是 `d41bb6f`，結果在 `flow-final/`。提到的登入主機同樣換成 `<other host>`。
