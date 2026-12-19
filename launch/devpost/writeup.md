# PharmaGuard — Devpost write-up

Draft owner: P3 (Saswata). Final sign-off: full team. Submission deadline: Dec 21 2026 (one day before the Dec 22 12:00 PM PT deadline).

Category: **Apps for Specialized Industries** (healthcare).
Bonus prizes claimed: **Best Agents** (main), **Best app with Atlassian MCP**, **Best apps with Teamwork Graph integration**, **Best Marketplace published app**.

> PharmaGuard supports operations only. It never makes clinical decisions, suggests substitutes only from the hospital's own Confluence guidelines, and a pharmacist approves every change. The hospital network is synthetic; no patient data is used anywhere.

---

## Inspiration

When a drug goes into national shortage, every hospital finds out on its own. Pharmacy teams scramble through FDA notices, spreadsheets and phone calls, trying to figure out who has stock to spare and whether their policies even allow a transfer. The response is slow and hard to audit.

We looked at how multi-hospital health systems already run their work: Jira Service Management for incidents, Confluence for policies, Jira tasks for execution. The platform already had the primitives. What was missing was the brain that connects a live FDA alert to a policy-checked transfer plan that a pharmacist can approve in one click.

We also had a head-start: an earlier open-source project called [Backfill](https://github.com/AIForge10/Backfill) that reconstructed FDA shortage pages from Internet Archive captures (18,218 snapshots of 1,042 drugs from 2014 to 2026). That gave us real history to replay, not just the present.

## What it does

PharmaGuard turns a drug shortage into a coordinated operations response inside Atlassian.

- **FDA & Inventory Scout** pulls live shortage data from openFDA (with a bundled offline fallback), matches against the hospital formulary, and checks which manufacturers can still supply using Backfill's winner rule (every listed presentation available, not on allocation, nonempty).
- **Policy & Evidence Verifier** reads hospital rules from Confluence pages ("Cold-Chain Limits §3.2", "Transfer Rules §2.1", etc.) and cites the exact section behind every block or allowance.
- **Redistribution Optimizer** runs a deterministic linear program (javascript-lp-solver, whole-case integer variables) that minimises total shortfall below safety stock, then transport cost. Donor hospitals never drop below their own safety floor. Blocked moves never appear in the plan.
- **Ops Coordinator** writes the approved plan into the Atlassian site: a JSM shortage incident, linked Jira transfer tasks (with donating-pharmacist lot/expiry capture per PG-TR §4.3), and a Confluence incident brief.

A 3D command map, hosted inside Jira as a global page, shows the network with days-of-supply rings (green/amber/red) and proposed transfer arcs. A time slider rewinds the map to any past date in the Backfill archive — 42 captures of sodium chloride 0.9% from 2014 to Sept 21 2024 (the last pre-Helene snapshot), 7 captures of dextrose monohydrate — so a pharmacy team can rehearse a real past crisis.

A Rovo agent lets pharmacists ask natural-language questions ("Who runs out next?", "Can Hillcrest send stock to Riverside?", "Approve plan TP-4a34a76c") with every answer citing its policy source. It can also check openFDA and open the drug's JSM shortage incident from chat ("Is there an FDA shortage for saline?", "Open a shortage incident"), citing the FDA record it used. Four of its seven actions (`who-runs-out-next`, `days-of-supply`, `check-policy`, `find-transfer`) are also exposed as read-only **MCP tools** for other agents. `approve-plan` and `open-shortage-incident` are deliberately not among them: an outside client can read and propose but never approve a plan or open an incident, so both stay in Rovo chat behind its confirmation card. The `shortage-playbook` reusable **rovo:skill** teaches any agent the loop. A **Teamwork Graph panel** on each shortage incident lists its linked Jira work items, including the transfer tasks PharmaGuard created, showing only what the signed-in user can see, with a fallback to Jira's own links when Teamwork Graph (Preview) is busy.

## How we built it

Pure Atlassian: a Forge app (`nodejs22.x`), Rovo agent + actions, Confluence pages as the policy brain, JSM/Jira as the system of record, Forge Realtime pushing agent events to the map, Custom UI + React Three Fiber for the 3D view. No servers we have to keep alive (one of the bonus prizes requires us to run only on Atlassian, and judges test on their own fresh demo sites).

Architecture in a sentence: the map, Rovo chat and the FDA feed all lead into the same four workers; each worker runs as a Forge function; the solver is pure JavaScript LP; openFDA data is cached in Forge storage by a scheduled trigger so no Rovo action ever waits on an outbound HTTP call.

Key technical decisions:

- **Deterministic LP over "ask an LLM to add numbers".** The solver is `javascript-lp-solver`, pure JS, no network. Same inputs → same plan, every time. The X-ray feature traces any number on the map back to its solver input and the Confluence section that drove it.
- **Scopes locked at the Dec 16 gate** so the Marketplace listing can go to review on the frozen build. A scope change after lock is a new major version and a re-review loop.
- **Rovo actions kept under 10 seconds** by reading data from Forge storage instead of fetching live.
- **Fail-closed policy reading**: policies come only from the trusted Confluence space (the one our seed creates). Pages in personal spaces with the same title are ignored so a test-space copy can't override a real rule.
- **Every number carries a `source`** (solver input id, Confluence page+section, or FDA/archive URL) so the X-ray can trace it.

## Challenges we ran into

- **The `@forge/api` vs `@forge/kvs` trap.** `@forge/api` 8.6.1 does not export `storage`; it lives in `@forge/kvs`. Unit tests pass locally with a fake; it only breaks in the deployed env. We caught it by actually deploying the dev webtrigger to a real site and curling it.
- **Webpack bundling of data files.** `fs.readFile` of a `data/` path doesn't work in Forge because the bundle doesn't include non-source files at a resolvable runtime path. Fix: Node 22 JSON import attributes (`import x from './file.json' with { type: 'json' }`) so webpack inlines the archive and cached-snapshot JSON.
- **Rovo won't let a Forge function call it back.** No API to run a Rovo agent from backend code. The map opens Rovo chat via `rovo.open()` with a prefilled prompt, and every agent step also runs from the map's buttons so a site without Rovo still shows the full loop.
- **Marketplace listing requires the partner account that owns the Developer Space** (the one satyabrata registered the app with). We started identity verification early and shared admin rights so one teammate can prepare the listing while another runs partner verification.
- **Helene (Oct 2024) vs Maria (Sept 2017) drill choice.** Backfill's own gap note warned Oct 2024 captures might be thin. We checked and the archive has 278 IV-fluid supplier rows across Sept 2024 (4 drugs, 30 "disrupted" already), so Helene stayed as the primary drill. The Maria fallback would have had 0 IV-fluid rows and was ruled out.

## Accomplishments we're proud of

- Live openFDA call → encrypted Forge variable → Atlassian-hosted Scout → snapshot in Forge storage → readable by any action, every time, in under a second.
- 42 real sodium-chloride shortage captures from 2014 to 2024 replayable through the Time Machine, including the Sept 21 2024 "day Helene hits" snapshot with 76 real supplier records.
- A deterministic LP solver (pure JS, zero dependencies, 7 KB) that matches the plan's math exactly and never proposes a move Confluence forbids.
- Agent output you can actually trust: every number on the map traces to its solver inputs and the Confluence section behind it. No hallucinated transfer quantities, no made-up citations.
- Honest provenance: cached vs live is labelled on every response; synthetic hospital data is labelled on screen; the FDA records in the Time Machine are labelled as archived history; manufacturer names display as Supplier A/B/C.

## What we learned

- Deploy early, deploy often. The two biggest bugs (`@forge/kvs` and the webpack bundling trap) were invisible in unit tests. We only caught them by cutting a dev webtrigger and actually curling the deployed Forge functions.
- Context files beat chat archaeology. We adopted per-owner `context/P1.md ... context/P4.md` midway through the build so each teammate's agent could pick up state without re-reading three days of Discord.
- Scopes really do lock. Treat the manifest permissions block like a database migration — change it before the deadline or change it in a new major version.

## What's next for PharmaGuard

- Grow the formulary beyond the two demo drugs and let hospitals define their own under Confluence pages.
- Push transfer-execution progress back into the Teamwork Graph so leadership can see cross-hospital response at a glance.
- Supplier escalation drafts: the Coordinator writes a vendor request for pharmacy lead review when a shortage can't be solved by internal transfers.
- Explore `rovo:agentConnector` once judges' sites stop needing an external service (ours is on Forge end-to-end today).

## Built with

Forge (`nodejs22.x`) · Rovo (agent, 7 actions, 4 read-only MCP tools, reusable skill) · Custom UI (React Three Fiber) · Forge Realtime · Jira Service Management · Jira · Confluence · openFDA Drug Shortages API · [Backfill](https://github.com/AIForge10/Backfill) (Apache 2.0) for archived FDA shortage history and the supplier winner rule · `javascript-lp-solver` (pure JS, no dependencies).

## Credits and attribution

Built by Abi, satyabrata, kobe and Saswata.

PharmaGuard is licensed under the Apache License 2.0. It credits Backfill (Apache 2.0) in `NOTICE` and `data/backfill-archive/NOTICE.txt`. Everything else in PharmaGuard was built after Oct 27 2026 in a new Forge-based repo, per the Codegeist 2026 rules on reusing earlier open-source work.

The hospital network, stock levels, transfer rules and substitution guidelines are synthetic and labelled as such on screen. FDA records (live and archived) are real and sourced from openFDA / Internet Archive captures of FDA shortage pages. Manufacturer names from FDA records display as Supplier A, B, C in the demo.

## Submission links

- Installation link (Atlassian sharing): _TBD on Dec 21, after `forge deploy -e production`_
- Marketplace listing or review ticket: _TBD, P4 owns_
- Testing instructions: `launch/testing-instructions.md`
- Demo video (≤5 min, YouTube): _TBD, P1 owns_
- Submission checklist: `launch/submission-checklist.md`
