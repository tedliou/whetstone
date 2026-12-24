# 作者電腦環境確認

狀態：未通過。`claude -p` 的登入已過期，還不能跑對照實驗。

- 日期：2026-12-25 01:40（台灣時間）
- 環境：Windows 11、Claude Code 2.1.353、Node.js v26.13.1
- 工作資料夾：`E:\whetstone-lab`

## 試跑

題目是建立一個 `sum.mjs` 並執行一次，指令如下：

```bash
claude -p "<題目>" --output-format json --model sonnet --effort low --permission-mode auto --tools "Read,Write,Edit,Bash" --setting-sources project --strict-mcp-config --max-budget-usd 0.5
```

| 項目 | 結果 |
| --- | --- |
| 登入 | 失敗，訊息是「this login reached its time limit and cannot be renewed」 |
| 花費與 token | 都是 0，請求沒有送到模型 |
| 時間欄位 | JSON 有 `duration_ms` 與 `duration_api_ms` |
| token 欄位 | JSON 有 `usage`、`modelUsage` 與 `total_cost_usd` |
| 同意視窗 | 沒有出現，但題目沒有真的執行，不能證明 auto 模式全程不用同意 |

## 要解除的條件

由作者本人在這台電腦執行 `claude auth login`。Claude 桌面版的登入不能給它啟動的 `claude -p` 使用。登入後要重跑一次試跑。

錯誤訊息說桌面版 session 的子代理仍可使用，但那和 `claude -p` 是不同的執行環境，沒有拿來代替。
