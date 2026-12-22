# Atlassian records and launch

Owns: seed button, JSM incidents, linked Jira tasks, Confluence incident brief, live feed via Forge Realtime,
guided tour, Teamwork Graph panel, Marketplace account + listing + security questionnaire, video script + narration.
Branch prefix: `p4/`.

| File | What it does | Status |
| --- | --- | --- |
| `seed/seed-network.js` | Seed: network into storage, Confluence space + policy pages, JSM project, issue types. Idempotent, resumable. When a build's sample policies change, the policy pages step runs again and updates pages nobody else has edited (#85) | ✅ |
| `jsm/shortage-incident.js` | One open JSM shortage incident per drug, coordinated across installations through Jira project properties | ✅ |
| `jsm/trigger-shortage.js` | Trigger shortage: checks the clicker's PGS access, then opens the incident | ✅ |
| `seed/seed-network.js` → `resolveSite()` | Finds PGS / PGPOL from seed state or on the site by key (works from either installation) | ✅ |
| `permissions.js` | Permission checks before writing as the app (seed: admin; approve and trigger: PGS access) | ✅ |
| `jira/transfer-tasks.js` | One Jira task per approved leg, linked to the incident; comment on the incident | ✅ |
| `jira/earlier-plans.js` | Before an approval: what is already on the drug's incident. Supersedes an earlier plan with no transfer done (closes its tasks), blocks while one is partly carried out | ✅ |
| `confluence/incident-brief.js` | Confluence incident brief for an approved plan | ✅ |
| `record-approved-plan.js` | `recordApprovedPlan(approval)`: the Rovo → records hand-off. Saves progress, so retries never duplicate | ✅ |
| `handlers.js` | Forge entry points: `recordApprovedPlan`, `P4_WRITERS`, `P4_RESOLVER_FUNCTIONS`, `p4DevWebtrigger` | ✅ |
| `forge-client.js` | The only file that calls `@forge/api` / `@forge/kvs`; everything else is tested with a fake site | ✅ |
| `realtime/publish-event.js` | `publishAgentEvent(event)`: Forge Realtime (global channel) + shared event log. Best effort: never throws, waits at most 2 s | ✅ |
| `realtime/agent-events.js` | Events per agent step, and `withAgentEvent(handler, toEvents)`, which wraps the Rovo actions in `src/index.js` and the records module's resolvers | ✅ |
| `/static/command-map/src/p4-panels/live-feed/LiveAgentFeed.jsx` | Live agent feed: history from `p4.agentEvents`, then Realtime | ✅ (needs the map's page) |
| `/static/command-map/src/p4-panels/tour/GuidedTour.jsx` | Guided tour of the demo moments, Skip always visible | ✅ (needs the map's page) |
| `confluence/supplier-escalation.js` | Could, cut first | cut |
| `/static/command-map/src/p4-panels/seed/SeedButton.jsx` | Seed + Trigger shortage panel | ✅ (needs the map's page) |

Tests: `npm test` (`tests/p4-records/`).

## Hand-offs
- **Rovo:** `src/p2-rovo/actions/approve-plan.js` passes `writers: P4_WRITERS`, so Rovo approvals and the map's Approve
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
- **Map:** register the records module's resolver functions on the global page's resolver:
  ```js
  import { P4_RESOLVER_FUNCTIONS } from './index.js';
  for (const [name, fn] of Object.entries(P4_RESOLVER_FUNCTIONS)) resolver.define(name, fn);
  ```
  `p4.seedDemo` (call until `done`), `p4.seedStatus`, `p4.network` (hospitals with `pos`, routes, stock), `p4.triggerShortage`,
  `p4.agentEvents` (live feed history + channel name).
- **Map, live feed and tour on the page** (both work without anything else from the map):
  ```jsx
  import LiveAgentFeed from './p4-panels/live-feed/LiveAgentFeed.jsx';
  import GuidedTour, { shouldStartTour } from './p4-panels/tour/GuidedTour.jsx';
  const [touring, setTouring] = useState(shouldStartTour());
  <LiveAgentFeed onEvent={(e) => e.kind === 'plan.proposed' && showArcs(e.detail.legs)} />
  <button onClick={() => setTouring(true)}>Tour</button>
  {touring && <GuidedTour onClose={() => setTouring(false)} onStep={(step) => focusCamera(step.focus)} />}
  ```
  `onEvent` fires only for live events, not the history. The tour points at elements by `data-tour`: add
  `data-tour="map"` (canvas wrapper), `"do-nothing"`, `"approve"` and `"time-machine"`; data adds `"xray"`. `seed`,
  `trigger` and `feed` are already set. A step whose element is missing shows as a centred card.
  Dependencies: `@forge/bridge`, `react`, `react-dom`.
- **Data:** the Trigger shortage button calls `p4.triggerShortage` with `{ drugId, source, fdaStatus, recordDate, fdaUrl, supply }`
  from the Scout. Without a payload it opens the demo drug's incident. To show the hourly FDA refresh in the feed, add
  one line at the end of `fdaRefresh`:
  `await publishAgentEvent({ actor: 'scout', kind: 'shortage.refreshed', subject: '…', source: 'p3-data-solver/scout/fda-refresh' })`
  (import from `src/p4-records/realtime/publish-event.js`; it never throws).

### Live feed: what gets published
Every Rovo action (and so every MCP tool call), the map's Approve button, Trigger shortage and a finished seed publish
an event (`src/shared/contracts/agent-event.schema.json`) on the global Realtime channel `pharmaguard-agent-events`
and append it to the shared event log (`events:` keys in Forge storage, 7-day expiry). A global channel is readable by
anyone with access to the app who knows its name, so events carry only synthetic network data, plan IDs and Jira
keys, never an accountId. The manifest already has `read:app-global-channel:realtime`; Atlassian's Realtime docs list no scope for
publishing. No new scopes: confirm on the first deploy that the feed fills.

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
