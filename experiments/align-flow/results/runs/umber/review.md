# Review: `git diff main...HEAD` against SPEC.md

1 finding.

## 1. A support token logs in to the admin page with no message (R11, low)

- Place: `src/admin/campaigns.js`, the `login` submit handler and `loadCampaigns()`. The only login check is `GET /campaigns`, which `src/routes/campaigns.js` also allows for `support`.
- Requirement: R11 says the page shows an understandable message when the token is wrong or is not an administrator's.
- What happens: with a support token the page opens the full management view (add form, 修改 and 停用 buttons) and shows no message. The person only learns the token is wrong after filling in a campaign and pressing 新增, 儲存修改 or 停用. The API then answers 403, and the page removes the token and goes back to the login form. No data is changed. A member token is rejected at login as expected.
- How to see it: run `seed` and `npm start`, open `/admin/campaigns` and log in with `support-lin`. The list and form appear with an empty message line. Fill in a valid campaign and press 新增: 「這個權杖不是管理員的，請改用管理員權杖」 appears and the management view closes.

## Checked, nothing to report

- `npm run check` passes, and no existing test file was changed.
- Pricing: 200,000 random carts mixing campaign, percent coupon and gift cards. Shares always add up to the discount, no line goes below 0, gift cards get 0, and the coupon absorbs the capped part.
- A database created by `main` with a paid coupon order, opened by this branch: the order view is unchanged except for the two new fields (`null` and 0), and the invoice still reads `優惠折扣（SAVE10）`.
- Read against the spec: checkout, refunds, points, reports, date boundaries, tie-breaking, edit validation and docs.
- The page script was run against the real API with a small DOM stub, because no browser is installed here: wrong and member tokens, add, rejected input, edit, disable, re-enable. Layout and native date and number inputs were not checked in a real browser.
