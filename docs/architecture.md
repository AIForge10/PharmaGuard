# Architecture

Live FDA data comes in, approved Jira work goes out. Atlassian holds the truth; the map shows it.

```
                 ┌────────────────────────────┐
     ┌──────────▶│ 3D command map (P1)        │  React Three Fiber in jira:globalPage
     │           └──┬──────────────┬──────────┘
     │   rovo.open()│              │ run a check / approve a plan
     │              ▼              │
     │   ┌──────────────────┐      │          ┌─────────────────────────────┐
     │   │ Rovo chat (P2)   │      │          │ openFDA shortages (P3)      │
     │   │ our rovo:agent   │      │          │ scheduled refresh + cached  │
     │   └────────┬─────────┘      │          │ snapshot                    │
     │ agent calls│ our actions    │          └──────────────┬──────────────┘
     │            ▼                ▼                         │ new shortage
     │   ┌──────────────────────────────────────────────┐    │
     │   │ Four agent workers (Forge functions)         │◀───┘
     │   │ Scout (P3) · Verifier (P2) · Optimizer (P3)  │
     │   │ · Coordinator (P4). Every write waits for    │
     │   │ approval.                                    │
     │   └───┬──────────────────┬─────────────────┬─────┘
     │       │ publishes        │ records it      │ reads and writes
     │       ▼                  ▼                 ▼
     │  ┌────────────────┐ ┌──────────────┐ ┌──────────────────────────┐
     └──┤ Forge Realtime │ │ Event log    │ │ Jira, JSM, Confluence    │
        │ (P4)           │ │ (shared)     │ │ (P4 writes, P2 reads     │
        └────────────────┘ └──────────────┘ │ policy pages)            │
                                            └──────────────────────────┘
```

No remote service: `rovo:agentConnector` is a no-go (decided Dec 14), so everything runs on Forge.
Backfill's exported FDA history sits in Forge storage next to the seeded network, so replay needs no outside server.

## Where each part lives

| Part | Code | Owner |
| --- | --- | --- |
| Command map, rings, arcs, sliders, Time Machine | `static/command-map/src/p1-map/` | P1 |
| X-ray view (UI) | `static/command-map/src/p3-xray/` | P3 |
| Seed button, guided tour, live feed, Teamwork Graph panel (UI) | `static/command-map/src/p4-panels/` | P4 |
| Rovo agent, actions, approval, Policy Verifier, MCP, skill | `src/p2-rovo/`, `skills/` | P2 |
| FDA & Inventory Scout, archive, days-of-supply, LP solver, X-ray data | `src/p3-data-solver/` | P3 |
| Seed, JSM incidents, Jira tasks, Confluence brief, Realtime | `src/p4-records/` | P4 |
| Resolver wiring, storage keys, event log, shared contracts | `src/index.js`, `src/shared/` | Shared |

## Agent → owner map

| Agent | What it does | Owner |
| --- | --- | --- |
| FDA & Inventory Scout | Pulls shortages, checks which suppliers can still supply, computes days of supply | P3 |
| Policy & Evidence Verifier | Reads Confluence rules, cites the section behind every block or allowance | P2 |
| Redistribution Optimizer | Deterministic LP transfer plan (never LLM arithmetic) | P3 |
| Ops Coordinator | Writes approved work into JSM, Jira and Confluence | P4 |
