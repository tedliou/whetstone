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
/align -> /specify -> /implement -> /ship -> 你在 GitHub merge
```

每一步結束時會問要不要接著做下一步，回「好」就繼續。也可以隨時單獨呼叫任何一步。

| 步驟 | 結果 |
|---|---|
| align | 用提問把需求問清楚，最後列出決定表 |
| specify | 寫出 `spec.md` 與 `tickets.md`，不碰 git |
| implement | 問過你之後開分支、套用術語變更、push 並開 draft PR，再依序實作每張票，每張票一個 commit |
| ship | review 並修正，用 spec 重建 PR 內容，問過你之後 push 並轉成 ready |

```
<主目錄>/.local/
  specs/<slug>/spec.md       specify 寫
  specs/<slug>/tickets.md    specify 寫，implement 更新狀態
  specs/<slug>/pr-notes.md   ship 寫，接在 PR 內容的 spec 後面
  architecture/<slug>.md     architect 寫
```

要同時做幾個需求時，先為每個需求開一個 worktree，在各自的 worktree 裡走完主流程。spec 也可以先在主目錄寫好幾份，再讓每個 worktree 各自 implement。

## Skill 清單

Claude 也能自動呼叫的：

| Skill | 用途 |
|---|---|
| [align](skills/align/SKILL.md) | 用提問把計畫問清楚，先方向後細節 |
| [specify](skills/specify/SKILL.md) | 把結論寫成 spec 與票 |
| [implement](skills/implement/SKILL.md) | 開分支與 draft PR，先寫測試，依序實作每張票 |
| [ship](skills/ship/SKILL.md) | review 後更新 PR 並轉成 ready |
| [review](skills/review/SKILL.md) | 依規範與 spec 兩個軸檢查一段變更 |
| [commit](skills/commit/SKILL.md) | 只 stage 本次變更，寫 Conventional Commits 訊息 |
| [define](skills/define/SKILL.md) | 維護 GLOSSARY.md 與 ADR |

只有你能呼叫的：

| Skill | 用途 |
|---|---|
| [architect](skills/architect/SKILL.md) | 依主流設計原則提出架構微調方案；`/architect overhaul` 規劃技術線或架構大改 |

## 授權

MIT。保留 Matt Pocock 的原始著作權聲明，見 [LICENSE](LICENSE)。
