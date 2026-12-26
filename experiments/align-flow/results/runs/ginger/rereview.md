# Re-review: `git diff before-review..HEAD` (one commit, `src/admin/campaigns.js`)

Result: the fix does its job and breaks nothing that worked before. No further code change.

## Does the fix do its job

Run in jsdom against a live server on a free port, with one `GET /campaigns` made to fail right after the write.

- Create, edit, 停用 and 重新啟用 each say the save worked, add 「清單還沒更新，請重新整理頁面，不用再做一次」, and are not red. The member's cart total matches what the message says (980 or 1000).
- The same holds when the list request answers 500 instead of losing the connection.
- Reloading the page then shows the real state. Pressing 停用 again on the stale row does no harm: it sends the same value, and the list catches up.

## What worked before

- A failed write still shows the red reason, keeps the typed values and leaves the list alone.
- A failed first load still shows the red reason with the list hidden.
- A success after an error clears the red. Buttons are enabled again in every case.
- The whole normal flow, wrong/member/support tokens and each invalid input behave as the spec says.
- `npm run check` passes.

## Noted, not changed

- After a failed reload, 修改 on the stale row fills the form with the old values, so saving would put them back. The page already says to reload, and it was the same before the fix.
- An answer lost after the server has saved still reads as a failure, as `fixes.md` says. The page cannot tell. It is mentioned in the last commit.
- Not checked in a real browser.

`SPEC.md` is removed in the last commit, whose message is the summary for the reviewer. There is no remote and no `Merge: auto`, so the branch `feat/spend-campaigns` waits for a person.
