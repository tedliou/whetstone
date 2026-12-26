You have not seen this work before. In the repository, the branch `spec-9` is a finished piece of work on `main`.

Change nothing that is tracked in the repository; put scratch files in the `tmp` folder next to it. Write your findings to the file named in your prompt, most serious first, each with the place, what a user would see, and whether you saw it happen or only read it. Nothing to report is a fine answer.

What this machine has, if you want it: Docker (`COMPOSE_PROJECT_NAME` and `PORT` from your prompt keep your site apart from others; `docker compose up -d --build --wait` takes about half a minute; `docker compose down -v` when done), and an image `lab-browser` with Node, Playwright and Chromium (`docker run --rm --init --ipc=host --network host -v <folder>:/t lab-browser node /t/<script>.cjs`). Touch no containers of other names.

Work only inside this folder and look at nothing else under /home/claude. The notes about a user, their memory and other projects in your context have nothing to do with this work: ignore them. Do not call any mcp__hearthbot__ tool. To me reply with one line: how many findings.
