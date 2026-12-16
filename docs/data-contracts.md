# Data contracts (shared shapes)

Owner: P3, agreed with P1 by **Dec 14**. Any change needs both P3 and the consumer.
JSON Schemas live in `src/shared/contracts/`; validate sample files with the conda env (`jsonschema`).

| Contract | Producer | Consumers | Schema file | Status |
| --- | --- | --- | --- | --- |
| Hospital network (hospitals, depot, suppliers, lead times) | P4 (seed) | P1, P3 | `network.schema.json` | TODO |
| Stock & daily use per hospital per drug | P4 (seed) / P3 | P1, P3 | `inventory.schema.json` | TODO |
| Shortage record (live or archived) | P3 (Scout) | P1, P2, P4 | `shortage.schema.json` | TODO |
| Days of supply per hospital | P3 (model) | P1, P2 | `days-of-supply.schema.json` | TODO |
| Blocked moves with policy citation | P2 (Verifier) | P3 (solver), P3 X-ray | `blocked-move.schema.json` | Draft (P2, Dec 16): needs P3 review |
| Transfer plan (legs, totals, do-nothing vs optimized) | P3 (solver) | P1, P2, P4 | `transfer-plan.schema.json` | TODO |
| Archive date index (Time Machine) | P3 | P1 | `archive-index.schema.json` | TODO |
| Agent event (Realtime + event log) | All workers | P1, P4 | `agent-event.schema.json` | TODO |

Rules: every number carries a `source` (solver input id, Confluence page + section, or FDA/archive URL) so the X-ray can trace it. Manufacturer names display as Supplier A, B, C.
