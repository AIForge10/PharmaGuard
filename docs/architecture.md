# Architecture

Live FDA data comes in, approved Jira work goes out. Atlassian holds the truth; the map shows it.

<p align="center">
  <img src="assets/architecture.svg" width="100%" alt="How PharmaGuard works: openFDA, Confluence policies and Forge storage feed four Forge agents (Scout, Verifier, Optimizer, Coordinator), called from Rovo chat, the 3D command map and MCP clients. Nothing is written until a pharmacist approves; then the Coordinator writes a JSM incident, one Jira task per transfer and a Confluence brief, and a Teamwork Graph panel shows the linked work items.">
</p>

Details the diagram leaves out:

- The 3D command map opens Rovo chat with a prefilled question (`rovo.open()`), and runs checks and approvals through
  its own resolver, the same code Rovo calls.
- Every agent step is published to Forge Realtime (the map's live feed) and recorded in the event log in Forge storage.
- The Coordinator writes as the app, after checking the approving user's Jira permissions in the shortage project.

No remote service: `rovo:agentConnector` is a no-go (decided Dec 14), so everything runs on Forge.
Backfill's exported FDA history sits in Forge storage next to the seeded network, so replay needs no outside server.

## Where each part lives

| Part | Code | Owner |
| --- | --- | --- |
| Command map, rings, arcs, sliders, Time Machine | `static/command-map/src/p1-map/` | Map |
| X-ray view (UI) | `static/command-map/src/p3-xray/` | Data |
| Seed button, guided tour, live feed, Teamwork Graph panel (UI) | `static/command-map/src/p4-panels/` | Records |
| Rovo agent, actions, approval, Policy Verifier, MCP, skill | `src/p2-rovo/`, `skills/` | Rovo |
| FDA & Inventory Scout, archive, days-of-supply, LP solver, X-ray data | `src/p3-data-solver/` | Data |
| Seed, JSM incidents, Jira tasks, Confluence brief, Realtime | `src/p4-records/` | Records |
| Resolver wiring, storage keys, event log, shared contracts | `src/index.js`, `src/shared/` | Shared |

## Agent → owner map

| Agent | What it does | Owner |
| --- | --- | --- |
| FDA & Inventory Scout | Pulls shortages, checks which suppliers can still supply, computes days of supply | Data |
| Policy & Evidence Verifier | Reads Confluence rules, cites the section behind every block or allowance | Rovo |
| Redistribution Optimizer | Deterministic LP transfer plan (never LLM arithmetic) | Data |
| Ops Coordinator | Writes approved work into JSM, Jira and Confluence | Records |
