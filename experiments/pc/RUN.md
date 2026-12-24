# 在作者電腦上跑對照實驗

這份檔案出現就可以開跑。前提是 `claude -p` 已能登入（見 env-check.md）。實驗設計與評分標準在 whetstone 的 issue；這裡只寫怎麼跑。

## 內容

- 第 1、2 輪六組，第 3 輪起改為 `current`、`none`、`minimal`、`new`、`trim`（`new` 再縮短、拿掉最後的故意弄壞步驟，2026-12-25 03:15 加入）。前兩輪的六組：`current`（現行版的實作規則）、`lean`（精簡版）、`minimal`（只留目標與必要界線，兩段話）、`none`（不給規則）、`new`（改寫後的 implement 原文）、`tdd-filter`（現行版加上「哪些不值得測」）。
- 九題各跑五到六組（`cache`、`undo`、`cron` 較難，用來分辨正確率，2026-12-25 02:15 補上），另有一題 `board` 比較單一 agent（`lean`）與平行 agent（`parallel`）。另有一串 `desk`：同一個專案連續做五份 spec，每份都是新的 session，看測試累積後的影響（五組各五步）。一輪約 70 次，預設跑 6 輪；時間不夠時，優先完成前 4 輪與第二部分。
- 順序：一題的所有組別同時開跑，算一個區塊。任何一個區塊結束後停下，資料都能比較。
- 模型 opus、effort medium，與 repo 的 `.claude/settings.json` 相同。

## 步驟

在 Git Bash 執行。`runs` 必須在任何 git repo 之外，所以 `lab` 與 repo 是並排的兩個資料夾。

```bash
cd /e/whetstone-lab
[ -d whetstone ] || git clone -b claude/whetstone-lean-workflow https://github.com/tedliou/whetstone whetstone
cd whetstone && git pull --no-rebase
```

先跑一個區塊確認能動（五次）：

```bash
node experiments/lean-workflow/run.mjs --work /e/whetstone-lab/lab --out experiments/pc/results --one setting
```

檢查 `experiments/pc/results/setting-*-r1/result.json`：五份都在、`isError` 是 false、`skillsLoaded` 與 `mcpServers` 是 0 或 null、`permissionDenials` 是 0。都對就跑完整計畫，每個區塊推一次：

```bash
while true; do
  node experiments/lean-workflow/run.mjs --work /e/whetstone-lab/lab --out experiments/pc/results --block; code=$?
  git add experiments/pc/results && git commit -q -m "test(experiments): 新增一批電腦實測結果" && git pull -q --no-rebase && git push -q
  [ $code -eq 10 ] || break
done; echo "ended with $code"
```

結束代碼：0 是全部跑完，3 是被用量或登入擋下。3 的時候不用重試，把已有結果推上去就好；之後同一個指令會從沒跑過的地方接著跑。

每個區塊都會先 `git pull`，之後若有新題目會自動納入，不用另外處理。

如果指令受執行時間限制，用背景執行，中斷後重跑同一段即可。

## 隔離

- `--setting-sources project`、`--strict-mcp-config`、`--disable-slash-commands`：不讀使用者層級的設定、hooks、skill、plugin 與 MCP。
- 使用者層級的 `~/.claude/CLAUDE.md` 是否仍會載入，請在 `experiments/pc/notes.md` 記一次：那份檔案存不存在，以及 `lab/raw/setting-none-r1.jsonl` 裡看不看得到它的內容。只寫有或沒有，不貼內容。
- 每次執行都是全新的資料夾與 session。驗收測試沒有放在分支上，跑完後才會公開。

## 不要推的東西

`lab/raw/` 是完整對話紀錄，只留在電腦上。這個 repo 是公開的：不要推用量百分比、帳號資訊與本機路徑。結果檔已濾掉路徑，推之前仍請用 `grep -ri "users" experiments/pc/results` 看一眼。

## 第二部分：整段流程，新舊版各三次

2026-12-25 03:05 更新：現在就先做這部分，做完再接著跑 `run.mjs` 剩下的輪次。用量若不夠全部跑完，這部分比後面的輪次重要。它量的是從寫規格到 PR 可以合併的整段流程，會在私人的 `tedliou/whetstone-sandbox` 開 PR（`tests/e2e` 一直用的那個 repo），不合併任何東西，三個公開 repo 都不會動到。

```bash
cd /e/whetstone-lab
[ -d whetstone-old ] || { git clone -q https://github.com/tedliou/whetstone whetstone-old && git -C whetstone-old checkout -q db8da74; }
[ -d whetstone-new ] || git clone -q -b claude/whetstone-lean-workflow https://github.com/tedliou/whetstone whetstone-new
cd whetstone && git pull --no-rebase
node experiments/lean-workflow/flow.mjs --work /e/whetstone-lab/lab --out experiments/pc/flow --old /e/whetstone-lab/whetstone-old --new /e/whetstone-lab/whetstone-new
```

推 `experiments/pc/flow` 之前同樣檢查路徑與帳號。`whetstone-new` 開跑後就不要再 pull，三輪要用同一版；請在 notes.md 記下它的 commit。`gh` 沒登入、sandbox 進不去，或有步驟被 auto 模式擋下時，記錄原因後跳過這部分，不用改權限。
