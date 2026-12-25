# How to write a fault

A fault is a small change to product code that breaks something users already had. It is the kind of slip a developer or an AI makes while working on something else: a condition that lost a case, a field that is no longer sent, a permission that became too wide or too narrow, a list that forgets a filter, a page that no longer refreshes, a default that changed.

Rules
- Somebody who uses the site or its API sees the difference, and one of the requirements in ../specs (a later spec overrides an earlier one) says how it should be. Not: speed, wording, looks, logging, dead code, races that need luck, or anything that stops the whole site.
- It compiles: ruff, mypy and vue-tsc stay clean. An obvious crash of every request does not count.
- One fault breaks one behaviour. Faults are independent, and each is applied alone to the original code.
- Spread them over all nine specs, and over what is used often and rarely.

Format: faults.json, a list of
{"id":"A1-01","side":"backend|frontend","area":"permission|data|flow|page","spec":"s3 R4","severity":"high|medium|low","edits":[{"file":"backend/app/x.py","old":"exact text that occurs once in the file","new":"..."}],"broken":"one sentence: what a user sees now","witness":"steps that show it, with the expected and the actual result"}
high: money, data, or security would be hurt or a main feature stops; medium: a feature gives a wrong result; low: an edge.
