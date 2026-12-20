# whetstone

[English](README.en.md)

給 Claude Code 用的個人 skill 組，只支援 GitHub。從 [mattpocock/skills](https://github.com/mattpocock/skills) fork 出來後改寫，出處與差異見 [UPSTREAM.md](UPSTREAM.md)。

設計重點：

- 不改專案設定，也不寫記憶。需要的時候呼叫就好，repo 資訊由腳本和專案文件推斷，推斷不出來才問。
- spec 就是 draft PR：標題與內容就是 spec 和票，不開 GitHub issue，也不在本機存檔。所有 worktree、子代理、機器、雲端 session 都讀同一份。
- spec、票、PR、ADR、術語表都有固定模板：標題與結構固定用英文，內容用你習慣的語言。
- 提問用 Claude Code 的提問工具，每輪最多 4 題，先定方向再問細節。
- 本機與 Claude Code 雲端 session 都能用：GitHub 操作集中在腳本，只用 REST，只有轉 ready 在雲端改走雲端提供的路由。

## 安裝

需要 Claude Code、git，以及已登入的 GitHub CLI（`gh auth login`）。

方法一，連結到 `~/.claude/skills`，指令是 `/align` 這類短名稱，`git pull` 就能更新：

```bash
git clone https://github.com/tedliou/whetstone.git
```

macOS 與 Linux 用 symlink；Windows 用 junction（不需要系統管理員權限），請用 PowerShell 版，不要用 Git Bash。已存在同名的個人 skill 會被跳過：

```bash
bash whetstone/scripts/link.sh
```

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File whetstone/scripts/link.ps1
```

方法二，用 Claude Code 的 plugin 安裝，指令帶前綴，例如 `/whetstone:align`：

```
/plugin marketplace add tedliou/whetstone
/plugin install whetstone@whetstone
```

## 主流程

```
/align -> /specify -> /implement -> /deliver -> 你在 GitHub merge
```

| 步驟 | 結果 |
|---|---|
| align | 用提問把需求問清楚，最後列出決定表 |
| specify | 寫出一或多份 spec，一次問完拆分方式與執行決定，每份開成一個 draft PR（不必切換分支） |
| implement | 切到 spec 的分支，依序實作每張票，每張票只跑相關檢查，一個 commit，不 push |
| deliver | 跑快檢查與 inspect 並修正，push 一次，在背景等 CI 跑完整測試，CI 失敗先判斷原因再修，通過後轉成 ready |

執行決定（base 與分支、跑哪些 spec、有相依時是否疊成 stack、是否自動轉 ready、由誰實作）在 specify 開 PR 前一次問完，之後 implement 接 deliver 一路做完，不再停下來問。

### 一份 spec

```
specify -> draft PR -> implement (這個 session) -> deliver -> ready
```

想讓這個 session 空出來（例如接著規劃下一個功能），在 specify 時選擇交給子代理，或執行 `/implement <PR 編號> subagent`。子代理在自己的 worktree 實作到 deliver，結束時回報 `READY`、`DRAFT` 或 `BLOCKED`；`BLOCKED` 的問題由這個 session 問你，再把答案轉給子代理。

```
implement 12 subagent
  └─ 子代理 #12 (worktree) -> 實作 -> deliver -> ready
```

### 多份 spec

`/implement 12 13 14`（PR 編號）會為每份互不相依的 spec 開一個子代理，各自在自己的 worktree 裡實作，全部通過後轉成 ready。主 session 只負責派工和彙整結果。有相依的 spec 要等前一份 merge 後才開工。

```
implement 12 13 14
  ├─ 子代理 #12 (worktree) -> 實作 -> deliver -> ready
  ├─ 子代理 #13 (worktree) -> 實作 -> deliver -> ready
  └─ #14 依賴 #12：等 #12 merge 後再執行 /implement 14
```

### Stack

有相依的 spec 通常要等前一份 merge 才開工。若前一份的 review 要等，可以在 specify 時選擇疊成 stack：兩份以上的 spec 排成一直線（層數不設上限），每份的 PR 指向下面那份的分支，並用 GitHub 原生的 [stacked pull requests](https://docs.github.com/en/pull-requests/get-started/about-stacked-prs) 連起來。上層不必等下層 merge 就能開工。

```
main
 └─ #21 export-core  (base main)
     └─ #22 export-csv (base export-core)
         └─ #23 export-ui (base export-csv)
implement 21 22 23 -> 依序實作，每層 push 後就做上一層 -> 頂層 push 後由下往上等 CI -> 三個 PR 都 ready
你在 GitHub 由下往上 merge；GitHub 會自動把下一層改指向 main
```

- 上層不等下層的 CI。下層 CI 失敗時，修好後用 merge 帶進上面各層，再由各層自己的 CI 重新驗證。
- 下層 review 後又加了 commit，執行 `/deliver <下層>`，它會用 merge 把新 commit 帶進上面各層，不 rebase、不 force-push。
- GitHub 不允許先 merge 上層，所以每一層都可以先轉成 ready。
- 底層 merge 後，GitHub 會在伺服器端 rebase 上面各層。這些 commit 是否簽章，GitHub 文件說法不一，實測沒有簽章；專案若要求簽章，請留意。
- 樹狀相依、GitHub Enterprise Server，或 stack 連不起來時，照舊等前一份 merge。

也可以自己開獨立 session，各自執行 `/implement <PR 編號>`，適合想在另一個視窗或另一台機器盯著、中途要回答問題的時候：

- 終端機：`claude --worktree <名稱>`，進去後執行 `/implement <PR 編號>`。
- agent view：在派工輸入框輸入 `/implement <PR 編號>`。背景 session 預設會自己 commit、push，必要時開 draft PR；spec 的 PR 已經存在，所以 prompt 裡請說明 PR 由 whetstone 管理，不要另開。

進度記在 git：每張票一個帶 `Refs: T<n>` 的 commit，所以任何 session 都能從上次停下的地方接著做。票的 commit 在 deliver 才 push；run 中途停下（BLOCKED、DRAFT、停下來問）時會先 push，別台機器也能接手。session 當掉時，未 push 的 commit 只留在原機器上。

## Skill 清單

你可以用 `/名稱` 呼叫，Claude 也會在合適時自動呼叫：

| Skill | 用途 |
|---|---|
| [align](skills/align/SKILL.md) | 用提問把計畫問清楚，先方向後細節 |
| [specify](skills/specify/SKILL.md) | 把結論寫成一或多份 spec 與票，各開成 draft PR |
| [implement](skills/implement/SKILL.md) | 在 spec 的分支上依序實作每張票，先寫測試；多份 spec 或加上 `subagent` 時派給子代理 |
| [deliver](skills/deliver/SKILL.md) | 跑檢查與 inspect，更新 PR，CI 通過後轉成 ready |
| [inspect](skills/inspect/SKILL.md) | 用內建 `/code-review` 查程式碼、用子代理對照 spec，兩個軸分開回報 |
| [commit](skills/commit/SKILL.md) | 只 stage 本次變更，寫 Conventional Commits 訊息 |
| [define](skills/define/SKILL.md) | 維護 GLOSSARY.md 與 ADR |
| [architect](skills/architect/SKILL.md) | 依主流設計原則提出架構微調方案；`/architect overhaul` 規劃技術線或架構大改；deliver 完成後自動檢查改到的區域 |
| [gate](skills/gate/SKILL.md) | 檢查專案的 GitHub Actions 與合併設定，讓 PR 的 CI 又快又穩；CI 太慢或沒有時 deliver 自動呼叫 |

## 無人值守

你只核准方向（spec），其餘自動，merge 由你。

```
/implement all ─► 依相依順序做完所有已核准的 spec PR（平行）
   每張票：TDD、相關檢查、commit（deliver 時才 push）
   修不好 ─► 找根因 ─► 還是不行 ─► BLOCKED，換下一份
deliver ─► ready ─► architect 檢查改到的區域、必要時 gate
              └─► 發現問題就開 proposal 標籤的 spec PR，等你拿掉標籤才會被做
```

- 設計決定能自動驗證的，都在 CI 加檢查（fitness function），之後的 agent 違反就會紅燈，專案不會慢慢走樣。
- 開工前先跑一次快檢查，分支本來就壞的話直接回報，不在不是自己造成的錯誤上打轉。
- 套件與 API 的用法以專案所用版本的官方文件為準，網址與版本寫進 spec。
- 可以把 `/implement all` 設成 Claude Code 的排程任務定時執行。

PR 轉成 ready 之後，想讓 Claude 繼續處理 review 留言，可以用 Claude Code 內建的 `/steward`。

## 授權

MIT。保留 Matt Pocock 的原始著作權聲明，見 [LICENSE](LICENSE)。
