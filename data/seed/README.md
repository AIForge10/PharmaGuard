# Seed data spec (records)

Synthetic data for the fictional **Sample Valley Health Network**. Same hospital IDs, names, routes, transit times
and vehicles as the Rovo agent's policies (`data/policies/02-cold-chain-limits.md`, Appendix A) and `src/p2-rovo/spike/demo-network.js`.
`tests/p4-records/records.test.mjs` fails if they drift apart.

| File | What |
| --- | --- |
| `network.json` | 5 hospitals (with map positions `pos.x/z` for map), central depot, Suppliers A–C, 10 routes |
| `inventory.json` | Formulary (sodium chloride 0.9% 1000 mL, case size 12 per PG-TR §2.4) and stock + daily use per hospital |
| `regions.json` | Four more transfer regions (Texas, Florida, New York, California): 5 hospitals each with city and lon/lat, routes inside the region, and stock + daily use of the same drug |

After editing any of them: `npm run build:seed` (bundles them into `src/p4-records/seed/seed-data.generated.js`).

## Transfer regions

Arizona (the network above, `H1`–`H5`) is the default region and the only one written to a site's storage by the
seed button. The other regions are bundled sample data, read by `src/p2-rovo/network/regions.js`; Rovo and the map
pick one with `region` (`TX`, `FL`, `NY`, `CA`). Stock moves only between hospitals in the same region: there are no
routes between regions, and `check-policy` refuses a move across them.

Each region repeats the Arizona story: two hospitals below safety stock, donors a few hours' drive away, and one
courier route over PG-CC §3.2's 2-hour limit that must go by temperature-controlled van (`TX4→TX1`, `FL4→FL2`,
`NY4→NY2`, `CA4→CA2`). The policy rules apply to every region's routes; PG-CC Appendix A lists only Arizona's.
Transit times are realistic drives between the real cities the hospitals sit in. The hospitals are fictional.

| Region | Network | Plan | Hospitals |
| --- | --- | --- | --- |
| TX | Sample Prairie Health Network | TP-ca857c36 | Dallas, Waco, Fort Worth, Austin, Denton |
| FL | Sample Gulf Coast Health Network | TP-d0fa1be0 | Orlando, Tampa, Lakeland, Gainesville, Daytona Beach |
| NY | Sample Empire Valley Health Network | TP-2c0752bd | Utica, Albany, Syracuse, Binghamton, Saratoga Springs |
| CA | Sample Golden Valley Health Network | TP-c888a615 | Sacramento, Stockton, Oakland, Fresno, Modesto |

`tests/p2-rovo/regions.test.mjs` checks each region's plan, the cross-region refusal and that approving one region
never supersedes another's tasks.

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
