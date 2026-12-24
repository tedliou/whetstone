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
/align -> /specify -> /implement -> /deliver -> merge
 你決定    寫成 spec     一路做完       審一次、CI     依 repo 設定
```

| 步驟 | 結果 |
|---|---|
| align | 用提問把方向講清楚，最後列出決定表。需要你的地方集中在這裡 |
| specify | 寫成 spec，開一個 draft PR，內含票與「哪些風險值得測」 |
| implement | 在這個 session 從頭做到尾：先想好整體，寫程式，補值得的測試，每張票一個 commit |
| deliver | 一次沒看過過程的審查、push、等 CI、轉成 ready |

設計原則：

- 一個 agent 做完一份 spec。多份 spec 依序做，不拆給平行的子代理，也就沒有衝突要解。
- 測試要值得才寫：規則、邊界、資料、權限、修過的 bug。文案、樣式、常數與框架本身不測。
- 要做的事都在 PR 裡，進度在 commit 裡。對話太長時 `/clear`，再執行 `/implement <PR 編號>` 就能接著做，換一台機器也一樣。
- 只有安全界線是固定的：不 force-push、不跳過 hook、不提交機密、不自己合併。其他交給模型判斷。

相依的 spec 預設等前一份 merge。不想等的時候可以疊成 [stack](skills/_shared/stacks.md)，用 GitHub 原生的 stacked pull requests，層數不限。

## 誰來合併

流程只有一套，差別只在最後一步，由 GitHub 的設定決定：

| 專案 | 誰合併 |
|---|---|
| 個人專案、實驗 | 沒有人：[PR gate](docs/gate.md) 審過就自動合併，高風險的才問你 |
| 需要人把關 | 你按合併；gate 可以只審不合併 |
| 要主管同意 | 主管核准後才能合併 |

設定方式見 [repo-setup.md](docs/repo-setup.md#who-merges)。

## Skill 清單

你可以用 `/名稱` 呼叫，Claude 也會在合適時自動呼叫：

| Skill | 用途 |
|---|---|
| [align](skills/align/SKILL.md) | 用提問把計畫問清楚，先方向後細節 |
| [specify](skills/specify/SKILL.md) | 把結論寫成 spec 與票，開成 draft PR |
| [implement](skills/implement/SKILL.md) | 在這個 session 把 spec 做完，每張票一個 commit |
| [deliver](skills/deliver/SKILL.md) | 審一次、push、等 CI，通過後轉成 ready |
| [inspect](skills/inspect/SKILL.md) | 由沒看過過程的審查者檢查一段變更與 spec 是否相符 |
| [commit](skills/commit/SKILL.md) | 只 stage 本次變更，寫 Conventional Commits 訊息 |
| [define](skills/define/SKILL.md) | 維護 GLOSSARY.md 與 ADR |
| [architect](skills/architect/SKILL.md) | 需要時檢查架構；`/architect overhaul` 規劃架構或技術線大改 |
| [gate](skills/gate/SKILL.md) | 需要時檢查 GitHub Actions 與合併設定，找出 CI 慢在哪裡 |

## 無人值守

`/implement all unattended` 會把所有已開好的 spec PR 依序做到 ready，不提問，可以設成 Claude Code 的排程任務。需要你決定的地方會停下來回報 `BLOCKED`，已完成的部分先 push，再做下一份。

## 授權

MIT。保留 Matt Pocock 的原始著作權聲明，見 [LICENSE](LICENSE)。
