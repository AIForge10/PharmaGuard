# docs/team/data.md — Data and solver

Owner: Saswata Dutta (SD17 on GitHub, duttasaswata7@gmail.com on Atlassian, account id 5f71fa898d88b30075d75403).
Branch prefix: `p3/`.
Last updated: Dec 19, 2026 (evening).

Purpose: keep every teammate (and their agent) in sync on what data owns, exports, has decided, and depends on, without having to read the whole code tree or three days of Discord.

------------------------------------------------------------
1. What data owns
------------------------------------------------------------

Code (`src/p3-data-solver/`):
- `scout/openfda-client.js`       thin GET client for api.fda.gov/drug/shortages.json
- `scout/fda-refresh.js`          scheduled-trigger handler; live → cached fallback → writes p3:fda:snapshot
- `scout/cached-snapshot.js`      bundled offline snapshot loader (80 real Dec 16 records)
- `scout/dev-webtrigger.js`       DEV ONLY webtrigger (never in main manifest); snapshot/refresh/archive/archive-dates
- `scout/formulary-match.js`      maps an openFDA record to the demo formulary (sodium chloride, dextrose)
- `scout/supplier-check.js`       Backfill "winner" rule ported to pure JS (Apache 2.0, credited)
- `model/days-of-supply.js`       pure days-of-supply + status (red/amber/green per the Dec-18 rule), per-hospital rows
- `solver/transfer-solver.js`     LP (javascript-lp-solver, WHOLE-CASE integer vars). In production: PR #21 swapped it in for the spike greedy planner
- `archive/archive-store.js`      serves bundled Backfill archive by date (Time Machine)
- `archive/archive-registry.js`   static JSON-import registry (webpack inlines the archive into the bundle)
- `xray/xray-data.js`             traceNumber({kind, ...}, ctx) → inputs + source + citation. Accepts live ctx OR a stored solverInputs blob
- `xray/solver-inputs.js`         buildSolverInputs(...) → frozen snapshot Rovo saves under p3:solver-inputs:<planId>

Other:
- `src/shared/contracts/*.schema.json`   8 shared JSON schemas (data owns, map/Rovo/records consume)
- `src/shared/storage-keys.js`           `P3_KEYS` map
- `scripts/data/export_backfill.py`      Python exporter: BackFill/suppliers.csv → data/backfill-archive/*.json
- `scripts/data/fetch_fda_snapshot.py`   Python refresher for data/fda-snapshot/current.json
- `data/backfill-archive/*.json`         committed archive exports (42 NaCl + 7 dextrose captures)
- `data/backfill-archive/NOTICE.txt`     Backfill Apache-2.0 attribution
- `data/fda-snapshot/current.json`       bundled offline fallback (80 real Dec 16 records)
- `NOTICE`                                top-level Backfill crediting block
- `docs/data-contracts.md`               data shape agreement (data drafts; map, Rovo, records agree)
- `launch/devpost/writeup.md`            Devpost submission draft (narrowed by PR #31 since my draft)
- `tests/p3-data-solver/*.test.mjs`      ~31 tests, pure, no network

------------------------------------------------------------
2. Public exports (what other workers call)
------------------------------------------------------------

Via `src/index.js` (what Forge sees):
- `fdaRefresh`              scheduled trigger handler (wired via PR #15; runs hourly)
- `refreshFdaSnapshot(...)` same logic callable directly from tests / webtrigger
- `p3DevWebtrigger(...)`    the dev webtrigger handler

Via direct module imports (what map/Rovo code imports by path):
- `proposeTransfers({hospitals, routes, verification, lambda?})` from `solver/transfer-solver.js` → **in use by the Rovo agent's `find-transfer` since PR #21**
- `perHospital({network, inventory, drugId?, asOf?})`, `daysOfSupply(s,b)`, `statusFor(days, safety)` from `model/days-of-supply.js`
- `getShortageOnDate(drugId, iso)`, `datesFor(drugId)` from `archive/archive-store.js`
- `traceNumber(ref, {plan, dos, verification, solverInputs?})` from `xray/xray-data.js`
- `buildSolverInputs({planId, plan, verification, input, net?})` from `xray/solver-inputs.js` → call site snippet in the module header
- `supplierCheck({drugId, asOf, suppliers})` from `scout/supplier-check.js`
- `matchToFormulary(record)`, `matchRecords(records)`, `FORMULARY` from `scout/formulary-match.js` → the Rovo agent's `open-shortage-incident.js` uses these
- `CACHED_SNAPSHOT`, `CACHED_RESULTS` from `scout/cached-snapshot.js` → Rovo falls back to these when `p3:fda:snapshot` is missing

Storage keys (always via `P3_KEYS`):
- `p3:fda:snapshot`            latest openFDA snapshot `{asOf, sourceKind, matchedDrugIds, rawResults, matches, cachedBundledAt?}`
- `p3:fda:last-refresh`        ISO timestamp of the last successful refresh
- `p3:solver-inputs:<planId>`  frozen solver inputs for X-ray (new in PR #47; Rovo writes, X-ray panel reads)
- `p3:dos:<drugId>`            cached days-of-supply (reserved; not written yet)
- `p3:plan:<drugId>`           cached latest proposed transfer plan (reserved; not written yet)

------------------------------------------------------------
3. Hand-offs (current status)
------------------------------------------------------------

Data → map (Dec 14, delivered Dec 16, aligned Dec 18):
- 8 schemas in `src/shared/contracts/` all Agreed as of Dec 18
- `docs/data-contracts.md` reflects the alignment

Data → Rovo:
- `proposeTransfers` is live (PR #21). `buildSolverInputs(...)` ready for Rovo to wire into find-transfer. 6-line call-site snippet in the module header. Shape: see `src/shared/contracts/solver-inputs.schema.json`.

Rovo → data:
- Verifier output (blocked-move.schema.json): reviewed Dec 16, consumed by the solver (PR #21), used by `buildSolverInputs` to freeze citations.
- `open-shortage-incident.js` (PR #33) reads my snapshot, formulary matcher, and cached snapshot directly. Wiring works.

Records → data:
- `p4:network` shape `{ network, inventory, seededAt }` (hospitals[].id/name/pos; inventory.drugs[]; inventory.stock[] indexed by (hospitalId, drugId)). Agreed Dec 18. `perHospital()` now reads this directly. No separate `p4:inventory` key (burned on that assumption, fixed).

Gate status:
- Dec 13: live openFDA call with my key ✅
- Dec 16: Backfill export in Forge storage ✅ (bundled via JSON imports); supplier check + DoS feeding plan ✅
- Dec 18: Scheduled hourly refresh ✅ (PR #15); offline fallback ✅ (PR #16); colours + shapes aligned ✅ (PR #47); X-ray data ✅; X-ray UI ⏳ (blocked on the map's scaffolding; still no `p1/` branch on main)
- Dec 21: Devpost write-up ✅ draft (PR #18 merged; PR #31 narrowed MCP tool count and Teamwork Graph wording)

------------------------------------------------------------
4. Deployment coordinates
------------------------------------------------------------

- Developer Space: PharmaGuard (satyabrata owns), app id `6269ff1d-b395-46c1-95bf-6dfcd83342f0`.
- My demo site: **one-atlas-ifie.atlassian.net** (`forge site provision`; expires 2027-03-17).
- My env: **p3-dev**. Latest known deployed app version: v4.2.0 (will need redeploy after PR #47 merges).
- Encrypted Forge variable set: `OPENFDA_API_KEY`.
- Local secrets: `.env` (gitignored).

Deploy loop (from a branch with the webtrigger uncommented in manifest.yml):
    forge deploy -e p3-dev
    forge install --upgrade -e p3-dev -s one-atlas-ifie.atlassian.net -p Jira --confirm-scopes
    forge install --upgrade -e p3-dev -s one-atlas-ifie.atlassian.net -p Confluence --confirm-scopes
    forge webtrigger create -e p3-dev -s one-atlas-ifie.atlassian.net -p Jira -f p3-dev-webtrigger

Verified live end-to-end:
- `?action=refresh`       → live openFDA records, written to p3:fda:snapshot (matchedDrugIds now non-empty thanks to PR #17)
- `?action=snapshot`      → reads back from Forge storage
- `?action=archive-dates` → 42 captures, Helene preset included
- `?action=archive`       → 76 real supplier records on 2024-09-21 (Helene pre-landfall)

------------------------------------------------------------
5. Decisions (what I locked in and why)
------------------------------------------------------------

**Drill scenario = Helene (Oct 2024).** Maria 2017 was offered as fallback but Backfill has 0 IV-fluid supplier rows in Sept–Nov 2017. Helene window: 278 supplier rows across 4 drugs, 30 "disrupted". Last pre-landfall capture is 2024-09-21 (preset key `helene-2024`).

**Colour rule (Dec 18, agreed with Rovo + records):** red < safetyStockDays, amber < 2× safetyStockDays, green ≥ 2× safetyStockDays. Same rule in the agent, the JSM incident, and the map. Previously data used red at 0 only; Riverside at 1.5 days was red in Rovo and amber on the map. Settled.

**Shape (Dec 18, agreed with records):** `p4:network` stores `{ network, inventory, seededAt }`. Hospitals use `id`/`name`/`pos.{x,z}`. Inventory lives inside that object with one `stock[]` indexed by (hospitalId, drugId). `perHospital()` reads this directly. My earlier draft used `hospitalId`/`rows[]`; I kept that path working so nothing breaks.

**X-ray via stored solver-inputs (Dec 18):** `buildSolverInputs(...)` + `p3:solver-inputs:<planId>` + updated `traceNumber`. The Rovo agent's `find-transfer` will write it; panel reads it later. Shape in `src/shared/contracts/solver-inputs.schema.json`.

**LP solver variables are whole CASES, not units.** Integer variables scaled by caseSize in the shortfall and donor-cap constraints. Deterministic; same inputs → same plan. Live demo plan from Rovo: Lakeview→Northside 84, Eastbrook→Northside 36, Eastbrook→Riverside 96, everyone at safety stock, longest trip 1.5h.

**Deterministic LP over LLM arithmetic.** Non-negotiable per the plan. `javascript-lp-solver`, pure JS, zero dependencies, 7 KB.

**Archive and cached snapshot bundled via Node 22 JSON import attributes.** Forge's webpack bundle does not include `data/` at a runtime-resolvable path. First version used `fs.readFile` on an `import.meta.url` path and failed with ENOENT on the deployed site. Fix: `import x from './file.json' with { type: 'json' }`.

**Storage = `@forge/kvs`, NOT `@forge/api`.** `@forge/api` 8.6.1 does not export `storage`. Noted in headers so no one repeats the mistake.

**Scheduled refresh cadence = hourly.** Plenty within the openFDA 120k/day limit; keeps action timeouts well clear.

**Live-fetch failure falls through to cached snapshot silently** (but records the error on the snapshot). A successful live call with zero rows (HTTP 200 with empty `results`, or openFDA's 404 "no matches") stays `openfda-live` with empty matches: no current shortage, never the archive. `sourceKind` is `openfda-live` or `openfda-cached`, surfaced on every response. `allowLive=false` forces the cached path for demo / network-off testing.

**Formulary matcher reads `openfda.substance_name` first**, then `generic_name`, then `presentation`. `excludeIfGenericIncludes` kills combination products (Dianeal, Lactated Ringer's, dextrose+saline, dialysis).

**Formulary is intentionally tiny (2 drugs).** Sodium chloride + dextrose; both have real openFDA current records AND rich Backfill history. Expand only if the demo needs it.

**Never commit the uncommented webtrigger manifest block.** Dev-only by design (same convention as the records module's `p4DevWebtrigger`). Devs uncomment on their own branch per the header in `src/p3-data-solver/scout/dev-webtrigger.js`.

------------------------------------------------------------
6. Operational notes
------------------------------------------------------------

Running locally:
    conda activate pharmaguard
    npm test                                 # ~104 passing (2 pre-existing fails on main from a missing @forge/resolver dep, not mine)
    python scripts/data/export_backfill.py   # regenerate data/backfill-archive/
    python scripts/data/fetch_fda_snapshot.py  # regenerate data/fda-snapshot/current.json

Secrets:
- Atlassian token: in Mac Keychain via `forge login`. Never in the repo.
- openFDA key: local `.env` (`OPENFDA_API_KEY=...`) for Node tests only; in Forge:
  `echo "$KEY" | forge variables set --encrypt -e p3-dev --read-secret-value OPENFDA_API_KEY`

Node version: 22.

------------------------------------------------------------
7. PRs I've shipped (end of Dec 19 ledger)
------------------------------------------------------------

**Merged:**
- #10 — openFDA Scout, Backfill archive, LP solver, X-ray, 7 contracts (32 files)
- #11 — dev webtrigger + first docs/team/data.md
- #13 — @forge/kvs fix + bundle archive via JSON imports
- #14 — restore dev webtrigger (lost in #13's merge conflict resolution)
- #15 — hourly scheduledTrigger wire-up
- #16 — bundled cached openFDA snapshot (offline fallback)
- #17 — relaxed formulary matcher (live openFDA actually hits now)
- #18 — Devpost write-up draft (later narrowed by #31)
- #19 — docs/team/data.md Dec-16 refresh
- #47 — colours + seed-shape perHospital + solver-inputs for X-ray
- #49 — docs/team/data.md Dec-18 refresh
- #51 — fix #37, bundled snapshot sourced from Backfill 2024-09-21 Helene capture (76 NaCl + 57 dextrose records); offline fallback now works end-to-end
- #52 — fix #41, Devpost rewrite to match what ships on main (removed map/X-ray/Time Machine as shipped claims, kept as "What's next")
- #55 — split Devpost into project-story.md (paste-ready) + writeup.md (metadata, tags, links, credits)
- this PR — docs/team/data.md Dec-19 refresh

**My assigned open issues:** none.

------------------------------------------------------------
8. Still TODO for data
------------------------------------------------------------

Blocked on map (Abi; map page still not on main, blocker tracked in #34):
- X-ray UI panel in `static/command-map/src/p3-xray/`. Backend ready; buildSolverInputs + solver-inputs.schema.json + traceNumber(solverInputs) all shipped. Panel is tracked in #36 (not formally assigned to me because of the #34 dependency).

Blocked on satyabrata:
- End-to-end MCP test from an outside AI client. Kobe already tried on p4-dev and hit "Site dropdown empty at sign-in; Tools tab missing on the connector". Diagnosis confirmed: external MCP needs **app sharing (distribution)** turned on in the developer console (app-wide, satyabrata-only). ~15 min to finish once flipped.
- Production openFDA key. I tried `forge variables set --encrypt -e production OPENFDA_API_KEY` on Dec 19 at satyabrata's request and got "You do not have permission to set a variable for production" (requestId 8babbadd924f48c18f883d2b8814dfe7). Bounced back to satyabrata to set himself or grant me production rights.

Unblocked, low priority:
- When Rovo is ready, wire `buildSolverInputs(...)` into `find-transfer` and store under `p3:solver-inputs:<planId>`. Snippet in the module header; message sent to satyabrata.
- Add more drugs to the formulary if the demo needs them (currently 2 by design).
- Devpost placeholders need the map's video link and the records module's install/Marketplace link filled in on Dec 21.

------------------------------------------------------------
9. Verification state as of Dec 19 (live on p3-dev)
------------------------------------------------------------

Site: one-atlas-ifie.atlassian.net, env p3-dev, app v7.1.0.

End-to-end via Rovo chat, all passing:
- "Who runs out next?" → 5 hospitals ranked, correct colours (my new statusFor matches Rovo+records)
- "Propose a transfer plan for sodium chloride" → TP-6a6acb7d, 2 legs, whole cases, Hillcrest→Riverside blocked by PG-CC §3.2. Live proof the LP solver is in production.
- "What does openFDA say about sodium chloride?" → cites live feed refreshed 2026-12-19 (proves hourly scheduledTrigger fires on Forge)
- "What does openFDA say about sodium chloride?" (with OPENFDA_API_KEY unset to force fallback) → cites "PharmaGuard's cached openFDA snapshot from 2024-09-21 (the live feed could not be read)". Proves #37 fix works end-to-end.
- "Can Hillcrest send stock to Riverside?" → blocked with PG-CC §3.2 quoted verbatim, donor cap stated.
- "Open a shortage incident for sodium chloride" → fails closed with "seed the demo hospital network first" (site not seeded — as expected, not a bug).

Tests: 185/185 pass on main.

------------------------------------------------------------
10. Open questions (none blocking data)
------------------------------------------------------------

All earlier questions for teammates are settled:
- ✅ **Rovo (satyabrata)** — solver swapped in (PR #21). Colour rule and seed shape settled Dec 18. Pending: wire `buildSolverInputs(...)` into find-transfer at your convenience; flip app-sharing for the MCP test; set the production openFDA key (bounced on Dec 19).
- ✅ **records (kobe)** — seed shape settled Dec 18; schemas now match.
- ⏳ **map (Abi)** — map PR still needed to unblock the X-ray panel (#36) and remove #34's blocker status.
