# PharmaGuard

**Drug-shortage operations for multi-hospital pharmacy teams, built on Atlassian Forge and Rovo.**

When an IV saline shortage hits, PharmaGuard shows which hospitals run out first, reads the hospital's own transfer
policies in Confluence, computes a transfer plan with a deterministic solver, and, once a pharmacist approves, writes
the incident, the transfer tasks and a brief into Jira Service Management, Jira and Confluence.

Built for **Atlassian Codegeist 2026**. Category: **Apps for Specialized Industries** (healthcare).

## Judge demo path

1. **Install PharmaGuard Judges** from the [install link](https://developer.atlassian.com/console/install/5ce02ccf-4986-41df-9ddf-f524bb9a6ed9?signature=AYABeFlvP16lgf0MYRgdbnMRxbQAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBar9IN%2BIoTpHEDQZ66KcZZAAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDL2WMWWr7RyDeJ%2BkkAIBEIA73WduRQ7qczqypsXlU%2FXe1w%2BsWXx%2BcrVPKtaeshDB%2FIiM%2BcfQmpG7hjC%2FQZVmLKHL2xWapQTzeu%2F%2FiyUAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgFXJ1cWDi2LV02Koq5EkvsMAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMIy58d9lSUNrnC%2BVDAgEQgDun1ZbhegfKxLI2SQMUXIG5oU5swZd%2B9DwBHnuuS1jBRUS%2BY%2Ff17U%2BMPYOigTcSdDpFJB%2BD14KuviVLYgAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEARRtOO4ElymIjkQs%2FoumbwYAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAwKLqcEFTZvRGIAsIcCARCAO0UNBZ4x8PHMO44NJXHxtV1E045diSbgXYNU%2FyiHTAw8yOCP2TJFuHdbg8HBw7hJtR1hTya0pW%2FCG5yaAgAAAAAMAAAQAAAAAAAAAAAAAAAAADrW9%2FKYUnmJXIkE28o95P7%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADKABnVEiPnSQzVBa1gUUFryp%2F2q9IlGwVQYqOhEOi5IjMYZIW9ze0pTdm1GN31fW6kLuj8Pr27iccpNKmypD8wrA2k%3D&product=confluence&product=jira) as an organization admin, in **Jira** and then
   **Confluence**, on the same site. The site needs **Rovo** turned on. Forge demo sites (`forge site provision`)
   include it.
2. Open Jira → **Apps → PharmaGuard**. Pick a hospital in Arizona, Texas, Florida, New York or California and open its
   3D transfer demo. A monitoring-only state such as Kentucky has no transfer demo.
3. Under **Setup**, click **Seed demo hospital network** (needs a Jira admin). If the first run times out, click it
   again: it continues where it stopped and creates nothing twice.
4. Ask the **PharmaGuard** Rovo agent a few questions. Two agents with that name are expected: Forge lists one per Jira
   and Confluence installation, and both give the same answers.
5. Approve a plan, in Rovo or with the map's **Approve** button. On a fresh install every region starts unapproved.
6. After approval, open the PGS incident, the transfer tasks the approval created, the linked-work-items panel, and the
   Confluence brief. **Trigger shortage** can open the incident earlier, but transfer tasks and the brief exist only
   after a plan is approved.
7. If Rovo says openFDA lists no current shortage for sodium chloride 0.9%, that is today's live feed. The map
   shortage is simulated.

> **Safety.** PharmaGuard supports operations only. It never makes clinical decisions, suggests substitutes only from
> the hospital's own Confluence guidelines, and a pharmacist approves every change. The hospital network, stock levels
> and policies are **synthetic** and labelled on screen. No patient data is used.

| | |
| --- | --- |
| 🎬 **Demo video** | [Watch on YouTube](https://youtu.be/x_zTx4f8rk4) (3:31) |
| 🔗 **Install PharmaGuard Judges** (Jira + Confluence) | [Install link](https://developer.atlassian.com/console/install/5ce02ccf-4986-41df-9ddf-f524bb9a6ed9?signature=AYABeFlvP16lgf0MYRgdbnMRxbQAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBar9IN%2BIoTpHEDQZ66KcZZAAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDL2WMWWr7RyDeJ%2BkkAIBEIA73WduRQ7qczqypsXlU%2FXe1w%2BsWXx%2BcrVPKtaeshDB%2FIiM%2BcfQmpG7hjC%2FQZVmLKHL2xWapQTzeu%2F%2FiyUAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgFXJ1cWDi2LV02Koq5EkvsMAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMIy58d9lSUNrnC%2BVDAgEQgDun1ZbhegfKxLI2SQMUXIG5oU5swZd%2B9DwBHnuuS1jBRUS%2BY%2Ff17U%2BMPYOigTcSdDpFJB%2BD14KuviVLYgAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEARRtOO4ElymIjkQs%2FoumbwYAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAwKLqcEFTZvRGIAsIcCARCAO0UNBZ4x8PHMO44NJXHxtV1E045diSbgXYNU%2FyiHTAw8yOCP2TJFuHdbg8HBw7hJtR1hTya0pW%2FCG5yaAgAAAAAMAAAQAAAAAAAAAAAAAAAAADrW9%2FKYUnmJXIkE28o95P7%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADKABnVEiPnSQzVBa1gUUFryp%2F2q9IlGwVQYqOhEOi5IjMYZIW9ze0pTdm1GN31fW6kLuj8Pr27iccpNKmypD8wrA2k%3D&product=confluence&product=jira) |
| 🧪 **Testing instructions for judges** | [launch/testing-instructions.md](launch/testing-instructions.md) |
| 🏆 **Devpost entry** | [PharmaGuard on Devpost](https://devpost.com/software/pharmaguard-a9hxbf) |
| 🛒 **Marketplace listing** | [PharmaGuard on Marketplace](https://marketplace.atlassian.com/apps/1787142714): submitted, awaiting Atlassian approval. The page opens publicly once approved. [Why judges use a separate app](#why-the-judges-install-pharmaguard-judges) |

### Why the judges install "PharmaGuard Judges"

- **Original app:** PharmaGuard's original Forge app (`6269ff1d-b395-46c1-95bf-6dfcd83342f0`) holds our
  Marketplace listing. Saving a Marketplace listing turns off an app's sharing install link, and Atlassian
  doesn't turn it back on.
- **Judges' app:** judges install **PharmaGuard Judges** (`5ce02ccf-4986-41df-9ddf-f524bb9a6ed9`) instead. It's a
  separate Forge registration of the same code from this repository's `main` branch, and it's not listed on the
  Marketplace, so its install link keeps working. Atlassian's install screen shows it as "PharmaGuard Judges"; inside
  Jira the page and the Rovo agent are named **PharmaGuard**.
- **Marketplace listing:** the original app is submitted to the Marketplace as
  [PharmaGuard – Drug Shortage Management](https://marketplace.atlassian.com/apps/1787142714) (version 2.23.0, free) and is awaiting Atlassian's approval.
  Until then only our team and Atlassian can open that page.

---

## What it does

A drug shortage reaches every hospital in a health system at once, and each pharmacy team works out on its own who has
stock to spare and whether policy even allows a transfer. PharmaGuard puts that work into one place, on the Atlassian
tools the health system already uses.

**Four agents, one loop:**

| Agent | What it does |
| --- | --- |
| **FDA & Inventory Scout** | Reads the live openFDA drug-shortage feed every hour, matches it to the formulary, and works out each hospital's days of supply. Falls back to an archived FDA snapshot when the live feed can't be read, and says so. |
| **Policy & Evidence Verifier** | Reads the hospital's transfer and cold-chain policies from Confluence and cites the exact section behind every block or allowance (for example **PG-CC §3.2**: a 4-hour courier trip is too long for room-temperature stock, so that route needs a temperature-controlled van). Fails closed: a broken policy page can't switch a safety rule off. |
| **Redistribution Optimizer** | A deterministic linear program (`javascript-lp-solver`), never LLM arithmetic. It moves whole cases only, never takes a donor below its own safety stock, never uses a blocked route, and keeps every hospital stocked for the whole week. The same inputs always give the same plan. |
| **Ops Coordinator** | After a pharmacist approves, writes a JSM shortage incident, one linked Jira task per transfer and a Confluence incident brief. Nothing is written before approval. |

**Three ways to drive it:**

- **Rovo agent.** Ask the PharmaGuard agent "Which hospital runs out next?", "Can Hillcrest Regional send stock to
  Riverside Medical Center?" or "Propose a transfer plan." Every answer cites its sources. Opening an incident and
  approving a plan both go through Rovo's confirmation card.
- **3D command map** (Jira → **Apps → PharmaGuard**):
  - **US inventory page:** 70 synthetic hospitals across all 50 states, with five transfer regions (Arizona, Texas,
    Florida, New York, California).
  - **Region view:** opens any of the five regions in 3D, with supply rings, a do-nothing vs. with-plan timeline,
    transfer arcs and the policy checks.
  - **Approve button:** runs the same approval checks as Rovo.
  - **Live agent feed and guided tour:** the feed shows every agent step as it happens.
- **MCP tools.** Four read-only tools (`who-runs-out-next`, `days-of-supply`, `check-policy`, `find-transfer`) let any
  MCP client ask the same questions. Approving a plan is deliberately **not** an MCP tool: outside clients can propose a
  plan but never approve one.

## Try it (about 15 minutes)

You need an Atlassian Cloud site with Jira (Jira Service Management if you have it), Confluence and Rovo, and an
**organization admin** account on it.

1. **Install** PharmaGuard Judges from the [install link](https://developer.atlassian.com/console/install/5ce02ccf-4986-41df-9ddf-f524bb9a6ed9?signature=AYABeFlvP16lgf0MYRgdbnMRxbQAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBar9IN%2BIoTpHEDQZ66KcZZAAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDL2WMWWr7RyDeJ%2BkkAIBEIA73WduRQ7qczqypsXlU%2FXe1w%2BsWXx%2BcrVPKtaeshDB%2FIiM%2BcfQmpG7hjC%2FQZVmLKHL2xWapQTzeu%2F%2FiyUAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgFXJ1cWDi2LV02Koq5EkvsMAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMIy58d9lSUNrnC%2BVDAgEQgDun1ZbhegfKxLI2SQMUXIG5oU5swZd%2B9DwBHnuuS1jBRUS%2BY%2Ff17U%2BMPYOigTcSdDpFJB%2BD14KuviVLYgAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEARRtOO4ElymIjkQs%2FoumbwYAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAwKLqcEFTZvRGIAsIcCARCAO0UNBZ4x8PHMO44NJXHxtV1E045diSbgXYNU%2FyiHTAw8yOCP2TJFuHdbg8HBw7hJtR1hTya0pW%2FCG5yaAgAAAAAMAAAQAAAAAAAAAAAAAAAAADrW9%2FKYUnmJXIkE28o95P7%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADKABnVEiPnSQzVBa1gUUFryp%2F2q9IlGwVQYqOhEOi5IjMYZIW9ze0pTdm1GN31fW6kLuj8Pr27iccpNKmypD8wrA2k%3D&product=confluence&product=jira), in **Jira** and then in **Confluence**, on the same site.
2. **Seed the demo network** (as a Jira admin). In Jira, open **Apps → PharmaGuard**, pick an Arizona hospital, click
   **Open 3D transfer demo · Arizona**, then **Seed demo hospital network** under **Setup**. Or ask the
   PharmaGuard agent in Rovo: "Seed the demo network." This creates the shortage project **PGS** and the policy space
   **PGPOL** with sample policy pages. Nothing is created on your site before this step.
3. **Ask Rovo** (pick the **PharmaGuard** agent): "Which hospital runs out next?" → "Propose a transfer plan."
4. **Approve the plan** in Rovo or with the map's **Approve** button. Then open the incident in PGS, its transfer tasks
   and the Confluence brief.

Expected answers for every step, and the optional MCP and Teamwork Graph checks, are in the
**[testing instructions](launch/testing-instructions.md)**.

## Codegeist bonus prizes

| Prize | Where to find it |
| --- | --- |
| **Best Agents** | The `rovo:agent` with eight actions (`who-runs-out-next`, `days-of-supply`, `find-transfer`, `check-policy`, `fda-shortage-status`, and the three that write only after Rovo's confirmation card: `seed-demo-network`, `open-shortage-incident`, `approve-plan`) and the open-source `rovo:skill` [shortage-playbook](skills/shortage-playbook/SKILL.md). All declared in [manifest.yml](manifest.yml). |
| **Best app with Atlassian MCP** | Four read-only tools exposed through `rovo:mcp`. Setup and expected answers: [testing instructions, section 7](launch/testing-instructions.md#7-mcp-tools-optional). For the judges' app, the MCP server URL is `https://mcp.atlassian.com/forge/5ce02ccf-4986-41df-9ddf-f524bb9a6ed9`. |
| **Best apps with Teamwork Graph integration** | The **PharmaGuard linked work items** panel on each shortage incident (`src/p2-rovo/teamwork-graph/`), filtered to what the viewer can see, with a fallback to Jira's own links. |
| **Best Marketplace published app** | [PharmaGuard – Drug Shortage Management](https://marketplace.atlassian.com/apps/1787142714), submitted and awaiting Atlassian's approval (the page opens publicly once approved). Judges install the separate PharmaGuard Judges app ([why](#why-the-judges-install-pharmaguard-judges)). Listing text, privacy policy, support and security answers are in [launch/marketplace/](launch/marketplace/). |

## How it's built

Everything runs on Atlassian. No external servers, so a judge's install needs nothing else configured.

```
     Rovo chat · MCP clients · 3D command map (Custom UI in jira:globalPage)
                              │
                              ▼
   ┌───────────────────────────────────────────────────────────┐        ┌──────────────────────┐
   │ Forge functions (Node 22)                                 │◀───────│ openFDA shortages    │
   │ Scout · Verifier · Optimizer (LP) · Coordinator           │ hourly │ (scheduled refresh   │
   │ Every write waits for a pharmacist's approval.            │        │ into Forge storage)  │
   └───────┬───────────────────────┬───────────────────────┬───┘        └──────────────────────┘
           │ publishes steps       │ reads policy pages    │ writes approved records
           ▼                       ▼                       ▼
     Forge Realtime          Confluence (PGPOL)      JSM incident · Jira tasks · Confluence brief
     (live agent feed)
```

**Key decisions**

- **Deterministic solver, not LLM arithmetic.** The LLM explains; the LP decides. Solver inputs are frozen per plan, so
  any number in a plan can be traced to its source.
- **Every number carries its source:** solver inputs, the Confluence page and section, or the FDA record. Click any
  ring, arc or table row on the map to see it.
- **Fail-closed policies.** Policies are read only from the trusted space the seed creates. A copy in another space is
  ignored, and an incomplete page falls back to the bundled sample with a warning.
- **Fast, predictable Rovo actions.** FDA data is cached in Forge storage by an hourly job, so no action waits on an
  outside call.
- **One colour rule everywhere:** red below the 3-day safety stock, amber under 6 days, green above, in Rovo, on the
  map and on the incident.

Built with: Atlassian Forge (Node 22), Rovo agents, actions, skills and MCP, Jira Service Management, Jira, Confluence,
Forge Realtime, Teamwork Graph, openFDA, `javascript-lp-solver`, React and React Three Fiber.

More detail: [docs/architecture.md](docs/architecture.md).

## Data and provenance

- **Synthetic:** hospitals, stock, daily use, routes and policy pages. They are labelled as synthetic everywhere they
  appear.
- **Real:** FDA shortage records, live from [openFDA](https://open.fda.gov/apis/drug/drugshortages/) and archived from
  Internet Archive captures of the FDA shortage pages, through [Backfill](https://github.com/AIForge10/Backfill)
  (Apache 2.0). Manufacturer names appear as Supplier A, B, C.
- **What PharmaGuard sends out:** nothing from your site. Its one outbound call reads the public openFDA feed.

## Repository layout

```
manifest.yml               Forge app: Rovo agent, actions, MCP tools, skill, pages, scopes
src/
  index.js                 Entry point: exports every Forge handler
  p2-rovo/                 Rovo agent actions, approval, Policy Verifier, Teamwork Graph panel, US inventory page
  p3-data-solver/          FDA Scout (openFDA), archive, days of supply, LP solver
  p4-records/              Seed, JSM incident, Jira tasks, Confluence brief, Realtime feed
  shared/                  Storage keys, event log, data contracts
static/command-map/        3D command map (React Three Fiber): rings, arcs, timeline, evidence box, panels
skills/shortage-playbook/  Open-source rovo:skill
data/                      Synthetic seed network and regions, sample policies, FDA snapshot, Backfill export
tests/                     Unit, contract and browser tests for every part
launch/                    Testing instructions, Devpost write-up, Marketplace listing, video
docs/                      Architecture, data contracts, data sources, platform rules, test plan
```

## Build and deploy from source

```sh
git clone https://github.com/AIForge10/PharmaGuard.git && cd PharmaGuard
conda env create -f environment.yml && conda activate pharmaguard   # Node 22 (+ Python for offline data jobs)
sh scripts/setup-env.sh                                              # Forge CLI, npm dependencies, git hooks
forge login

npm test                                      # backend tests
npm --prefix static/command-map test          # map tests
sh src/p2-rovo/national/release.sh            # every test, both page builds and forge lint
sh src/p2-rovo/national/release.sh production # the same checks, then deploy to production (clean, merged main only)
```

Use `release.sh` to deploy. It builds the US inventory page and the region map together; `npm run deploy:prod` alone
would leave the US page out. Team setup and environments: [docs/forge-setup.md](docs/forge-setup.md).

## Team

| | Area |
| --- | --- |
| **Abi** | 3D command map ([static/command-map](static/command-map/README.md)) |
| **Satyabrata** | Rovo agent and actions, MCP, Teamwork Graph panel, app setup ([src/p2-rovo](src/p2-rovo/README.md)) |
| **Saswata** | FDA data and LP solver ([src/p3-data-solver](src/p3-data-solver/README.md)) |
| **Riddhi** | Atlassian records, Marketplace, launch ([src/p4-records](src/p4-records/README.md)) |

Contributing rules, including for AI coding tools: [AGENTS.md](AGENTS.md).

## License and credits

Licensed under the [Apache License 2.0](LICENSE).

PharmaGuard builds on [Backfill](https://github.com/AIForge10/Backfill) (Apache 2.0) for archived FDA shortage history
and one supplier-availability rule; see [NOTICE](NOTICE). Everything else was built after Oct 27, 2026 for Codegeist
2026.
