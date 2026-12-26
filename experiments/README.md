# 實驗

這裡放比較不同寫法的工具與結論。原始紀錄、成品和驗收程式太大，放在分支 [`claude/whetstone-lean-workflow`](https://github.com/tedliou/whetstone/tree/claude/whetstone-lean-workflow/experiments)，那條分支要留著。完整討論在 [issue #27](https://github.com/tedliou/whetstone/issues/27)。

## 有哪些

| 實驗 | 問的問題 | 位置 |
|---|---|---|
| lean-workflow | 同樣的小題目，哪一組實作規則比較快、錯得比較少 | [這裡](lean-workflow/)；結果在分支的 [`pc/`](https://github.com/tedliou/whetstone/tree/claude/whetstone-lean-workflow/experiments/pc) |
| cms | 連做九份規格的大專案，差別還在不在 | 分支的 [`cms/`](https://github.com/tedliou/whetstone/tree/claude/whetstone-lean-workflow/experiments/cms) |
| align-flow | 從主管的一句話做到完：先問、寫規格、直接做，差在哪裡 | 分支 [`claude/whetstone-flow-experiments`](https://github.com/tedliou/whetstone/tree/claude/whetstone-flow-experiments/experiments/align-flow) |
| review-hands | 審查時照使用者的方式操作，會不會多抓到問題 | 同一條分支的 [`review-hands/`](https://github.com/tedliou/whetstone/tree/claude/whetstone-flow-experiments/experiments/review-hands) |
| regression | 範圍外的舊功能壞掉，上線前抓不抓得到 | 分支的 [`regression/`](https://github.com/tedliou/whetstone/tree/claude/whetstone-lean-workflow/experiments/regression) |

## 怎麼重跑

lean-workflow 與 cms 要登入過的 `claude` CLI，cms 與 regression 要 Docker。align-flow 與 review-hands 的做法寫在那條分支上。工作資料夾要放在任何 git repo 之外。

- 小題目：`node experiments/lean-workflow/run.mjs --work <工作資料夾> --out <結果資料夾> --rounds 4`。每個組別的規則是 `arms/` 的一個檔案，要測新寫法就多加一個，並寫進 `plan.mjs`。中斷後重跑會接著做。
- 整個流程：`flow.mjs`，涵蓋沒有遠端、只能 push、自動合併三種專案。GitHub 用 `tests/e2e/run.sh github`。
- CMS：照分支的 `cms/RUN.md`。每一份規格做完的專案都存成 git bundle，可以從任一份開始，不用重做前面的。
- 舊功能：題目在 `regression/faults/`，套在 CMS 第九份規格的成品上。
- `claude` CLI 不能用時（例如雲端），由子代理照 skill 文字執行。子代理不能再開子代理，所以審查要另外安排，時間也不能和 CLI 的結果比。

## 怎麼評分

- 驗收測試不給開發的 session 看，標準在看到結果前寫定並 commit。
- 比時間、費用、產品與測試的行數，再把錯誤埋進成品，看它自己的測試抓到幾個。
- 每個組別從同一個起點、用同一個模型。小題目每組至少三次；差距小於組內波動時，當作沒有差別。
- 結果相同的規則就拿掉。

## 試過的改法

| 改法 | 結果 | 決定 |
|---|---|---|
| 0.6.0 的 TDD，加兩個審查子代理 | 小題目中位數 111 秒，新版 38 秒；CMS 前三份規格 $13.4，新版 $7.3；品質看不出差別 | 拿掉 |
| 完全不給規則 | CMS 九份規格 $20.2，新版 $27.2；驗收都全過，但測試與產品程式碼較多 | 保留少量規則 |
| 多個 agent 平行做一份規格 | 中位數 111 秒對 51 秒，費用 $1.00 對 $0.24，驗收都全過 | 一個 session 做完 |
| 交付前請沒看過過程的審查者看一次 | 九份規格有七份找到真的缺陷；埋進去的錯誤 35/35 | 保留 |
| 審查後的修正再審一次 | 當初漏掉的回歸就在修正裡，重審 2/2 抓到 | 加入 |
| 每張票只跑相關測試，最後才跑全部檢查 | CMS 第九份規格 36.8 分降到 25.2 分，各一次 | 加入 |
| 每條需求另寫一套行為測試 | 53 個錯誤只多抓 1 個，多約 2,000 行，還會誤報 | 不採用 |
| 要求審查特別找舊行為的改變 | 和原本的審查差不多 | 不採用 |
| `align`：會改變現有行為時先問 | 有沒有這句都會問，各 3/3 | 不採用 |
| `implement`：審查有修正就再跑一次全部檢查 | 有沒有這句都會跑，各 3/3 | 不採用 |
| 動手前先問只有使用者能決定的事 | 9 個成品全部符合主管的期望；不問的 9 個每個都漏 1 到 3 項 | 保留 |
| `align` 比一句「先問我」多出的提問規則 | 兩邊都全部符合，各 9 個 | 提問部分不再加規則 |
| 一次做得完的改動不寫 `SPEC.md` | 平均 462 秒降到約 359 秒；9 個裡 2 個各差一個小地方，寫規格的 9 個都完整；故意做錯的需求，審查一樣 24/24 抓到 | 不採用：省下的時間抵不過漏掉的需求 |
| 審查時照使用者的方式操作，可能同時使用的地方兩個人一起用 | CMS 一直漏掉的問題 4/4（原本 0/5）；商店沒人知道的真缺陷 4/4（原本 0/6）；小專案每次多約 27 秒 | 不採用：只對多人使用的產品有意義 |
| 同一句改寫在專案自己的 `CLAUDE.md` | 商店的同一個缺陷 3/3，每次只報這 1 項。審查者被告知要先讀 `CLAUDE.md` | 專案專屬的檢查放這裡 |
| 通用說法：「程式讀到資料之後、用到之前，資料變了會怎樣」 | 商店的同一個缺陷 3/3，但每次多報 3 到 5 個較小的問題；只在網站型的商店上試過 | 不採用：沒有其他型態的證據 |
| 只叫審查把產品跑起來，不提兩個人 | 同一個問題 0/3，另有 2 次抓到相近的情境 | 不夠 |

## 還值得試的

以下是推測，還沒有數據。

- 新版比不給規則慢，差在檢查和審查。先量「最後才跑全部檢查」在多份規格上還省不省。
- 讓真人回答 `align` 的問題。目前主管由同一個模型扮演，結果可能偏樂觀。
- 更大的改動要不要寫 `SPEC.md`。目前只比過一次約 120 到 380 行的改動。
- 在 GitHub 的 runner 上量 CI 時間，目前只有本機的數字。
- 換一種專案，例如有畫面的桌面程式或遊戲客戶端。目前都是網站與後端，0.8.0 改寫過的規則也還沒有重新實測。
