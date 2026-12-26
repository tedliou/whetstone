# Changelog

格式依 [Keep a Changelog](https://keepachangelog.com/en/1.1.0/)，版本號依 [Semantic Versioning](https://semver.org/)。

## [0.8.0] - 2026-12-26

規則改成適用大部分專案，不偏向網站、後端或 Node。流程、指令與設定都和 0.7.0 相同。改寫後的文字沒有重新實測；實驗數據都來自網站型專案，還沒有在客戶端、遊戲、命令列工具或函式庫上驗證。

### Changed

- implement 的測試規則：只有不啟動就看不到的行為，才啟動整個程式或其他啟動很慢的東西。原本只提到 process、server 與 browser。
- gate 的 CI 範本：不再以 Node 與 npm 為準，改成填入專案自己的安裝、檢查與測試指令。
- architect 的原則與例子：不再只舉資料庫、HTTP 與雲端服務。

### Added

- 說明專案專屬的檢查寫在哪裡：只有某個專案需要的檢查，寫進那個專案的 `CLAUDE.md`。
- `experiments/` 記錄這一輪試過的改法。小改動不寫規格檔、審查時模擬兩個人同時操作，這兩項都沒有採用，原因在 [issue #27](https://github.com/tedliou/whetstone/issues/27)。

## [0.7.0] - 2026-12-26

流程改成兩步，只需要 git：`align` 談好並寫成規格，`implement` 做到可以合併。測試只留值得的，不再採用 TDD。規則依實驗決定，紀錄在 [issue #27](https://github.com/tedliou/whetstone/issues/27) 與 `experiments/`。與 0.6.0 不相容：先把進行中的 draft PR 規格做完再更新。

### Added

- 沒有遠端、只能 `git push` 的舊版 GitLab、GitHub 都走同一套流程。能開 PR 或 MR 就開，不能就給要貼的內容。
- 每個專案一項合併設定：`CLAUDE.md` 寫 `Merge: auto` 就在做完後自動合併，沒寫就停下等人。
- gate 的 `merge: manual`：照樣審核，但由人合併。
- 「什麼不該測」的規則：文案、樣式、常數、語言與套件本身的行為都不寫測試。

### Changed

- 規格改放在自己分支的 `SPEC.md`，做完時移除，不再放在 draft PR。
- implement 由一個 session 做完整份規格，多份依序做。每張票只跑相關測試，全部檢查在最後一張票之後跑一次。
- 完成前由一個沒看過過程的審查者檢查一次，修正的部分再由另一個審查者檢查一次。

### Removed

- specify、deliver、inspect、commit：前三個併入 align 與 implement，commit 交給 Claude Code 本身。
- TDD 循環、stack，以及 `skills/_shared` 的腳本與模板。

## [0.6.0] - 2026-12-20

stack 不再限制層數：兩份以上的 spec 都能疊成一個 stack。既有指令與預設行為不變。

### Changed

- stack：拿掉最多三份 spec 的上限，任意長度的直線都可以疊。
- `pr stack`：接受兩個以上的 PR（`pr stack <bottom> <next> [<more>...]`），不再拒絕第四個以後的 PR。

## [0.5.0] - 2026-12-04

測試與 CI 分層：每張票只在本機跑相關檢查並 commit，deliver 在 inspect 之後 push 一次，完整測試交給 CI 跑一次。既有指令與參數不變，也不 force-push。

### Added

- 相關檢查（related checks）：lint、型別檢查，加上變更範圍內的測試。指令從專案的文件、manifest 與既有 script 找，找不到時用票的 Verify，不自行發明。子代理的 brief 也帶這組指令。
- specify：runner 能選出變更檔案的測試、repo 卻沒有指令時，T0 之後的第一張票補上 `test:related`，並記在 Design。

### Changed

- implement 每張票只跑 Verify 與相關檢查；碰到共用核心、跨層介面、全域設定，或是依賴升級、大型重構、rename、migration 的票，改跑快檢查。開工前的快檢查基準不變。
- implement 每張票只 commit，不 push。run 在 deliver 的 push 之前停下（BLOCKED、DRAFT、停下來問、交接）或使用者要求時才先 push，讓別的 session 能從 origin 接手。session 當掉時，未 push 的 commit 只留在原機器上。
- deliver 的順序改為：快檢查、inspect 與修正（每個修正跑相關檢查）、push 一次、等 CI。沒有 PR CI 的 repo 改在本機跑完整檢查；`ci fail` 修好後與 `ci conflict` merge base 並跑快檢查後，都回到 push 那一步，stack 中會一併 restack。
- Ready rule：本機快檢查與修正後的相關檢查通過、inspect 沒有未處理的 must-fix、CI 通過；CI 沒有跑的地方改為本機完整檢查通過。
- stack：下層 push 後就開始上層的票，各層的 CI 等頂層 push 後由下往上處理；下層 CI 失敗時修好、push 並 `pr restack`，上層由自己的 CI 重新驗證。deliver 不再於開始時執行 `pr restack`，只在 push 之後執行，因為 restack 不接受有未推送 commit 的分支。
- spec 模板的 Verify 寫只跑這張票測試的指令（測試檔路徑或相關測試指令），不寫整套測試。

## [0.4.0] - 2026-12-03

新增可選的 stacked PR 路線：有相依的 spec 可以疊成 GitHub 原生 stack，上層不必等下層 merge 就開工。既有指令與預設行為不變，也不 force-push。

### Added

- 執行決定 Dependent specs：有相依的 spec 等前一份 merge（預設），或疊成 stack。只有 GitHub 原生 stacked PR 可用時才會問。
- stack：最多三份 spec 排成直線，每份的 PR 指向下面那份的分支，用 GitHub 原生 stacked pull requests 連起來；同一個 stack 由同一個 session 或子代理依序實作。
- `pr stack`：檢查原生 stack 是否可用，或把 2 到 3 個 PR 連成 stack（REST `/repos/{owner}/{repo}/stacks`）。
- `pr restack`：由下往上把每一層下面的分支 merge 進來並一般 push；底層 merge 後 GitHub 改寫上層時，本機分支若沒有未推送的 commit，就直接對齊 origin。
- 腳本測試以本機 bare repo 當 origin，涵蓋 restack 的 merge、對齊、未推送報錯、衝突四種情況。

### Fixed

- `context` 的 `done` 只沿 first parent 計算。過去從 base 或 stack 下層 merge 進來的 commit 帶有自己的 `Refs: T<n>`，會被誤算成這份 spec 已完成的票；e2e 實測時，上層的 T1 因此顯示為已完成。
- 底層合併後，GitHub 在伺服器端 rebase 上層時會丟掉 `pr open` 建立的空 commit `chore: open <branch>`，`context` 因此回報 `done -`，已完成的票會被重做。現在找不到這個 commit 時，改算其他 origin 分支都沒有的 commit（包含這個分支的上層分支除外）；`pr restack` 也會一併 fetch 第一個 PR 的 base，讓這個計算用到最新的 base。

### Changed

- implement 把同一個 stack 的 spec 視為一個工作單位，依序實作；子代理的 brief 可以帶多個 PR。
- deliver 在 stack 中開始時與 push 後執行 `pr restack`；上層的 `ci none` 不算通過。

## [0.3.0] - 2026-12-03

新增可選的 sub session 路線：一份 spec 也能交給子代理實作，主 session 保持空閒。既有指令與預設行為不變。

### Added

- 執行決定 Builder：一份 spec 由這個 session 實作（預設），或交給自己 worktree 裡的子代理。`/implement <PR 編號> subagent` 也能選擇子代理，`/clear` 之後仍然有效。
- README 說明如何自己開獨立 session（`claude --worktree`、agent view）執行 `/implement <PR 編號>`，以及背景 session 預設的 git 行為。

### Changed

- implement 派工前，若目前的 worktree 在某份 spec 的分支上，先切回 base，因為 git 一次只能在一個 worktree checkout 同一個分支。
- 子代理的回覆沒有 `READY`、`DRAFT`、`BLOCKED` 任何一行時視為 `DRAFT`，之後執行 `/implement <PR 編號>` 會從已完成的票接著做。
- 子代理的 brief 明確要求不開 PR、不建立分支。

## [0.2.0] - 2026-12-01

整套重新設計：spec 改存在 draft PR，skill 從 16 個精簡為 9 個，並支援無人值守開發。與 0.1.0 不相容。

### Added

- 主流程 align → specify → implement → deliver。specify 把每份 spec 開成 draft PR，PR 的標題與內容就是 spec 與票；不必切換分支。
- `/implement all`：依相依順序做完所有已核准的 spec PR；多份 spec 時每份一個 worktree 子代理平行實作，子代理不提問，需要決定時回報 BLOCKED。
- gate：依檢查表稽核 GitHub Actions 與合併設定（concurrency、逾時、權限、釘 SHA、Dependabot、測試分層、平行 job、設計檢查）。
- 設計檢查（architectural fitness function）：能自動驗證的設計決定都在快檢查裡加一個檢查；spec 的 Design 表有 Check 欄，ADR 有 Confirmation 段落。跨 spec 的決定只記一次 ADR。
- deliver 轉 ready 後，architect 自動檢查改到的區域，CI 太慢或沒有時 gate 也會執行；發現的問題開成帶 `proposal` 標籤的 spec PR，拿掉標籤才算核准。
- 修不好就停下來（failing checks）：同一個失敗修兩次還不過，就撤掉無效修改、重現、量測、找根因，經同意再修。
- 測試分成 small、medium、large；每張票只跑快檢查，完整檢查在 deliver 跑一次。
- 腳本 `pr`（open、view、edit、notes、ready、queue）、`ci-wait`、`ci-facts`，各有 bash 與 PowerShell 版本；GitHub 呼叫只用 REST，雲端 session 也能用。
- `tests/e2e/run.sh`：用 headless Claude Code 對 sandbox repo 跑完整流程。

### Changed

- grill 改名 align，改用提問工具，每輪最多 4 題，先定方向再問細節。
- to-spec 與 to-tickets 合併為 specify；pr 改名 deliver；review 改名 inspect，程式碼軸改用內建 `/code-review`；domain-modeling 改名 define，術語表改成表格，ADR 改用 MADR。
- improve-codebase-architecture 改名 architect，分為 tune、overhaul、proposal 三種模式，報告寫到暫存目錄。
- 進度只記在 git：每張票一個帶 `Refs: T<n>` 的 commit。
- 模板的標題與結構固定用英文，內容用使用者的語言。

### Removed

- GitHub issue 與 sub-issue 的 spec 與票，以及 `tickets`、`land` 腳本。
- to-tickets、tdd（併入 implement）、codebase-design、writing-for-agents、diagnosing-bugs、handoff、retro、setup-whetstone。
- 寫入 auto memory 與專案設定檔的行為。

## [0.1.0] - 2026-10-30

第一個版本：從 mattpocock/skills 改寫，spec 與票使用 GitHub issue 與 sub-issue。

[0.8.0]: https://github.com/tedliou/whetstone/compare/v0.7.0...v0.8.0
[0.7.0]: https://github.com/tedliou/whetstone/compare/v0.6.0...v0.7.0
[0.6.0]: https://github.com/tedliou/whetstone/compare/v0.5.0...v0.6.0
[0.5.0]: https://github.com/tedliou/whetstone/compare/v0.4.0...v0.5.0
[0.4.0]: https://github.com/tedliou/whetstone/compare/v0.3.0...v0.4.0
[0.3.0]: https://github.com/tedliou/whetstone/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/tedliou/whetstone/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/tedliou/whetstone/releases/tag/v0.1.0
