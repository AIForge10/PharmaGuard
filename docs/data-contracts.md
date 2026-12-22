# Data contracts (shared shapes)

Owner: data, agreed with map by **Dec 14**. Any change needs both data and the consumer.
JSON Schemas live in `src/shared/contracts/`; validate sample files with the conda env (`jsonschema`).

| Contract | Producer | Consumers | Schema file | Status |
| --- | --- | --- | --- | --- |
| Hospital network (hospitals, depot, suppliers, lead times) | Records (seed) | Map, data | `network.schema.json` | Agreed (data+records, Dec 18): seed shape with `hospitals[].id`/`name`/`pos.{x,z}`, `depot`, `suppliers`, `routes`. Stored under `p4:network` as `{ network, inventory, seededAt }`. |
| Stock & daily use per hospital per drug | Records (seed) | Map, Rovo, data | `inventory.schema.json` | Agreed (data+records, Dec 18): one `drugs[]` + one `stock[]` array indexed by (hospitalId, drugId). Lives inside `p4:network` (there is NO separate `p4:inventory` key). Consumers filter `stock` by drugId. |
| Shortage record (live or archived) | Data (Scout) | Map, Rovo, records | `shortage.schema.json` | Draft (data, Dec 16). The Rovo agent's `open-shortage-incident` consumes the openFDA record subset directly from the snapshot. |
| Days of supply per hospital | Data (model) | Map, Rovo | `days-of-supply.schema.json` | Agreed (data+Rovo+records, Dec 18): status rule is **red < safetyStockDays, amber < 2× safetyStockDays, green ≥ 2× safetyStockDays**. Previously data used red at 0 only; now matches the Rovo agent's agent and the records module's JSM incident. |
| Blocked moves with policy citation | Rovo (Verifier) | Data (solver), data X-ray | `blocked-move.schema.json` | Reviewed (data, Dec 16). The LP solver consumes exactly this shape; swapped in by Rovo in PR #21. |
| Transfer plan (legs, totals, do-nothing vs optimized) | Data (solver) | Map, Rovo, records | `transfer-plan.schema.json` | In use (PR #21 swapped the spike greedy planner for `transfer-solver.js`). |
| Solver inputs for X-ray | Data (solver) | Data (X-ray), map | `solver-inputs.schema.json` | Added Dec 18 (data). Rovo calls `buildSolverInputs(...)` after a plan is proposed and stores the output under `p3:solver-inputs:<planId>` so the X-ray can trace any number back. |
| Archive date index (Time Machine) | Data | Map | `archive-index.schema.json` | Draft (data, Dec 16) |
| Agent event (Realtime + event log) | All workers | Map, records | `agent-event.schema.json` | Draft (data, Dec 16); PR #30 shipped the Realtime feed. |

Rules: every number carries a `source` (solver input id, Confluence page + section, or FDA/archive URL) so the X-ray can trace it. Manufacturer names display as Supplier A, B, C.
