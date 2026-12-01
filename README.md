# whetstone

[English](README.en.md)

給 Claude Code 用的個人 skill 組，只支援 GitHub。從 [mattpocock/skills](https://github.com/mattpocock/skills) fork 出來後改寫，出處與差異見 [UPSTREAM.md](UPSTREAM.md)。

設計重點：

- 不改專案設定，也不寫記憶。需要的時候呼叫就好，repo 資訊由腳本和專案文件推斷，推斷不出來才問。
- spec 與票寫在主目錄的 `.local/specs/<slug>/`，不進版控，也不開 GitHub issue。所有 worktree 都讀寫同一份。
- spec、票、PR、ADR、術語表都有固定模板：標題與結構固定用英文，內容用你習慣的語言。
- 提問用 Claude Code 的提問工具，每輪最多 4 題，先定方向再問細節。

## 安裝

每台電腦做一次：

```bash
gh auth login
git clone git@github.com:tedliou/whetstone.git
```

接著把 skill 連到 `~/.claude/skills`。macOS 與 Linux 用 symlink，Windows 用 junction（不需要系統管理員權限）：

```bash
bash whetstone/scripts/link.sh
```

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File whetstone/scripts/link.ps1
```

之後在 repo 裡 `git pull` 就會更新所有 skill。

## 主流程

```
/align -> /specify -> /implement -> /deliver -> 你在 GitHub merge
```

| 步驟 | 結果 |
|---|---|
| align | 用提問把需求問清楚，最後列出決定表 |
| specify | 寫出一或多份 spec（`spec.md` 與 `tickets.md`），一次問完拆分方式與執行決定，不碰 git |
| implement | 開分支，依序實作每張票，每張票一個 commit 並 push；第一張票完成後開 draft PR |
| deliver | 跑完整檢查與 inspect 並修正，在背景等 CI，CI 失敗先判斷原因再修，通過後轉成 ready |

執行決定（base、分支、是否開 draft PR、是否自動轉 ready）在 specify 結束時一次問完，之後 implement 接 deliver 一路做完，不再停下來問。

```
<主目錄>/.local/
  specs/<slug>/spec.md       specify 寫
  specs/<slug>/tickets.md    specify 寫，implement 更新狀態
  specs/<slug>/pr-notes.md   deliver 寫，接在 PR 內容的 spec 後面
  architecture/<slug>.md     architect 寫
```

### 一份 spec

```
specify -> implement (這個 session) -> draft PR -> deliver -> ready
```

### 多份 spec

`/implement a b c` 會為每份互不相依的 spec 開一個子代理，各自在自己的 worktree 裡實作並開 PR，全部通過後轉成 ready。主 session 只負責派工和彙整結果。有相依的 spec 要等前一份 merge 後才開工。

```
implement a b c
  ├─ 子代理 a (worktree) -> draft PR -> deliver -> ready
  ├─ 子代理 b (worktree) -> draft PR -> deliver -> ready
  └─ c 依賴 a：等 a merge 後再執行 /implement c
```

也可以自己開 worktree，或用 `claude agents` 派出本機的背景 session，各自執行 `/implement <slug>`；它們都讀寫主目錄的 `.local/`。

## Skill 清單

Claude 也能自動呼叫的：

| Skill | 用途 |
|---|---|
| [align](skills/align/SKILL.md) | 用提問把計畫問清楚，先方向後細節 |
| [specify](skills/specify/SKILL.md) | 把結論寫成一或多份 spec 與票 |
| [implement](skills/implement/SKILL.md) | 依序實作每張票並開 draft PR；多份 spec 時平行派給子代理 |
| [deliver](skills/deliver/SKILL.md) | 跑檢查與 inspect，更新 PR，CI 通過後轉成 ready |
| [inspect](skills/inspect/SKILL.md) | 用內建 `/code-review` 查程式碼、用子代理對照 spec，兩個軸分開回報 |
| [commit](skills/commit/SKILL.md) | 只 stage 本次變更，寫 Conventional Commits 訊息 |
| [define](skills/define/SKILL.md) | 維護 GLOSSARY.md 與 ADR |

只有你能呼叫的：

| Skill | 用途 |
|---|---|
| [architect](skills/architect/SKILL.md) | 依主流設計原則提出架構微調方案；`/architect overhaul` 規劃技術線或架構大改 |
| [gate](skills/gate/SKILL.md) | 檢查專案的 GitHub Actions 與合併設定，讓 PR 的 CI 又快又穩，修正交給 specify |

PR 轉成 ready 之後，想讓 Claude 繼續處理 review 留言，可以用 Claude Code 內建的 `/steward`。

## 授權

MIT。保留 Matt Pocock 的原始著作權聲明，見 [LICENSE](LICENSE)。
