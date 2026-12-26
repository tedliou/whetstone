# Fixes for review.md

## 1. The page reports a failure when the save actually succeeded: real, fixed

- **Reproduced** in jsdom against a live server, with one `GET /campaigns` made to fail right after the write. Create, edit, 停用 and 重新啟用 all showed 「連不上伺服器，請稍後再試」 in red, while the member's cart already had the new total (980 after create, 1000 after 停用).
- **Fix**, in `src/admin/campaigns.js`: both places now call a small `reloadAfterSave(message)`. When the reload fails, the page keeps the success message and adds 「清單還沒更新，請重新整理頁面，不用再做一次」, not in red. The list on screen stays old until the page is reloaded, and the message says so.
- **Unchanged**: when the write itself fails, the red error still shows and the form keeps what was typed. A failed first load of the list also still shows the error.
- **Checked**: the failure cases above after the fix, the whole normal page flow in jsdom again, and `npm run check`. Not checked in a real browser.
- **No test added**: the page script needs a DOM, the project allows no packages, and no existing test runs page code. The reproduction is `tmp/dom/fix.sh`.

## Left alone (not in the review)

If the connection drops after the server has saved but before the answer to `POST` or `PATCH` arrives, the page still shows 「連不上伺服器，請稍後再試」. The page cannot know whether it was saved. After a create, pressing 儲存 again would add a duplicate, which does not discount twice.

Commit before the fixes: tag `before-review`.
