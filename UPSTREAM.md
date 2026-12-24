# 上游出處

[English](UPSTREAM.en.md)

whetstone 是 [mattpocock/skills](https://github.com/mattpocock/skills) 的 fork，起點是 commit `5beb35b`（v1.3.1，2026-10-19），在這個 repo 裡標為 tag `upstream-base`。保留了完整的 git 歷史，但不在 GitHub 的 fork network 裡，也不設 upstream remote。

## 各 skill 的來源

| whetstone | 上游 | 處理方式 |
|---|---|---|
| align | grill-me、grill-with-docs、grilling | 合併並改名，改用提問工具，先方向後細節 |
| specify | to-spec、to-tickets | 合併並改名，spec 改存在 draft PR，不再開 GitHub issue |
| implement | implement、implement-spec、tdd | 合併，依序做票、每張票一個 commit；0.6.0 之後不再採用 TDD，改為只寫值得的測試（[實驗紀錄](https://github.com/tedliou/whetstone/issues/27)） |
| deliver | pr | 改名並改寫，PR 內容就是 spec，CI 通過後自動轉 ready |
| inspect | code-review | 改名並改寫，改成一位沒看過過程的審查者，同時看程式碼與 spec |
| commit | 無 | 新寫 |
| define | domain-modeling | 改名並改寫，術語表改成表格，ADR 改用 MADR 精簡版 |
| architect | improve-codebase-architecture、codebase-design | 合併並改名，分成微調與大改兩種模式 |
| gate | 無 | 新寫 |

## 沒有帶過來的

- skill：ask-matt、wayfinder、teach、to-questionnaire、wizard、triage、prototype、research、wait-what，以及 misc、in-progress、deprecated 底下的全部。
- 0.1.0 保留、0.2.0 移除的 skill：diagnosing-bugs、writing-for-agents、handoff、retro、setup-whetstone。
- GitLab 與本機文件的 issue tracker 支援。
- triage 用的 label 與 `docs/agents/` 底下的設定檔。
- 其他 agent 的設定（`agents/openai.yaml`）、文件網站、changesets 與發版流程。

## 追蹤上游

在 mattpocock/skills 設了 Watch → Releases。上游有新版時：

```bash
git fetch https://github.com/mattpocock/skills main
git log --oneline upstream-base..FETCH_HEAD
```

有值得採用的改動就重新改寫，並在下方記錄。

## 已採用的上游改動

（目前沒有）
