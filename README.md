# PharmaGuard

A 3D command map of a hospital network where a real FDA drug shortage triggers a supply crisis. Four agents check stock,
read hospital policy in Confluence, compute the best transfer plan with a solver, and turn the approved plan into JSM and
Jira work. Built as a Forge app for **Atlassian Codegeist 2026**: Apps for Specialized Industries, plus all four bonus prizes
(Best Agents as main target). **Submit Dec 21** (deadline Dec 22, 2026, 12:00 PM PT).

> PharmaGuard supports operations only. It never makes clinical decisions, suggests substitutes only from the hospital's own
> Confluence guidelines, and a pharmacist approves every change. The hospital network is synthetic; no patient data is used.

Full plan: [docs/PharmaGuard-Codegeist-2026-Build-Plan.pdf](docs/PharmaGuard-Codegeist-2026-Build-Plan.pdf) · Docs index: [docs/](docs/README.md)

## Team and ownership

| Person | Workstream | Start here | Branch prefix |
| --- | --- | --- | --- |
| P1 | 3D map | [static/command-map/README.md](static/command-map/README.md) | `p1/` |
| P2 | Rovo agents (+ app setup, manifest, policies) | [src/p2-rovo/README.md](src/p2-rovo/README.md) | `p2/` |
| P3 | Data and solver (+ Devpost, Backfill credit) | [src/p3-data-solver/README.md](src/p3-data-solver/README.md) | `p3/` |
| P4 | Atlassian records and launch (+ Marketplace) | [src/p4-records/README.md](src/p4-records/README.md) | `p4/` |

Gates: **Dec 13** prove it · **Dec 16** core loop (scopes locked) · **Dec 18** feature freeze · **Dec 21** ship.
See [docs/schedule-and-gates.md](docs/schedule-and-gates.md) and [docs/handoffs.md](docs/handoffs.md).

## Project structure

```
PharmaGuard/
├── manifest.yml                 Forge manifest blueprint (P2 owns; scopes lock Dec 16)
├── package.json                 Root scripts (deploy, lint); Forge backend deps go here
├── environment.yml              Conda env: Node 22 + Python 3.12 (everyone uses this)
├── src/                         Forge backend functions
│   ├── index.js                 Wiring only: exports every handler
│   ├── shared/                  Storage keys, event log, JSON Schema contracts
│   ├── p2-rovo/                 P2: agent, actions, approval, Policy Verifier, MCP (agentConnector: no-go)
│   ├── p3-data-solver/          P3: Scout (openFDA), archive, days of supply, LP solver, X-ray data
│   └── p4-records/              P4: seed, JSM incidents, Jira tasks, Confluence brief, Realtime
├── static/command-map/          Custom UI (React Three Fiber) in jira:globalPage
│   └── src/
│       ├── p1-map/              P1: scene, rings, arcs, sliders, Time Machine
│       ├── p3-xray/             P3: X-ray panel
│       ├── p4-panels/           P4: seed button, guided tour, live feed, Teamwork Graph
│       └── shared/              Bridge + Realtime clients
├── skills/shortage-playbook/    P2: open-source rovo:skill SKILL.md
├── data/
│   ├── seed/                    P4: synthetic network spec + JSON
│   ├── policies/                P2: sample Confluence policies
│   ├── fda-snapshot/            P3: cached openFDA snapshot
│   └── backfill-archive/        P3: Backfill export + Apache 2.0 notice
├── scripts/
│   ├── data/                    P3: Python export jobs (conda env, never shipped)
│   ├── setup-env.sh             Forge CLI + npm deps + git hooks, inside the conda env
│   ├── setup-hooks.sh           Installs .githooks
│   └── check-agent-commits.sh   Blocks AI-agent authors / co-author trailers
├── tests/{p1-map,p2-rovo,p3-data-solver,p4-records}/
├── launch/                      Video, Devpost, Marketplace, testing instructions, submission checklist
├── docs/                        Plan PDF, architecture, gates, hand-offs, contracts, platform rules, risks
├── .githooks/                   commit-msg (strip agent trailers), pre-push (block agent commits)
├── .github/                     CODEOWNERS, PR/issue templates, CI: block agent contributors
├── AGENTS.md                    Rules for every AI coding tool (also .claude/CLAUDE.md, .github/copilot-instructions.md)
├── LICENSE                      Apache License 2.0
└── NOTICE                       Attributions (Backfill, Apache 2.0)
```

## Getting started (every teammate)

```sh
git clone https://github.com/AIForge10/PharmaGuard.git && cd PharmaGuard
conda env create -f environment.yml        # once; later: conda env update -f environment.yml --prune
conda activate pharmaguard
git config user.name  "Your Name"          # YOUR identity, never an agent's
git config user.email "you@example.com"
sh scripts/setup-env.sh                    # Forge CLI, npm deps, git hooks
forge login
forge site provision                       # your own demo site with Jira, Confluence, JSM, Rovo (90 days)
git switch -c p1/command-map               # use your own prefix: p1/ p2/ p3/ p4/
```

P2 has registered the app in the **PharmaGuard Developer Space**. Accept P2's invite, create your own environment
and deploy to it: see [docs/forge-setup.md](docs/forge-setup.md). Never run `forge register` or `forge create` again.

## AI tools and the contributor list

You can use Claude Code, Copilot, Cursor, Codex, Aider or any other agent, but **no agent ever appears as a GitHub
contributor**. Three layers enforce it:

1. **`.githooks/commit-msg`** strips agent `Co-authored-by:` trailers and "Generated with …" lines from every commit.
2. **`.githooks/pre-push`** refuses to push commits whose author or committer is an agent or bot.
3. **CI `Block agent contributors`** checks every PR and push to `main`. Make it a required check in branch protection.

Agent instruction files (`AGENTS.md`, `.claude/CLAUDE.md`, `.github/copilot-instructions.md`) and
`.claude/settings.json` (attribution off) tell the tools not to add attribution in the first place.
The list of agent names lives in one place: `.githooks/agent-patterns.sh`.

## License
Licensed under the [Apache License 2.0](LICENSE). See [NOTICE](NOTICE) for attributions.

## Credits
Built on Backfill (Apache 2.0) for archived FDA shortage history and one supplier rule; see [NOTICE](NOTICE).
Everything else built after Oct 27, 2026.
