# Review: `git diff main...HEAD` against `SPEC.md`

4 findings. All were reproduced on the running API with the spec's own values (campaign 滿 1000 折 100, 2026-03-02 to 03-08, now 2026-03-02 10:00). `npm run check` passes, because `test/campaigns.test.js` and the docs assert the same wrong rules; they have to change together with the code.

"1000 元的購物車" = DSK-001 × 1, PAP-001 × 1, PEN-001 × 8.

## 1. Percent coupons are calculated on the amount left after the campaign, so customers are overcharged (R3, R9, R12)

- Place: `src/pricing.js:36`, `couponDiscount(coupon, base - campaignDiscount)`.
- Spec: every threshold and discount is calculated on the goods amount before discount; the coupon part is only reduced when the sum exceeds the discountable amount (R4). So: coupon discount on `base`, then capped at `base - campaignDiscount`.
- See it:
  - PAP-001 × 10 with SAVE10: coupon 150, total 1350. Spec: 160, total 1340.
  - 1000 元的購物車 with SAVE10: coupon 90, `discount` 190, total 890. Spec: 100, 200, 880.
  - After paying that order, the revenue report row is 1000, 190, 80, 890 and the sales report total is 890. Spec: 1000, 200, 80, 880 and 880.
- Same wrong rule in: `docs/business-rules.md` line 25 (「優惠券再以折掉活動後的金額計算」 and the 9 折 example), the comment above `priceOrder`, and the tests 「券以折掉活動後的金額計算」, 「併用後未滿免運」, the invoice test and the report test.

## 2. Gift cards count towards the campaign threshold (R6, R9)

- Place: `src/campaigns.js:67-70`, `spendAmount` sums all lines, gift cards included. It should be `discountableAmount(lines)`.
- Spec: gift cards neither count towards the threshold nor get discounted.
- See it:
  - GFT-1000 × 1 + PEN-001 × 1: campaign applied, discount 45, total 1000 (the pen is free). Spec: no discount, total 1045.
  - GFT-500 × 1 + DSK-001 × 1 + PAP-001 × 1 (640 discountable): discount 100. Spec: 0.
- `next_campaign` and `short_by` use the same amount, so they are wrong as well whenever the cart holds a gift card: GFT-500 + 955 of goods applies the campaign instead of showing `short_by: 45`.
- Same wrong rule in: `docs/business-rules.md` lines 20-21 and the tests 「禮物卡計入門檻」, 「最多折到其他商品為 0 元」.

## 3. With several matching campaigns, the highest threshold wins instead of the largest discount (R2)

- Place: `src/campaigns.js:76-79`, `ORDER BY min_spend DESC, discount DESC, id`, then the first match.
- Spec: apply the one with the largest discount; on equal discounts, the one created first (`ORDER BY discount DESC, id`).
- See it:
  - Add a second running campaign 滿 1500 折 60. PAP-001 × 10 (1600): discount 60, total 1540. Spec: 100, total 1500. Opening an extra campaign makes customers pay more.
  - Tie: add 滿 1500 折 100 instead. Same cart shows, and an order would store, the later campaign's name; spec says the first created.
- The spec's own example (滿 2000 折 250) passes, since there the higher threshold also has the larger discount.
- Same wrong rule in: `docs/business-rules.md` line 23, the comment above `matchCampaigns` and the test 「門檻較高的一檔折得少也套用它」.

## 4. The invoice has two discount lines when a campaign and a coupon are combined (R11)

- Place: `src/invoices.js:42-50`.
- Spec: still exactly one discount line, naming both: 「優惠折扣（春季滿額折、SAVE10）」 −200, lines adding up to 880.
- See it: pay for 1000 元的購物車 with SAVE10, then `GET /orders/:no/invoice`: 「優惠折扣（春季滿額折）」 −100 and 「優惠折扣（SAVE10）」 −90 as separate lines (the −90 is finding 1). The invoice goes to the 加值中心, whose documented format on `main` is 「優惠折扣（負數，一列）」.
- `docs/einvoice.md` line 24 was changed to describe two lines and dropped 「一列」; the test 「發票的優惠折扣依活動與優惠券分列」 asserts it.

## Checked, no finding

R1, R4, R5, R7, R8, R10, R13, R14, order fields for pre-campaign orders, migration, API roles and validation. The page script was run against the real API with a stand-in DOM, not in a real browser (none available), so layout and native date inputs are unchecked.
