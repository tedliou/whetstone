# refactor(money): keep every amount in integer cents

## Problem
Amounts are dollars in floating point. Three pens at $0.10 give 0.30000000000000004, and the sum in the accounting export can differ by a cent from the sum of its own lines.

## Requirements
| ID | Requirement | Acceptance |
|---|---|---|
| R1 | Every amount inside the app is an integer number of cents: catalog prices, and an order's `subtotal`, `discount`, `tax`, and `total`. Field names stay the same. | `createOrder('A1', [{ sku: 'pen', quantity: 3 }]).subtotal` is 30. |
| R2 | The discount and the tax are each rounded to the nearest cent, half a cent up, when they are computed. The total is subtotal minus discount plus tax. | 2 mugs with 10% off: subtotal 2500, discount 250, tax 113, total 2363. |
| R3 | Invoice text and the accounting CSV still show dollars with two decimals, in the same format as now. | `Total: $23.63`; `A1,26.25`. |
| R4 | The sum in the accounting CSV is exactly the sum of the lines above it. | True for any orders. |
| R5 | Saved files are written as version 2, in cents. Version 1 files, in dollars, still load, and their orders come out in cents. | A version 1 order with total 26.25 loads with total 2625. |

## Tickets
| ID | Ticket | Covers |
|---|---|---|
| T1 | Cents in catalog, cart, tax, order, invoice, and CSV | R1, R2, R3, R4 |
| T2 | Version 2 of the saved file | R5 |
