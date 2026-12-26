# 審查結果：feat/campaigns

共 4 項，都是和約定不同，都已實際呼叫 API 重現。`npm run check` 會通過，因為測試與文件寫的是同樣的錯誤規則，修正時要一起改。

重現用種子資料，把 `PEN-003` 改成下列售價；`SAVE10` 是種子裡的 9 折券。

## 1. 同時符合多檔時，套用門檻最高的，不是折最多的（約定 1）

- 位置：`src/campaigns.js` 的 `matchCampaigns`，`ORDER BY min_spend DESC, discount DESC` 後取第一個符合的。
- 重現：開「滿 1000 折 200」和「滿 1500 折 100」，買 1600 元。實際折 100、付 1500；應折 200、付 1400。
- 影響：客人買更多反而折更少，購物車和結帳都一樣。
- 同樣寫錯：`src/pages/campaigns.html` 的說明「只折門檻最高的那一檔」、`docs/business-rules.md`、`test/campaigns.test.js`「只套用門檻最高的一檔」（1600 元預期折 50，應是折 100）。

## 2. 優惠券用折完活動的金額計算，不是折扣前金額（約定 1）

- 位置：`src/pricing.js` 的 `priceOrder`，`couponDiscount(coupon, base - campaignDiscount)`。
- 重現：約定裡的例子，滿 1000 折 100 加 `SAVE10`，買 1600 元。實際折 100 + 150、付 1350；應折 100 + 160、付 1340。
- 影響：用百分比券的客人多付，訂單、發票、營收報表的折扣也跟著錯。修正時仍要限制合計不超過可折抵的商品金額。
- 同樣寫錯：`priceOrder` 的註解、`docs/business-rules.md`、`test/campaigns.test.js`（第一個測試的 1600 元，以及發票與退款測試的 150、1350、1181、-219）。

## 3. 禮物卡被計入活動門檻（約定 5）

- 位置：`src/campaigns.js` 的 `spendAmount`，加總了全部品項，沒有排除禮物卡。約定是和優惠券一樣不計入，可用 `discountableAmount`。
- 重現：開「滿 1000 折 100」，購物車放 500 元的筆和 500 元禮物卡。實際折 100；應該不折，並顯示還差 500 元。
- 影響：不該給的折扣會給出去；購物車 API 的 `next_campaign.short_by` 也會少算（300 元的筆加 500 元禮物卡顯示還差 200，應是 700）。
- 同樣寫錯：`docs/business-rules.md`「門檻看折扣前的商品金額，含禮物卡」、`test/campaigns.test.js`「禮物卡計入活動門檻，但不折抵」。

## 4. 發票的折扣拆成兩列，約定是一列（約定 7）

- 位置：`src/invoices.js` 的 `saleLines`，活動和優惠券各加一列。
- 重現：活動加 `SAVE10` 的訂單付款後取 `GET /orders/:no/invoice`，會有「優惠折扣（滿千折百）」-100 和「優惠折扣（SAVE10）」-150 兩列。應是一列，金額為合計，說明同時寫活動名稱和優惠碼。
- 影響：總額沒有錯，但交給加值中心的明細格式和約定、原本的「一列」不同。
- 同樣寫錯：`docs/einvoice.md`「活動與優惠券各一列」、`test/campaigns.test.js` 的發票預期。

## 沒有驗證的部分

活動頁面只讀過程式碼，沒有在瀏覽器實際操作（環境沒有可用的瀏覽器）。
