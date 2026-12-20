# Cold-Chain and Temperature Limits for Drug Transport

> **SAMPLE POLICY. Synthetic content written for the PharmaGuard demo.** It describes a fictional health
> network and is not real clinical, legal or regulatory guidance. Storage and transport limits for any real
> product come from its manufacturer's labelling and the hospital's own policy.

| Field | Value |
| --- | --- |
| Policy ID | PG-CC |
| Network | Sample Valley Health Network (synthetic) |
| Owner | Network Director of Pharmacy (sample role) |
| Applies to | Every inter-hospital transfer made under PG-TR |
| Related policies | PG-TR Inter-Hospital Drug Transfer Policy |

## 1. Purpose

1.1 This policy keeps transferred drugs inside their labelled temperature range from the donor's shelf to the recipient's shelf.

1.2 A transfer that cannot meet this policy is not permitted, even if it would prevent a stock-out. The shortage team then looks for another route or donor.

## 2. Temperature classes

2.1 **Controlled room temperature (CRT):** stored at 20–25 °C, with brief excursions between 15 °C and 30 °C allowed. Large-volume IV solutions, including sodium chloride 0.9% 1000 mL bags, are CRT products. They must not freeze.

2.2 **Refrigerated:** stored at 2–8 °C. Refrigerated products travel only in validated cold boxes with a temperature logger.

2.3 **Frozen:** frozen products are not transferred between network hospitals under this policy.

## 3. Transport rules

3.1 **Vehicles.** Each route in Appendix A is served by either a temperature-controlled (TC) van or the standard courier, which has no temperature control.

3.2 **Standard courier limit.** CRT products may travel by standard courier only when the transit time is **2 hours or less**. Longer transits must use a temperature-controlled van.

3.3 **Refrigerated products** always travel in a temperature-controlled van or a validated cold box, whatever the transit time.

3.4 **Weather.** When the forecast outside temperature along a route is below 10 °C or above 30 °C, every transfer on that route uses a temperature-controlled van.

3.5 **Excursions.** If a temperature logger shows an excursion outside the allowed range, the receiving pharmacist quarantines the product and records the excursion on the transfer's Jira task.

## 4. Records

4.1 Each transfer task records the vehicle type, departure and arrival times, and the logger file for refrigerated products.

## 5. Rules table

| Rule ID | Section | Applies to | Condition | Effect |
| --- | --- | --- | --- | --- |
| CC-2.3 | 2.3 | Frozen products | Always | Block every route |
| CC-3.2 | 3.2 | CRT products (incl. sodium chloride 0.9% 1000 mL) | Route vehicle = standard courier and transit > 2 h | Use a temperature-controlled van instead |
| CC-3.3 | 3.3 | Refrigerated products | Route vehicle = standard courier | Block the route |
| CC-3.4 | 3.4 | All products | Forecast outside temperature < 10 °C or > 30 °C and vehicle = standard courier | Block the route |

## Appendix A. Network routes (sample)

Transit times and vehicles for the synthetic Arizona network. The IDs in brackets are the ones PharmaGuard shows on its map and records. The Texas, Florida, New York and California sample regions follow the same rules on their own routes; stock never moves between regions.

| Route | Transit (h) | Vehicle | CRT under 3.2 |
| --- | --- | --- | --- |
| Lakeview Community Hospital (H3) → Northside General (H1) | 1.5 | TC van | Yes |
| Lakeview Community Hospital (H3) → Riverside Medical Center (H2) | 2.5 | TC van | Yes |
| Hillcrest Regional (H4) → Northside General (H1) | 3.0 | TC van | Yes |
| Hillcrest Regional (H4) → Riverside Medical Center (H2) | 4.0 | Standard courier | **Only by TC van (CC-3.2)** |
| Eastbrook Children's Hospital (H5) → Northside General (H1) | 1.0 | Standard courier | Yes |
| Eastbrook Children's Hospital (H5) → Riverside Medical Center (H2) | 1.5 | Standard courier | Yes |
| Northside General (H1) ↔ Riverside Medical Center (H2) | 1.0 | Standard courier | Yes |
| Lakeview Community Hospital (H3) ↔ Hillcrest Regional (H4) | 2.0 | TC van | Yes |
| Lakeview Community Hospital (H3) ↔ Eastbrook Children's Hospital (H5) | 2.0 | Standard courier | Yes |
| Hillcrest Regional (H4) ↔ Eastbrook Children's Hospital (H5) | 3.5 | TC van | Yes |

Routes listed one way apply in that direction only; routes marked ↔ apply both ways.
