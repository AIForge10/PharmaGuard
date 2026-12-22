# PharmaGuard: map context (handoff file)

Written Dec 18, 2026 (last updated Dec 18 late night: redesign done, deployed to p1-dev and checked in Jira, ready to commit) so any assistant (Claude Desktop, ChatGPT, Claude Code) can pick up the map's work without re-reading
the whole repo. Owner: **Abi (map, GitHub `Abishek1801`)**. Keep this file current with every push.

---

## 1. The project in one paragraph
PharmaGuard is an **Atlassian Forge app** for **Codegeist 2026** (category: Apps for Specialized Industries; main
bonus target: **Best Agents**, also MCP, Teamwork Graph and Marketplace bonuses). When a real FDA drug shortage hits,
PharmaGuard shows which hospitals in a network run out first, checks the hospital's own transfer policies in
**Confluence** (with citations), proposes a transfer plan with a deterministic solver, and after a **pharmacist
approves**, writes the work into **Jira Service Management (incident) + Jira (tasks) + Confluence (brief)**.
**Safety line:** operations only, never clinical decisions; substitutes only from the hospital's Confluence
guidelines; a pharmacist approves every change; the hospital network is **synthetic**, no patient data.

- **Submit Dec 21** (deadline Dec 22, 2026, 12:00 PM PT). Judging ends Feb 3, 2027.
- Gates: Dec 13 prove it · Dec 16 core loop + **scopes locked** · **Dec 18 feature freeze** · Dec 21 ship.
- Full plan: `docs/PharmaGuard-Codegeist-2026-Build-Plan.pdf` (20 pages; source of truth). Other docs in `docs/`.
- Repo: https://github.com/AIForge10/PharmaGuard · local: `/Users/abi/Documents/PharmaGuard`.

## 2. Team
| Role | Person | Owns | Status (Dec 17–18) |
| --- | --- | --- | --- |
| **Map** | Abi (`Abishek1801`) | 3D command map (`static/command-map/`), map resolver, video editing | Map + resolver merged with main, deployed to p1-dev and checked in Jira; **ready to commit**, PR next (closes #34) |
| **Rovo** | satyabrata (`Satyabratadas`) | Forge app, `manifest.yml`, scopes, Rovo agent + 7 actions, Verifier, approval, MCP (4 read-only tools), Teamwork Graph panel fixes | Deploys production after the map's PR |
| **Data** | SD17 (`SD170`) | openFDA Scout (hourly), Backfill archive, LP solver (live in find-transfer), X-ray data, Devpost | All delivered (#10–#19, #47, #49, #51–#57); X-ray **UI** waits for the map (#36) |
| **Records** | kobe (Riddhi Sabane, `sabaneriddhi`) | Seed, JSM incident, Jira tasks, Confluence brief, Realtime feed, guided tour, Marketplace, narration | Feed + tour merged (#30, #46); narration #45 merged |

## 3. Rules (mandatory)
- **Git only when Abi says so** (no pull/push/fetch/commit/branch without an explicit instruction).
- No AI co-author trailers or "Generated with…" lines; commits use Abi's identity. Hooks enforce it (`.githooks/`).
- Never push to `main`; work on `p1/...` branches and open PRs.
- Shared files (`manifest.yml`, `src/index.js`, `src/shared/`, `docs/data-contracts.md`, root `package.json`, and per
  CONTRIBUTING `static/command-map/src/App.jsx` + `static/command-map/src/shared/`) change only with the owners'
  agreement (mostly Rovo).
- PRs (CONTRIBUTING + PR template): `main` needs 1 approval + code-owner review + the `Block agent contributors`
  check; **Squash and merge**. Anything outside an owned folder (manifest, index.js, root files, `src/p1-map/`,
  `docs/team/`) falls to `*` = Satya, so his review unblocks the map's PRs. Template asks for testing on a site you don't
  administer before each gate.
- The solver is deterministic (never LLM arithmetic). The map never invents numbers.
- Never commit env files, secrets, or `docs/test 1.jpeg` (Abi's screenshot).

## 4. Atlassian / Forge setup (done for map)
- **Atlassian** = Jira (work tracking), JSM (incidents/service desk; hospitals use it for ops), Confluence (wiki),
  Rovo (AI). **Forge** = Atlassian's app platform; our code runs on Atlassian's cloud. Apps install onto a site.
- App id: `ari:cloud:ecosystem::app/6269ff1d-b395-46c1-95bf-6dfcd83342f0`, in the Rovo agent's **PharmaGuard Developer Space**.
  **Never run `forge register` or `forge create`.**
- Map environment: **`p1-dev`**. Map demo site: **https://one-atlas-iiae.atlassian.net** (expires 2027-03-16).
  The Rovo agent's site: one-atlas-gkxd.atlassian.net (don't install there).
- Toolchain: `conda activate pharmaguard` (Node 22.23.5, Forge CLI 16.2, both in `/opt/anaconda3/envs/pharmaguard/bin`).
  `forge whoami` works for Abi. **Gotcha:** Homebrew's Node v26.0.0 (`/opt/homebrew/bin`, from `~/.zprofile`) can win
  even with the env active, and the Forge CLI refuses it ("Unsupported Node.js version"). Fix per terminal:
  `export PATH="/opt/anaconda3/envs/pharmaguard/bin:$PATH"` then `node -v` → v22.23.5. Shell files left unchanged.
- Deploy: `npm run deploy -- -e p1-dev --approve MAJOR_VERSION_RULE` (builds the map, then deploys), then
  `forge install -e p1-dev --upgrade` when scopes or modules change. `forge tunnel -e p1-dev` runs local code on the
  site without uploading. In Jira: **Apps → PharmaGuard** (title shows "(DEVELOPMENT)").
- Who sees what: p1-dev = only people on one-atlas-iiae; production = the team demo and judges, deployed by Rovo from
  `main` after the PR merges. Setup guide: `docs/forge-setup.md`.
- Scopes are locked (Dec 16) and already include the map ones: `read:app-global-channel:realtime`, `read:chat:rovo`.

## 5. Architecture and data
```
Records seed (synthetic)         Rovo policies (Confluence pages)      data FDA (real; hourly + offline copy)
hospitals, stock, use,      safety stock 3 d, case 12,          openFDA live list + Backfill
positions, routes           cold-chain 2 h courier limit        archive (Helene Oct 2024)
        │                           │                                  │
        ▼                           ▼                                  ▼
 days of supply (Rovo) ──▶ Policy Verifier (Rovo) ──▶ data LP solver (via Rovo find-transfer) ──▶ plan TP-…
                                                                        │
                    3D map (map) ◀── resolver (src/p1-map/resolver.js) ◀──┘   + live feed over Realtime (records)
                    Approve ──▶ approvePlan (Rovo) ──▶ recordApprovedPlan (records) ──▶ JSM incident, Jira tasks, Confluence brief
```
- **Drug:** Sodium chloride 0.9% injection, 1000 mL bag ("IV saline 0.9% 1 L"); units = bags; case = 12 bags.
- **Days of supply** = bags on shelf ÷ bags used per day. Red < 3 d (safety stock), amber < 6 (2× safety), green ≥ 6.
  Same rule in Rovo, the JSM incident, the data module's model and the map (agreed Dec 18, data #47).
- **Demo numbers (day 0):** H1 Northside 120/80 = 1.5 d red · H2 Riverside 90/60 = 1.5 d red · H5 Eastbrook 260/40 =
  6.5 green · H3 Lakeview 900/70 = 12.9 green · H4 Hillcrest 1400/100 = 14.0 green.
- **Plan `TP-59b1babc`** (the data module's LP solver through the Rovo agent's find-transfer; TP = Transfer Plan; ID is a deterministic FNV-1a
  hash of drug + legs from `src/p2-rovo/approval/plan-id.js`, so approval only works on the exact plan reviewed):
  H4 Hillcrest → H1 Northside 444 bags (3 h) · H3 Lakeview → H2 Riverside 276 (2.5 h) · H4 → H2 60 (4 h, temperature-controlled
  van) · H3 → H5 Eastbrook 24 (2 h, courier). Northside, Riverside and Eastbrook 7.1 d, Lakeview 8.6 d, Hillcrest 9.0 d; no
  hospital runs out within the 7 days. **Van only:** H4 → H2 by **PG-CC §3.2** (`vehicleRules`; nothing is blocked on the seed). (Earlier plans `TP-6a6acb7d` and `TP-4a34a76c` are gone; TP-4a34a76c drained Eastbrook.)
- **Data shape (agreed Dec 18):** `p4:network` = `{ network, inventory, seededAt }`; `hospitals[].id/name/pos.x,z`,
  `inventory.stock[] = { hospitalId, drugId, stockUnits, dailyUseUnits }`. Storage is per installation (Jira vs
  Confluence); the Rovo agent's actions fall back to the built-in network when unseeded.
- **Resolver** (`src/p1-map/resolver.js`, exported as `resolver` from `src/index.js`, manifest function `resolver`):
  `p4.seedDemo`, `p4.seedStatus`, `p4.network`, `p4.triggerShortage`, `p4.agentEvents` (P4_RESOLVER_FUNCTIONS) ·
  `approvePlan` (the Rovo agent's `approvePlanForResolver`, wrapped so it posts to the live feed) · `p2.daysOfSupply`,
  `p2.findTransfer`, `p2.checkPolicy` (thin adapters over the Rovo agent's read-only actions; map page loads don't post events).
- **Realtime:** global channel `pharmaguard-agent-events` (records owns; `p4.agentEvents` returns the name + history).

## 6. Map status
- **Map page:** merged to `main` in #60; #86 (way back to the overview) and #84 (tour) were fixed on `main` by #94, #88.
- **Now (Dec 19-20): branch `p1/us-map`, from `main` at `0e657b6` (#97). Not committed.** Satya asked for the map to
  cover the US, not only Arizona. The map opens on the lower 48 with state borders, then flies down to the highlighted
  **Arizona** region; a **US view** button goes out and back. The 5 hospitals stay in Arizona: courier trips are
  1-4 h, so a nationwide network would show transfers that can't happen. No new packages, nothing fetched.
  - `geo/usa.js` (outline, state borders, cities; hand-simplified).
  - **Relief look** (Abi's reference picture): `geo/relief.js` (maths) + `geo/USTerrain.jsx`. Raised mountains on the
    real ranges, baked sunlight, white borders, cut coast, water; Canada and Mexico fade out. It is generated, not an
    image, and heights are decorative, not elevation data. Flat within 60 units of the network. Arizona's top is
    painted relief (`ArizonaTerrain.jsx`).
  - Speed: the software-rendered test floor is 20 fps. Borders are mesh strips, not drei `Line`: `Line` failed it.
  - **"Demo" is off the map UI (Abi, Dec 19). The data is still demo data: Abi says so in the video, the PR and the
    submission.** "Synthetic" stays in the banner and footer (safety rule). Still saying "demo", in kobe's
    `p4-panels/`: the "Seed demo hospital network" button and the tour's "Set up the demo" step.
  - `scene/MapCamera.jsx`: CameraRig + CameraFocus + FlyIn, with the US view fitted to the canvas shape.
  - `scene/ViewScale.jsx`: fog and near plane follow the distance; in the US view ring and arc numbers hide.
  - Store: `usView`, `toggleUsView()`; `resetView` or picking a hospital goes back to the region.
  - **Zoom anywhere** (Dec 19): scrolling zooms to the cursor and the camera stays there (`leaveUsView()`). Closest
    distance is 90 over land (the relief blurs nearer), closer around the hospitals; limits are in `CameraRig.jsx`.
  - Quiet refreshes no longer re-frame the camera (CameraRig is keyed on the bounds' numbers).
  - Tests: vitest 466, Playwright 27, root `npm test` 262, all green before the drug name
    left the header (Dec 19); Abi reruns them after it. Not yet checked inside Jira.

### History (before #60 merged)
- **Committed:** `e859dbd` (scaffold). **Not pushed** (no upstream yet).
- **Ready to commit (Dec 18 late night):** deployed to p1-dev and checked in Jira by Abi. Secret scan of all 182 files
  in the commit: no keys/tokens/env files; `docs/test 1.jpeg` stays out (add paths explicitly, not `git add -A`).
  PR description drafted at `docs/screenshot-review/PR-description.md` (local only, excluded from git).
  `origin/main` has since moved to `8a8bae2` (#58, #59: launch docs only, none touched here), so no re-merge needed.
- **Merge in progress (uncommitted):** `git merge --no-commit origin/main` (main at `0efdfda`, #57) with
  the full map on top. Only conflict was `manifest.yml` (resolved: `jira:globalPage` + `resolver` on, `command-map`
  added to the single `resources:` list). Shared schemas, Rovo/data/records code and records panels are main's versions, unchanged.
  The next `git commit` completes the merge. Backups of the pre-merge work: two `git stash` entries + scratchpad tars.
- **New since the demo build:** resolver; LiveAgentFeed + GuidedTour mounted (live mode; Tour button in the header;
  tour auto-starts on first visit inside Jira); live events (`plan.proposed`, `plan.approved`, `records.written`,
  `shortage.detected`, `stock.updated`) reload the map quietly; tour focus `red`/`arcs` sets mode + highlights;
  `data-tour` tags `map`, `do-nothing`, `approve`; Approve shows links to the JSM incident, Jira tasks and Confluence
  brief (brief may be null on Jira-only installs; links open via Forge `router.open`); snapshot regenerated from the
  LP solver + seeded-network path.
- **Side panel** (`p1-map/panel/SidePanel.jsx`, Dec 18 late): one panel with numbered sections in decision order:
  1 Timeline (DoNothingSlider), 2 Hospitals (`HospitalList.jsx`: status chip, supply bar, labelled Days left / On
  shelf / Daily use / Runs out do-nothing vs with plan; click → `focusHospital`), 3 Transfers (`PlanTable.jsx`: labelled
  Bags / Cases / Travel / Vehicle in words), 4 Policy checks (`PolicyChecks.jsx`: blocked routes with reason + citation,
  the plan's `rules` citations in words, policy + network sources), 5 Approval (`ApprovalSection.jsx`: PG-TR §5.1 rule,
  records written on approval (PGS incident, one task per leg, PGPOL brief), Approve / Ask Rovo), then (live only) Live
  activity with the records module's seed buttons and feed. No "·" separators anywhere in the panel. Values exactly as Rovo returns them.
  Header has a **Full map** toggle that hides the panel.
- **Shortage banner** (`Overlays.jsx`): drug + three stat tiles (below safety stock, first to run out in hours if
  nobody acts, plan ready / approved with transfer count), pulsing tag (off under reduced motion), source line.
- **Map labels under overlays:** `DeferredHtml` passes `zIndexRange={[40, 0]}`; banner, legend, evidence panel and X-ray
  slot are z-index 60, the records module's tour is 1000. Ring and arc numbers no longer draw over the tour card.
- **Tour:** the records module's `GuidedTour` unchanged (kobe's file); story steps still to agree with records.
- **Layout fixes:** arc "N units" labels sit 65% toward the recipient (`LABEL_T` in TransferArc) so they no longer hide
  donor day badges; Tour button sits after the drug name. Screenshot baselines refreshed Dec 18 night.
- **Not built:** Time Machine (no `data-tour="time-machine"` yet, the tour shows a centred card), 2D pharmacy-lead
  view, supplier-goes-red beat. X-ray UI is the data module's (`p3-xray/XrayPanel.jsx`, issue #36): swap it in for `XraySlot` in
  `App.jsx`; it reads `selected` from the store and the data module's `traceNumber`.
- **Tests (Dec 18 night, all green):** vitest 388/388 (incl. `side-panel`), Playwright 23/23 (baselines refreshed after the panel redesign),
  root `npm test` 191/191 (incl. `tests/p1-map/resolver.test.mjs`; root script restored to `"tests/**/*.test.mjs"` so
  node's runner skips the vitest files: shared file, flag for Rovo), `forge lint -e p1-dev` 0 errors (major-version
  approval needed on p1-dev because of main's scope changes).

### Code map (`static/command-map/`)
| Path | What |
| --- | --- |
| `src/App.jsx` | Shell: loads data via bridge into the store, Arizona placement, Canvas, overlays, side panel, lazy records SeedButton (live only) |
| `src/shared/bridge-api.js` | Only backend door. Mock mode (browser/tests, or `VITE_PG_MOCK=1`) returns the snapshot; live mode calls `invoke()` |
| `src/shared/supply.js` | Pure math: `supplyStatus` (parity with Rovo), `projectSupply`, `stockOutDay`, `ringFill` |
| `src/store/useMapStore.js`, `selectors.js` | zustand store (integration contract for data/records panels) + derived data |
| `src/fixtures/demo-snapshot.json` | Captured real Rovo/records output; regenerate with `npm run snapshot` (drift test enforces) |
| `src/p1-map/geo/` | `arizona.js` (outline, cities, highways, placements, projection) + `ArizonaTerrain.jsx` |
| `src/p1-map/scene/` | NetworkScene, HospitalNode, DepotNode, SupplierNode, Ground, CameraRig, Label (bundled Inter font), layout |
| `src/p1-map/rings/`, `arcs/`, `sliders/`, `fx/`, `panel/` | Rings, transfer/blocked arcs, slider, glow + fly-in, ActionPanel + Overlays |
| `src/p1-map/display.js`, `DeferredHtml.jsx` | Label text rules; drei `<Html>` workaround (first label was dropped) |
| `vite.config.js` | `base: './'`, out `build/`, strips troika's jsdelivr URLs, test aliases |
| `playwright.config.js` | Browser tests build mock data into `build-e2e/` (never `build/`) |

### Store API (for data/records panels)
State: `status, error, network, supply, plan, policy, day, mode ('doNothing'|'plan'), selected, focusedHospitalId,
usView, viewResets, highlights, paused`. Actions: `load(api), refresh(api), setDay, setMode, select({kind,id,value,source}),
clearSelection, focusHospital, toggleHospitalFocus(id), resetView, toggleUsView, leaveUsView, highlight(ids), setPaused, reset`. In mock mode
`window.__PG_STORE__` exposes it. `resetView` (the header's Reset view button) clears the focus and flies the camera back
to the overview even when nothing was focused; zooming well out from a focused hospital does the same (#86).

### Tests (all green, Dec 18 late night, after the panel redesign)
- `cd static/command-map && npx vitest run` → **388 tests / 19 files** (unit + component, incl. `side-panel`).
- `npx playwright test` → **23 browser tests** (smoke, no outside requests, Forge-like CSP, axe a11y, fps ≈ 37 + bundle
  size ≈ 386 KB gzipped, map, slider, approve, 3 screenshot baselines in `tests/p1-map/e2e/__screenshots__/`).
  Refresh baselines with `npx playwright test visual --update-snapshots=all`.
- Root `npm test` → **191** (Rovo/data/records + 4 resolver tests). `forge lint -e p1-dev` → 0 errors.

### Commands
```sh
conda activate pharmaguard
cd /Users/abi/Documents/PharmaGuard/static/command-map
npm start                      # dev server (mock data in a normal browser)
npx vitest run                 # unit/component tests
npx playwright test            # browser tests
cd ../.. && npm run deploy -- -e p1-dev --approve MAJOR_VERSION_RULE     # live build to p1-dev (current)
forge install -e p1-dev --upgrade                                          # after module/scope changes
VITE_PG_MOCK=1 npx vite build && (cd ../.. && forge deploy -e p1-dev)     # demo-data deploy (offline snapshot)
```

## 7. Decisions made
- Keep **3D** (Abi's call), but the Atlassian workflow is the hero; 3D shows the problem, a **2D pharmacy-lead view**
  will handle the human decision (where it lives is undecided: JSM incident panel `jira:issuePanel` vs a second screen).
- **US relief backdrop, Arizona as the network's region** (Dec 19, Satya's request), with **5 active synthetic hospitals + dimmed context dots**. Fictional hospital names in real
  cities; no real hospital names.
- Wait for data for FDA/Time Machine data (no map fallback dataset for now).
- Ring numbers always one decimal ("14.0 d"); a value never displays across its colour threshold (2.975 → "2.9").
- `rovo:agentConnector` is a no-go (Rovo, Dec 14).

## 8. The story (draft for the video and the UI)
1. Calm Arizona network, all green, labelled synthetic. 2. Time Machine rewinds to **Oct 2024, Hurricane Helene**;
FDA records show IV saline suppliers going unavailable (Suppliers A/B/C turn red). 3. Scout opens **JSM incident
PGS-1**; Northside and Riverside turn red, "out in 36 h". 4. Verifier reads Confluence; Flagstaff → Casa Grande needs a
temperature-controlled van under **PG-CC §3.2**. 5. Plan TP-59b1babc: slider compares do nothing vs plan; arcs carry cases. 6. Pharmacist approves
(map or Rovo) → Jira tasks + Confluence brief appear. 7. Rovo answers "which hospital runs out next?". 8. X-ray traces
any number to its source. 9. Snap to today: a live openFDA alert runs the same loop.

## 9. Open items / next steps
1. Commit `p1/us-map`, push, open the PR (Satya reviews; it lands after the Dec 18 feature freeze, so get his OK).
   `App.jsx` is a shared file: tell data and records. Keep `docs/test 1.jpeg` out.
2. Check in Jira on p1-dev after a deploy, and on a site Abi doesn't administer.
3. Done (#87): the data module's `p3-xray/XrayPanel.jsx` replaced `XraySlot` in `App.jsx`; it still renders `pg-xray-slot`.
4. **Time Machine** (Helene replay on the data module's archive) is not built: build by Dec 21 or cut it
   (`docs/risks-and-cut-order.md`). Then screen captures and the video (Dec 21).
