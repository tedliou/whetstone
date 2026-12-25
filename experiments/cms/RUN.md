# 在作者電腦上跑 CMS 大型對照

作者 2026-12-25 12:28 要求：用一個類似 WordPress 的 CMS 測試 Whetstone 在較大專案的表現（Python 後端、Vue 前端、MySQL、會員、JWT、OAuth MCP Server、Docker image）。這份檔案分階段補完；目前到第二階段。

## 會用到的東西（一次列齊）

| 項目 | 用途 | 範圍 |
|---|---|---|
| `claude -p`（opus、effort medium） | 受測的開發 session，可用網頁搜尋查官方文件 | 和 `experiments/pc` 相同的登入 |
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

## 第二階段：跑對照

2026-12-25 12:40 加入。環境檢查通過，Docker 記憶體調到 8 GB 之後就可以開始。

| 組別 | 做法 |
|---|---|
| `new` | 載入這條分支的 Whetstone plugin，用 `/whetstone:implement` 做每份規格 |
| `old` | 現行版的實作規則（TDD）加上兩個審查子代理。現行版的 skill 沒有 GitHub 就會停，所以用同樣的規則文字 |
| `none` | 只說照規格做完 |

三組各自從空專案開始，依序做 `specs/1.md` 到 `9.md`，每份規格一個新的 `claude -p`。一次只跑一個，三組輪流先跑，時間才不會互相影響。

先把映像抓好，讓第一組不用多等下載。路徑若和你的不同，換成你那份 clone 的位置：

```bash
for i in python:3.13-slim node:24-slim mysql:8.4 nginx:1.29-alpine; do docker pull -q $i; done
cd /e/whetstone-lab/cms-experiment
[ -d whetstone-new ] || git clone -q -b claude/whetstone-lean-workflow https://github.com/tedliou/whetstone whetstone-new
cd whetstone && git pull --no-rebase
```

`whetstone-new` 是受測的版本，開跑後不要再 pull，把它的 commit 寫進 `experiments/cms/notes.md`。

```bash
while true; do
  git pull -q --no-rebase
  node experiments/cms/run.mjs --work /e/whetstone-lab/cms-experiment/lab --out experiments/cms/results --root /e/whetstone-lab/cms-experiment/whetstone-new --one; code=$?
  gitleaks dir experiments/cms/results --no-banner || { echo "leak check"; break; }
  git add experiments/cms/results && git commit -q -m "test(experiments): 新增一份 CMS 實測結果" && git pull -q --no-rebase && git push -q
  [ $code -eq 10 ] || break
done; echo "ended with $code"
```

- 九份規格都可以跑了（2026-12-25 13:55）。結束代碼 0 表示全部跑完。
- 結束代碼 3 表示被用量、登入或錯誤擋下。推上已有結果，等一小時再試，連續兩次就停下回報。
- 每組第一份跑完後看一眼 `result.json`：`permissionDenials` 是 0、`check` 有數字。不對就停下，把原因寫進 `notes.md`。
- gitleaks 報出受測專案的本機預設值（例如範例用的 `JWT_SECRET`）時，寫進 `notes.md` 後可以照推；真的憑證就停下。
- 只能動 `cmslab-` 開頭的 Docker 資源，不要執行任何 `prune`。
- `lab/raw` 是完整對話紀錄，只留在電腦上。

## 第 4 到第 9 份規格

2026-12-25 18:45 加入。第 1 到第 3 份的比較在 `milestone-1/`。接下來只跑 `new` 和 `none`，共 12 次，用第二階段的同一段迴圈就會從第 4 份接著跑，已完成的會略過；`run.mjs` 只改了組別。`whetstone-new` 維持原本的 commit，`TEMP`、`TMP`、`TMPDIR` 照舊指到已共享的資料夾。

全部跑完就停下，把結束時間寫進 `notes.md`。驗收由雲端評分，電腦不用另外寫一套。

## 之後

九份規格都跑完了，結果在 `README.md`。兩組專案與全部資料都保留。要不要推到公開 repo、用 GitHub 的免費 runner 量 CI，由作者之後決定；在那之前不要建立 repo。
