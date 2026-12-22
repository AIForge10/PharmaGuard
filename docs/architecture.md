# Architecture

Live FDA data comes in, approved Jira work goes out. Atlassian holds the truth; the map shows it.

```
                 ┌────────────────────────────┐
     ┌──────────▶│ 3D command map (map)        │  React Three Fiber in jira:globalPage
     │           └──┬──────────────┬──────────┘
     │   rovo.open()│              │ run a check / approve a plan
     │              ▼              │
     │   ┌──────────────────┐      │          ┌─────────────────────────────┐
     │   │ Rovo chat (Rovo)   │      │          │ openFDA shortages (data)      │
     │   │ our rovo:agent   │      │          │ scheduled refresh + cached  │
     │   └────────┬─────────┘      │          │ snapshot                    │
     │ agent calls│ our actions    │          └──────────────┬──────────────┘
     │            ▼                ▼                         │ new shortage
     │   ┌──────────────────────────────────────────────┐    │
     │   │ Four agent workers (Forge functions)         │◀───┘
     │   │ Scout (data) · Verifier (Rovo) · Optimizer (data)  │
     │   │ · Coordinator (records). Every write waits for    │
     │   │ approval.                                    │
     │   └───┬──────────────────┬─────────────────┬─────┘
     │       │ publishes        │ records it      │ reads and writes
     │       ▼                  ▼                 ▼
     │  ┌────────────────┐ ┌──────────────┐ ┌──────────────────────────┐
     └──┤ Forge Realtime │ │ Event log    │ │ Jira, JSM, Confluence    │
        │ (records)           │ │ (shared)     │ │ (records writes, Rovo reads     │
        └────────────────┘ └──────────────┘ │ policy pages)            │
                                            └──────────────────────────┘
```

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
