# Data and solver

Owns: FDA & Inventory Scout, cached snapshot, Backfill export + drill check, archive in Forge storage, supplier check,
days-of-supply model, LP solver, X-ray (data + UI), eligibility & Backfill credit, Devpost write-up. Branch prefix: `p3/`.

| Folder / file | What goes there |
| --- | --- |
| `scout/` | openFDA client, scheduled refresh, formulary match, supplier check |
| `archive/` | Backfill archive access by date |
| `model/` | Days of supply |
| `solver/` | LP transfer solver (deterministic, never LLM arithmetic) |
| `xray/` | Number → source traces |
| `/static/command-map/src/p3-xray/` | X-ray UI panel |
| `/scripts/data/` | Python export jobs (conda env) |
| `/data/fda-snapshot/`, `/data/backfill-archive/` | Data files |
| `/docs/data-contracts.md` | Contracts you own with map |
| `/launch/devpost/` | Devpost write-up |
| `/tests/p3-data-solver/` | Tests |

## Tasks (days)
- [ ] openFDA Scout with key and schedule (1.5)
- [ ] Cached snapshot (0.5)
- [ ] Backfill export and drill data check (1.5)
- [ ] Archive in Forge storage (1)
- [ ] Supplier check in JavaScript (0.5)
- [ ] Days-of-supply model (0.5)
- [ ] LP solver (1.5)
- [ ] X-ray view (1)
- [ ] Eligibility and Backfill credit (0.5) · Devpost write-up (1) · testing own part (0.5)

## Gates
- **Dec 13:** one live openFDA call with our key; solver plan for the seeded network; Helene drill data checked; eligibility steps done
- **Dec 16:** Backfill export in Forge storage; supplier check and days of supply feed the map
- **Dec 18:** X-ray view; offline fallback tested with network off
- **Dec 21:** every number checked through X-ray; Devpost entry and Backfill credit

## Hand-offs
- Out: data format for days of supply, plans and archive dates to map (**Dec 14**)
- In: blocked moves with citations from the Rovo agent's Verifier

## Eligibility (by Dec 13)
- [ ] New Forge app in a new repo; Backfill credited (NOTICE, README, Devpost)
- [ ] Written OK from any Backfill author not on the team
- [ ] Confirm with organizers if Backfill won a Devpost-paid prize
