# whetstone

[English](README.en.md)

給 Claude Code 用的個人 skill 組。從 [mattpocock/skills](https://github.com/mattpocock/skills) fork 出來後改寫，出處與差異見 [UPSTREAM.md](UPSTREAM.md)。

只有兩步：先談好，再一路做完。只需要 git；沒有遠端、公司內網的舊版 GitLab、GitHub 都走同一套。

## 安裝

需要 Claude Code 與 git。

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

## 流程

```
/align                    /implement                     合併
談好方向，講定要做什麼  ->  做完、測好、審一次、整理好  ->  依專案設定
你決定                    自動                           自動，或等人
```

| 步驟 | 結果 |
|---|---|
| align | 用提問把方向講清楚。一次做得完的改動，用十行內講定就接著做；要分次做、換人做或等人核准的，寫成 `SPEC.md`，放在這個改動自己的分支上 |
| implement | 同一個 session 從頭做到尾：照講定的內容做，補值得的測試，請沒看過過程的審查者看一次，最後交出一條可以合併的分支和一份摘要 |

- 寫了規格的改動，規格和進度都在分支裡。對話太長時 `/clear`，再執行 `/implement <分支>` 就能接著做，換一台機器也一樣。
- `SPEC.md` 只在施工期間存在，完成時移除，不會留在你的專案裡。
- 測試要值得才寫：規則、邊界、狀態的改變、修過的 bug。文案、樣式、常數與框架本身不測，CI 才不會越跑越久。
- 一個 agent 做完一份規格，多份依序做，沒有平行子代理的衝突要解。
- 有遠端就 push；專案用 PR 或 MR 就開一個；兩者都不能自動開時，給你要貼的內容和連結。
- 只有你的專案才需要的檢查，例如多人同時操作、切到背景再回來、舊存檔，寫進那個專案的 `CLAUDE.md`，審查時會照著看。
- 固定的界線只有安全：不 force-push、不跳過 hook、不提交機密、不改 repo 設定、不擅自合併。

`/implement all unattended` 會把所有寫好規格的分支依序做完，不提問，可以設成排程任務。

## 誰來合併

每個專案一項設定。在專案的 `CLAUDE.md` 寫一行，做完就自動合併：

```
Merge: auto
```

沒寫就停在做好的分支，等人看過再合併。由誰審核，是那個專案自己的規矩。

GitHub 專案可以另外接上 [PR gate](docs/gate.md)，由它審核並自動合併；這是選配。

## Skill 清單

| Skill | 用途 |
|---|---|
| [align](skills/align/SKILL.md) | 把方向談好，需要時寫成規格 |
| [implement](skills/implement/SKILL.md) | 把談好的內容或規格做成一條可以合併的分支 |
| [define](skills/define/SKILL.md) | 需要時：維護 GLOSSARY.md 與 ADR |
| [architect](skills/architect/SKILL.md) | 需要時：檢查架構；`/architect overhaul` 規劃大改 |
| [gate](skills/gate/SKILL.md) | 需要時：檢查 GitHub Actions，找出 CI 慢在哪裡 |

## 規則從哪裡來

實作規則是用實驗決定的：同樣的題目，比較有規則、少規則、沒有規則的結果。方法與數據在 [issue #27](https://github.com/tedliou/whetstone/issues/27) 和 [experiments](experiments/)。

## 授權

MIT。保留 Matt Pocock 的原始著作權聲明，見 [LICENSE](LICENSE)。
