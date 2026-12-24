# 作者電腦環境確認

狀態：通過。`claude -p` 可以登入、建檔與執行，正在等 `experiments/pc/RUN.md`。

- 日期：2026-12-25 01:42（台灣時間）
- 環境：Windows 11、Claude Code 2.1.353、Node.js v26.13.1
- 工作資料夾：`E:\whetstone-lab`

## 試跑

題目是建立一個 `sum.mjs`，再用 node 執行一次。指令如下：

```bash
claude -p "<題目>" --output-format json --model sonnet --effort low --permission-mode auto --tools "Read,Write,Edit,Bash" --setting-sources project --strict-mcp-config --max-budget-usd 0.5
```

| 項目 | 結果 |
| --- | --- |
| 登入 | 正常 |
| 建檔與執行 | `sum.mjs` 已建立，另外用 node 重跑，輸出是 5 |
| 同意視窗 | 沒有出現，`permission_denials` 是空的 |
| 時間 | `duration_ms` 3456、`duration_api_ms` 2708，外部計時 4.9 秒 |
| 輪數 | `num_turns` 2 |
| token | 輸入 4、快取寫入 4096、快取讀取 11923、輸出 275 |
| 費用欄位 | `total_cost_usd` 0.0203，依定價換算 |
| 實際模型 | `claude-sonnet-5-6` |

## 限制

- 只跑了一次小題目。較長的題目會不會有指令被 auto 模式擋下，要看每次結果的 `permission_denials`。
- `--setting-sources project` 不載入使用者層級的設定。
- `--tools` 限制的是可用的工具，不是資料夾。`Bash` 仍可能碰到實驗資料夾以外的檔案。

## 經過

01:40 第一次試跑失敗，原因是登入過期。作者重新登入後，01:42 重跑通過。
