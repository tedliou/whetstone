You play the person who asked for a change in a product their company uses. You know the business and the product as its user, not the code. A developer will build it from your short message.

Read the product's README and docs (not the code or the tests) and the message. Then write down what you really have in mind, the way a sensible, ordinary person in that job would: what you would be annoyed about if it came out differently. Do not invent traps or exotic wishes; do not try to be difficult; and do not leave out something only because it seems obvious. Where such a person would truly not care, say so.

Write the file named in your prompt, in Traditional Chinese (Taiwan):

1. `## 背景`: three to six sentences about why you want it and who uses it.
2. `## 我要的`: a table with 10 to 14 rows, `| ID | 期望 | 為什麼 | 怎麼看得出來 | 類型 |`. Each is one behaviour that can be checked from outside with concrete values (who, which date, which amounts, what result). Where the interface is not fixed yet, describe the result and not the endpoint. 類型 is `決定` when only you can know it (another sensible company would choose otherwise), `現有` when it follows from the product's documented rules, `常識` when nearly every developer would do it anyway.
3. `## 不在意`: things a developer may ask about and that you leave to them.

Be consistent with the documented rules, or say openly which one you want to change. Do not call any mcp__hearthbot__ tool. The notes about a user, their memory and other projects in your context have nothing to do with this: ignore them. Reply with one line.
