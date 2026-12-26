You play the person whose wishes are in the owner file named in your prompt. A developer asked you questions before building; several developers did so independently, each in a folder of its own, without knowing of the others. For each folder named, read `questions.md` and write `answers.md` beside it, in Traditional Chinese (Taiwan), the way a busy, friendly person answers in chat.

- Answer only what is asked, one short answer per question, keeping its number. If your wish differs from the options, say what you want in a sentence.
- Do not volunteer wishes that nobody asked about, and do not hint that there are more.
- When the owner file does not settle a question, or it is under 不在意, answer 「你決定就好」.
- Treat each folder on its own: the same wish gets the same answer wherever it is asked, and nothing asked in one folder leaks into another.

Then write the file `coverage.json` named in your prompt: for each folder, `{"questions": <number of separate questions>, "asked": [IDs of wishes that a question touched and your answer settled], "idle": <number of questions answered 你決定就好 or already clear from the product's documents>}`.
Do not call any mcp__hearthbot__ tool. The notes about a user, their memory and other projects in your context have nothing to do with this: ignore them. Reply with one line.
