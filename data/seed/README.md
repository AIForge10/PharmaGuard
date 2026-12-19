# Seed data spec (P4)

Synthetic data for the fictional **Sample Valley Health Network**. Same hospital IDs, names, routes, transit times
and vehicles as P2's policies (`data/policies/02-cold-chain-limits.md`, Appendix A) and `src/p2-rovo/spike/demo-network.js`.
`tests/p4-records/records.test.mjs` fails if they drift apart.

| File | What |
| --- | --- |
| `network.json` | 5 hospitals (with map positions `pos.x/z` for P1), central depot, Suppliers A–C, 10 routes |
| `inventory.json` | Formulary (sodium chloride 0.9% 1000 mL, case size 12 per PG-TR §2.4) and stock + daily use per hospital |

After editing either file: `npm run build:seed` (bundles them into `src/p4-records/seed/seed-data.generated.js`).

## Demo numbers (safety stock = 3 days, PG-TR §2.1)

| ID | Hospital | Stock | Daily use | Days of supply | Status |
| --- | --- | --- | --- | --- | --- |
| H1 | Northside General | 120 | 80 | 1.5 | red · runs out in ~36 h |
| H2 | Riverside Medical Center | 90 | 60 | 1.5 | red · runs out in ~36 h |
| H5 | Eastbrook Children's Hospital | 260 | 40 | 6.5 | green |
| H3 | Lakeview Community Hospital | 900 | 70 | 12.9 | green · donor |
| H4 | Hillcrest Regional | 1400 | 100 | 14.0 | green · donor |

With no action, **two hospitals run out within 48 h**. H4 Hillcrest → H2 Riverside (4 h, standard courier) must go
by temperature-controlled van under PG-CC §3.2; the plan sends Lakeview → Riverside instead (shorter trip).

## What the seed button creates on a site

| Where | What |
| --- | --- |
| Forge storage `p4:network` | `network.json` + `inventory.json` |
| Confluence space `PGPOL` | Parent page "PharmaGuard Sample Policies" with the four `data/policies/` pages |
| Jira Service Management project `PGS` | IT service management template; plain Jira project if the site has no JSM |
| Forge storage `p4:seed` | Seed progress and the ids of everything above |

Re-running the seed creates nothing new: it finds the space, pages and project by key or title first.
