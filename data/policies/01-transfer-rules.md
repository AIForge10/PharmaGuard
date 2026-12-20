# Inter-Hospital Drug Transfer Policy

> **SAMPLE POLICY. Synthetic content written for the PharmaGuard demo.** It describes a fictional health
> network and is not real clinical, legal or regulatory guidance. A real hospital replaces this page with its own policy.

| Field | Value |
| --- | --- |
| Policy ID | PG-TR |
| Network | Sample Valley Health Network (synthetic, Arizona): Northside General (H1), Riverside Medical Center (H2), Lakeview Community Hospital (H3), Hillcrest Regional (H4), Eastbrook Children's Hospital (H5). The sample regions in Texas, Florida, New York and California follow this policy too |
| Owner | Network Director of Pharmacy (sample role) |
| Applies to | Transfers of non-patient-specific drug stock between network hospitals during a declared shortage |
| Related policies | PG-CC Cold-Chain and Temperature Limits · PG-CS Controlled Substances · PG-SUB Substitution Guidelines |

## 1. Purpose and scope

1.1 This policy sets when stock may move between network hospitals during a drug shortage, how much may move, and who approves it.

1.2 It covers operational stock only. It does not cover patient-specific medications, investigational drugs, compounded preparations or blood products.

1.3 PharmaGuard proposes transfer plans under this policy. A pharmacist approves every transfer before any stock moves; no transfer is executed automatically.

## 2. Safety stock and donor limits

2.1 **Safety stock.** Each hospital holds a safety stock of **3 days of supply** for every drug on the shortage formulary, where days of supply = units on hand ÷ average daily use over the last 14 days.

2.2 **Donor floor.** A hospital may donate only the stock it holds above its own safety stock. A transfer that would take the donor below 3 days of supply is not permitted.

2.3 **Recipient priority.** When stock is short, transfers go first to the hospital with the fewest days of supply. Ties go to the hospital with the higher daily use.

2.4 **Minimum quantity.** Transfers move whole cases only. For the sample formulary, one case of sodium chloride 0.9% 1000 mL bags is 12 bags.

## 3. Lead time

3.1 Every transfer uses the transit time recorded for its route in the network data (see PG-CC Appendix A).

3.2 A transfer is not permitted when its transit time plus **2 hours** of handling is longer than the recipient's remaining time to stock-out, because it would arrive too late to help.

3.3 Transfers are planned to be picked up within **4 hours** of approval.

## 4. Product condition

4.1 Only unopened product in original packaging may be transferred.

4.2 Product that expires within **30 days** of the transfer date may not be transferred.

4.3 The donating pharmacy records the lot number and expiry date of every transferred case.

## 5. Approval and records

5.1 Every transfer needs approval from a pharmacist at the donating hospital and a pharmacist at the receiving hospital. Approval in PharmaGuard (the map's Approve button or Rovo's confirmation card) counts as the donating pharmacist's approval; the receiving pharmacist confirms on the linked Jira task.

5.2 Each approved transfer leg is recorded as a Jira task linked to the shortage incident in Jira Service Management, with the route, quantity, lot numbers and approvers.

5.3 After the shortage closes, the incident brief in Confluence summarises all transfers made under this policy.

## 6. Rules table

The PharmaGuard Policy Verifier applies these rules. Each rule cites the section above.

| Rule ID | Section | Applies to | Condition | Effect |
| --- | --- | --- | --- | --- |
| TR-2.1 | 2.1 | All formulary drugs | Safety stock = 3 days of supply | Parameter: `safetyStockDays = 3` |
| TR-2.2 | 2.2 | Donor hospital | Donor would fall below 3 days of supply | Block the transfer quantity above the donor's surplus |
| TR-2.4 | 2.4 | Sodium chloride 0.9% 1000 mL | Quantity not a multiple of 12 | Round down to whole cases |
| TR-3.2 | 3.2 | Any route | Transit hours + 2 > recipient's hours to stock-out | Block the route |
| TR-4.2 | 4.2 | Any lot | Expires within 30 days | Exclude the lot |
| TR-5.1 | 5.1 | Every transfer | Always | Require pharmacist approval before any record is written |
