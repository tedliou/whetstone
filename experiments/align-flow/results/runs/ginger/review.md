# Review: `git diff main...HEAD` against SPEC.md

## 1. (low) The page reports a failure when the save actually succeeded

- Place: `src/admin/campaigns.js`, the `#editor` submit handler (`edit(); await loadList(); return …`) and the 停用／重新啟用 button in `campaignRow`.
- What happens: the write and the list reload share one `run()`. If `POST`/`PATCH /campaigns` succeeds and the following `GET /campaigns` fails, the only message is 「連不上伺服器，請稍後再試」 in red. The form is already cleared and the list still shows the old state, so everything on screen says nothing was saved, while the campaign is live and discounting. The user is likely to create it again. As campaigns cannot be deleted, the duplicate stays in the list. For 停用, the row still says 「進行中」 although it is disabled.
- How to see it: on `/admin/campaigns`, fill in a valid campaign, make only the next `GET /campaigns` fail (DevTools request blocking for GET, or drop the network right after the POST returns), press 儲存. The page shows the error with an empty form and an unchanged list; reload and the campaign is there, 「進行中」.
- Impact is limited: it needs a connection failure between two back-to-back requests, and a duplicate does not discount twice.

## Checked, nothing else found

- `npm run check` passes. Pricing, caps, gift cards, date boundaries, coupon failure, order snapshot, refunds, points, invoice and both reports match R1–R12.
- A database created by `main` with a WELCOME100 order migrates and shows `campaign_name: null`, `campaign_discount: 0`, `coupon_discount: 100`.
- R13/R14 flows were run in jsdom against a live server (create, edit, disable, re-enable, each invalid input, wrong/member/support tokens). No real browser was available, so layout and native date/number inputs were not checked.
