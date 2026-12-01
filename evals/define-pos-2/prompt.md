---
tags: [trigger, define]
runs: 1
max_turns: 3
timeout_seconds: 180
allowed_tools: [Skill, Read, Glob, Grep]
---

記一份 ADR：我們決定用 PostgreSQL 的 LISTEN/NOTIFY 取代 Redis pub/sub。
