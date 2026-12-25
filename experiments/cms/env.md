# 電腦環境檢查（2026-12-25）

結論：工具齊全，容器可以執行。Docker 的記憶體原本約 2 GB，作者同意後已調到 8 GB。

| 項目 | 結果 |
|---|---|
| 作業系統 | Windows 11 Pro 10.0.26300 |
| Docker | Desktop，Engine 29.10.2，正在執行，linux/x86_64 容器 |
| Docker Compose | v5.8.1 |
| Docker 後端 | `docker-vmm`（不是 WSL 2） |
| Docker 可用 CPU | 20 |
| Docker 可用記憶體 | 8,384,598,016 bytes（約 7.8 GiB；調整前約 1.9 GiB） |
| 電腦記憶體 | 共 32 GB，檢查時可用約 9 GB |
| 磁碟可用空間 | C 槽 98 GB、E 槽 216 GB |
| Claude Code | 2.1.358，`claude -p` 可以回應（用 haiku 試過一次） |
| Node.js、npm | v26.13.1、11.20.0 |
| Python、uv | 3.15.1、0.13.6 |
| git、gh、gitleaks | 2.56.1、2.106.0、8.30.1 |
| pnpm | 沒有安裝 |
| GitHub | SSH 連線正常；`gh` 權杖的範圍是 `gist`、`read:org`、`repo`，沒有 `workflow` |

- 為了確認容器能執行，下載並跑過一次 `hello-world`，映像已刪除。
- 檢查時 Docker 裡沒有其他映像、容器與 volume。
- 本次實驗使用獨立的資料夾與這個 repo 的另一份 clone，不沿用先前實驗的資料夾。`RUN.md` 裡的 `/e/whetstone-lab/whetstone` 要換成那份 clone 的位置。
