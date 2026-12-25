# 在作者電腦上跑 CMS 大型對照

作者 2026-12-25 12:28 要求：用一個類似 WordPress 的 CMS 測試 Whetstone 在較大專案的表現（Python 後端、Vue 前端、MySQL、會員、JWT、OAuth MCP Server、Docker image）。這份檔案分階段補完；目前只有第一階段可以執行。

## 會用到的東西（一次列齊）

| 項目 | 用途 | 範圍 |
|---|---|---|
| `claude -p`（opus、effort medium） | 受測的開發 session | 和 `experiments/pc` 相同的登入 |
| Docker（Desktop 或 Engine，含 compose） | 建置與執行受測專案 | 只操作名稱以 `cmslab-` 開頭的 compose 專案、容器、映像與 volume |
| Docker Hub 等公開映像 | `python`、`node`、`mysql`、`nginx`、`playwright`、`gitleaks` | 只下載，約 5 到 10 GB |
| PyPI 與 npm 套件 | CMS 的相依套件 | 只裝在容器內，不裝在 Windows 上 |
| 本機連接埠 | 開啟受測網站 | `127.0.0.1` 的 18000 到 18999 |
| 資料夾 `E:\whetstone-lab` | 全部檔案 | 不動其他資料夾 |
| git、GitHub | 推結果到這條分支 | CMS 專案本身先只用本地 git，不推 |

不需要系統管理員權限，不改系統設定，不開防火牆，不需要操作桌面。電腦睡眠會中斷執行。

## 第一階段：環境檢查

只查看，不安裝、不下載：

```bash
cd /e/whetstone-lab/whetstone && git pull --no-rebase
claude --version; node --version; git --version
docker version; docker compose version; docker info
df -h /e
```

把結果寫進 `experiments/cms/env.md` 並推上來：Docker 有沒有裝、有沒有在跑、伺服器是 linux 容器嗎、可用的 CPU、記憶體與磁碟。不要寫帳號、主機名稱與完整本機路徑。

- Docker 有裝但沒開：啟動 Docker Desktop 再查一次。
- Docker 沒裝：不要自己裝，寫進 `env.md`，並回報這件事需要作者決定。

推完後等這份檔案出現「第二階段」，每 5 分鐘 `git pull` 一次。
