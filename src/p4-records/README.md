# P4 · Atlassian records and launch

Owns: seed button, JSM incidents, linked Jira tasks, Confluence incident brief, live feed via Forge Realtime,
guided tour, Teamwork Graph panel, Marketplace account + listing + security questionnaire, video script + narration.
Branch prefix: `p4/`.

| File | What it does | Status |
| --- | --- | --- |
| `seed/seed-network.js` | Seed: network into storage, Confluence space + policy pages, JSM project, issue types. Idempotent, resumable | ✅ |
| `jsm/shortage-incident.js` | One open JSM shortage incident per drug, coordinated across installations through Jira project properties | ✅ |
| `jsm/trigger-shortage.js` | Trigger shortage: checks the clicker's PGS access, then opens the incident | ✅ |
| `seed/seed-network.js` → `resolveSite()` | Finds PGS / PGPOL from seed state or on the site by key (works from either installation) | ✅ |
| `permissions.js` | Permission checks before writing as the app (seed: admin; approve and trigger: PGS access) | ✅ |
| `jira/transfer-tasks.js` | One Jira task per approved leg, linked to the incident; comment on the incident | ✅ |
| `confluence/incident-brief.js` | Confluence incident brief for an approved plan | ✅ |
| `record-approved-plan.js` | `recordApprovedPlan(approval)`: the P2 → P4 hand-off. Saves progress, so retries never duplicate | ✅ |
| `handlers.js` | Forge entry points: `recordApprovedPlan`, `P4_WRITERS`, `P4_RESOLVER_FUNCTIONS`, `p4DevWebtrigger` | ✅ |
| `forge-client.js` | The only file that calls `@forge/api` / `@forge/kvs`; everything else is tested with a fake site | ✅ |
| `realtime/publish-event.js` | Live feed over Forge Realtime | Dec 18 |
| `confluence/supplier-escalation.js` | Could, cut first | cut |
| `/static/command-map/src/p4-panels/seed/SeedButton.jsx` | Seed + Trigger shortage panel | ✅ (needs P1's page) |

Tests: `npm test` (`tests/p4-records/`).

## Hand-offs
- **P2:** `src/p2-rovo/actions/approve-plan.js` passes `writers: P4_WRITERS`, so Rovo approvals and the map's Approve
  button now write the incident, tasks and brief. `approval.records` holds
  `{ status: 'written', incident: { key, url }, tasks: [{ key, url, from, to }], brief: { id, url } | null, message }`.
  When Confluence is unavailable, Jira records still get written. Retry Confluence setup on the map when access
  returns, then approve the same plan again to fill in its missing brief.

The shortage project stores the latest incident under `pharmaguard.incident.<drugId>` and a creation claim under
`pharmaguard.incident.<drugId>.after.<previousIssueId>` (or `after.first`). A Jira project property creation
response (HTTP 201) grants the right to create the issue for that generation. A competing update (HTTP 200)
can reuse a confirmed incident or retry later. The app uses its existing `manage:jira-project` scope.
If a create request has an uncertain outcome, its claim stays in place and retries search for the incident
until it is visible. If no incident was created and the claim remains, a project admin can reconcile the
previous request and clear that generation's claim only after confirming it did not create an issue.
- **P1:** register P4's resolver functions on the global page's resolver:
  ```js
  import { P4_RESOLVER_FUNCTIONS } from './index.js';
  for (const [name, fn] of Object.entries(P4_RESOLVER_FUNCTIONS)) resolver.define(name, fn);
  ```
  `p4.seedDemo` (call until `done`), `p4.seedStatus`, `p4.network` (hospitals with `pos`, routes, stock), `p4.triggerShortage`.
- **P3:** the Trigger shortage button calls `p4.triggerShortage` with `{ drugId, source, fdaStatus, recordDate, fdaUrl, supply }`
  from the Scout. Without a payload it opens the demo drug's incident.

## Testing on your own site before the map exists (dev only)
Add this to `manifest.yml` **locally, on your `p4-dev` deploys only. Never commit it** (anyone with the URL could run it):
```yaml
  webtrigger:
    - key: p4-dev-webtrigger
      function: p4-dev-webtrigger-fn
      response:
        type: dynamic
  # and under function:
    - key: p4-dev-webtrigger-fn
      handler: index.p4DevWebtrigger
```
Then `forge deploy -e p4-dev`, `forge install -e p4-dev --upgrade`, and get the URL with `forge webtrigger -e p4-dev`.
- `<url>?action=seed&lead=<your accountId>`: run until `"done": true`. Your accountId is the last part of your
  Atlassian profile URL.
- `<url>?action=incident&lead=<your accountId>`: opens the demo incident (checks that account has BROWSE_PROJECTS and CREATE_ISSUES in PGS).
- In Rovo chat on the same site: "Propose a transfer plan", then "approve it". The answer reports the incident, tasks
  and brief.

## Gates
- **Dec 16:** seed works on a fresh site; approved plans write incidents, tasks, brief; identity verification done
- **Dec 18:** live feed, guided tour, Teamwork Graph panel; listing submitted on the frozen build (by Dec 20 latest)
- **Dec 21:** narration recorded; final fresh-site test
