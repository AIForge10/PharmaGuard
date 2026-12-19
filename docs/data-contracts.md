# Data contracts (shared shapes)

Owner: P3, agreed with P1 by **Dec 14**. Any change needs both P3 and the consumer.
JSON Schemas live in `src/shared/contracts/`; validate sample files with the conda env (`jsonschema`).

| Contract | Producer | Consumers | Schema file | Status |
| --- | --- | --- | --- | --- |
| Hospital network (hospitals, depot, suppliers, lead times) | P4 (seed) | P1, P3 | `network.schema.json` | Agreed (P3+P4, Dec 18): seed shape with `hospitals[].id`/`name`/`pos.{x,z}`, `depot`, `suppliers`, `routes`. Stored under `p4:network` as `{ network, inventory, seededAt }`. |
| Stock & daily use per hospital per drug | P4 (seed) | P1, P2, P3 | `inventory.schema.json` | Agreed (P3+P4, Dec 18): one `drugs[]` + one `stock[]` array indexed by (hospitalId, drugId). Lives inside `p4:network` (there is NO separate `p4:inventory` key). Consumers filter `stock` by drugId. |
| Shortage record (live or archived) | P3 (Scout) | P1, P2, P4 | `shortage.schema.json` | Draft (P3, Dec 16). P2's `open-shortage-incident` consumes the openFDA record subset directly from the snapshot. |
| Days of supply per hospital | P3 (model) | P1, P2 | `days-of-supply.schema.json` | Agreed (P3+P2+P4, Dec 18): status rule is **red < safetyStockDays, amber < 2× safetyStockDays, green ≥ 2× safetyStockDays**. Previously P3 used red at 0 only; now matches P2's agent and P4's JSM incident. |
| Blocked moves with policy citation | P2 (Verifier) | P3 (solver), P3 X-ray | `blocked-move.schema.json` | Reviewed (P3, Dec 16). The LP solver consumes exactly this shape; swapped in by P2 in PR #21. |
| Transfer plan (legs, totals, do-nothing vs optimized) | P3 (solver) | P1, P2, P4 | `transfer-plan.schema.json` | In use (PR #21 swapped the spike greedy planner for `transfer-solver.js`). |
| Solver inputs for X-ray | P3 (solver) | P3 (X-ray), map | `solver-inputs.schema.json` | Added Dec 18 (P3). P2 calls `buildSolverInputs(...)` after a plan is proposed and stores the output under `p3:solver-inputs:<planId>` so the X-ray can trace any number back. |
| Archive date index (Time Machine) | P3 | P1 | `archive-index.schema.json` | Draft (P3, Dec 16) |
| Agent event (Realtime + event log) | All workers | P1, P4 | `agent-event.schema.json` | Draft (P3, Dec 16); PR #30 shipped the Realtime feed. |

Rules: every number carries a `source` (solver input id, Confluence page + section, or FDA/archive URL) so the X-ray can trace it. Manufacturer names display as Supplier A, B, C.
