# Records and launch: context (Riddhi)

_Last updated: Dec 17 (evening) · Update with every push._

## Built (on main)
- **Seed** (`src/p4-records/seed/seed-network.js`): network → Forge storage, Confluence space `PGPOL` + the 4 `data/policies` pages, JSM project `PGS` (falls back to plain Jira), issue types. Idempotent and resumable; only a Jira admin can run it.
- **Shortage incident** (`jsm/shortage-incident.js`): one open incident per drug. The saved incident is cleared only on a 404 or when it's done; other Jira errors throw.
- **Approved plan → records** (`record-approved-plan.js`): checks approver access, then writes the incident, one linked Jira task per leg (saved before linking, so retries never duplicate), a comment on the incident and a Confluence incident brief.
- **Permission checks** (`permissions.js`): seed needs ADMINISTER; approval needs BROWSE_PROJECTS, CREATE_ISSUES, LINK_ISSUES, ADD_COMMENTS in PGS. Uses `POST /rest/api/3/permissions/check` (scope `read:permission:jira`). Fails closed.
- **Seed + Trigger panel** (`static/command-map/src/p4-panels/seed/SeedButton.jsx`): every invoke wrapped, errors shown, buttons stay usable.
- Tested on p4-dev (Dec 17): a user without PGS access → records failed, nothing written; a user with access → PGS-7 incident + PGS-8, PGS-9 tasks + 1 brief.

- **Trigger shortage permission** (`jsm/trigger-shortage.js`): needs BROWSE_PROJECTS + CREATE_ISSUES in PGS.

## Open PR
- `p4/site-resilience`:
  - **Two installations (Jira + Confluence), separate storage:** writers no longer need this installation's seed state. `resolveSite()` finds PGS / PGPOL on the site by key, so either PharmaGuard agent writes records.
  - **One incident per drug across installations:** both installations share an incident record and a per-generation creation claim in Jira project properties. Search recovers older incidents and unconfirmed creates, including incidents created without labels.
  - **Jira-only install (free Marketplace listing can't add Confluence):** the seed skips the policy space and pages (`state.confluence.available = false`), and approvals write the incident and tasks with `brief: null` and a message saying why. Retry Confluence setup on the map once access returns; re-approving the same plan fills in the brief.
  - Schemas: not changed. Data owns them; the shape question is open with data (below).

## Names others use
**Exports from `src/index.js`:** `recordApprovedPlan`, `P4_WRITERS`, `P4_RESOLVER_FUNCTIONS`, `p4DevWebtrigger` (dev only, never in the merged manifest).

**Resolver functions** (`P4_RESOLVER_FUNCTIONS`, map registers them):
| Name | Payload | Returns |
| --- | --- | --- |
| `p4.seedDemo` | none (call until `done`) | `{ ok, done, failed, progress, next, log, state }` |
| `p4.seedStatus` | none | `{ ok, state }` (`state.completed`, `state.project`, `state.space`) |
| `p4.network` | none | `{ ok, network, inventory, seededAt }` (hospitals have `pos.x/z` for the map) |
| `p4.triggerShortage` | `{ drugId?, source?, fdaStatus?, recordDate?, fdaUrl?, supply? }` | `{ ok, incident: { created, key, url, summary } }` |

`source` must be `live`, `cached` or `archive` for an FDA record; anything else is labelled "Demo trigger (no FDA record read)" with no FDA status.

**`recordApprovedPlan(approval)` returns:**
`{ status: 'written', incident: { key, url }, tasks: [{ key, url, from, to }], brief: { id, url } | null, message }`. **`brief` is null when PharmaGuard can't reach Confluence.** It throws on failure (Rovo stores it as `records.status: 'failed'`).

**Storage keys** (`src/shared/storage-keys.js` → `P4_KEYS`): `p4:seed`, `p4:network`, `p4:incident:<drugId>`, `p4:records:<planId>`. Storage is per installation: the Confluence installation's `p4:network` is empty unless seeded there, so read it with a fallback to the bundled data.

**`p4:network` shape (as stored today):** `{ network, inventory, seededAt }` = `data/seed/network.json` + `inventory.json`. `network.hospitals[].id` (+ `name`, `beds`, `pos.x/z`), `network.routes` (same as DEMO_ROUTES), `inventory.drugs[]`, `inventory.stock[] = { hospitalId, drugId, stockUnits, dailyUseUnits }`. Fixed once seeded. **Open with data:** the data module's draft schemas use `hospitalId`/`hospitalName` and per-drug `rows`; Rovo already reads the seed shape. Proposal: align the schemas to the seed shape (drafts ready), or records changes the seed. Decide before map builds on it.

**Incident labels:** `pharmaguard`, `drug-shortage`, `drug-<drugId>`, `source-<source>`.

**Site names** (`src/p4-records/config.js`): Jira project `PGS`, Confluence space `PGPOL`, parent pages "PharmaGuard Sample Policies" and "PharmaGuard Incident Briefs".

**Seed data:** `data/seed/network.json`, `data/seed/inventory.json` (same H1–H5 as the Rovo agent's network). After editing, run `npm run build:seed`.

## Next (mine)
1. Marketplace docs: listing, privacy policy, support, security answers (draft ready, needs [TEAM] values). Install notes: a free listing installs into Jira only, so the agent uses the bundled policies and there's no brief.
   Teamwork Graph panel (~1.5 days, records): proposed cut, since the Devpost draft claims that bonus and only one bonus can be won. Team to decide.
2. Dec 18: live agent feed (Forge Realtime) + guided tour
3. Dec 19–21: video narration, final fresh-site test

## Need from others
- **Map:** register `P4_RESOLVER_FUNCTIONS` on the global page resolver and mount `SeedButton.jsx`; tell me the Realtime channel name you'll subscribe to.
- **Rovo:** `brief` can now be `null` in `records` (Jira-only installs), so please handle that in the Rovo reply. Scopes: drop `read/write:servicedesk-request`; Teamwork Graph decision pending (see Next).
- **Data:** call `p4.triggerShortage` from the Scout with the matched FDA record (`source: 'live' | 'cached' | 'archive'`). Decide with me: seed shape vs your draft schemas (see above). Note there's no separate `p4:inventory` key; inventory lives inside `p4:network`.
- **Team:** support email, a public URL for the privacy policy, and who owns the Marketplace partner account (partner verification may need a registered business).

## Testing notes
- Dev webtrigger: add the block from `src/p4-records/README.md` to `manifest.yml` **locally only**, deploy to p4-dev, then use `?action=seed&lead=<accountId>` and `?action=incident&lead=<accountId>`.
- To clear a saved approval: `forge uninstall -e p4-dev` (Jira installation), reinstall, re-seed.
- There are two PharmaGuard agents in Rovo (one per installation). Both now write records; seed state lives only in the installation you seeded from, but the other installation uses the same bundled seed data once PGS exists and sees approvals through the Jira tasks (`findPlanTasks`, #82). Only the live feed differs: each installation logs its own agent's steps.
