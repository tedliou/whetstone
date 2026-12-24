# 在作者電腦上跑對照實驗

**2026-12-25 04:55：跑到第 4 輪就結束，結論已經穩定，不用再接著跑。** 第 4 輪的 `desk` 若已在跑，跑完推上來即可。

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

## 第二部分：新版整段流程，三種情境各三次

2026-12-25 03:30 改寫。原本的版本會在 GitHub 開 PR，電腦端先停下等作者同意，這樣判斷是對的，那一版已經拿掉。現在的 `flow.mjs` 只在 `lab` 資料夾內動作，不碰 GitHub，工具也和 `run.mjs` 一樣有清單（多一個 `Skill`，用來載入受測的 plugin）。

它從寫規格跑到分支完成，情境是：只有本地 git、只能 `git push` 的遠端（同資料夾裡的 bare repo，模擬舊版 GitLab）、專案設定 `Merge: auto`。舊版流程沒有 `gh` 就會停住，所以不比舊版。

```bash
cd /e/whetstone-lab
[ -d whetstone-new ] || git clone -q -b claude/whetstone-lean-workflow https://github.com/tedliou/whetstone whetstone-new
node whetstone/experiments/lean-workflow/flow.mjs --work /e/whetstone-lab/lab --out whetstone/experiments/pc/flow --root /e/whetstone-lab/whetstone-new
```

在下一個區塊結束後先跑這部分，再接著跑 `run.mjs`。推 `experiments/pc/flow` 之前同樣檢查路徑與帳號，並在 notes.md 記下 `whetstone-new` 的 commit；開跑後就不要再 pull 它。

## 第三部分：定稿的 implement 再走一次

2026-12-25 04:00 加入。`trim` 組和 `new` 組抓錯能力接近、時間少三成，所以 implement 改用 `trim` 的寫法。請用新的 clone 重跑第二部分，確認整段流程沒有因此變差，之後接著跑 `run.mjs`。同樣只在 `lab` 內動作。

```bash
cd /e/whetstone-lab
[ -d whetstone-final ] || git clone -q -b claude/whetstone-lean-workflow https://github.com/tedliou/whetstone whetstone-final
node whetstone/experiments/lean-workflow/flow.mjs --work /e/whetstone-lab/lab-final --out whetstone/experiments/pc/flow-final --root /e/whetstone-lab/whetstone-final
```
