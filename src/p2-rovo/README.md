# Rovo agents

Owns: app setup, `manifest.yml` scopes and install link, the Rovo agent, actions, approval flow, Policy Verifier,
`rovo:mcp`, `rovo:skill` + SKILL.md, `rovo:agentConnector` decision (no-go), sample Confluence policies. Branch prefix: `p2/`.

| Folder / file | What goes there |
| --- | --- |
| `agent/` | Notes; the prompt itself is inline in `manifest.yml` |
| `actions/` | One file per Rovo action (keep each under ~10 s, read from storage) |
| `approval/` | approve-plan: confirmation card + map button, calls records writers |
| `verifier/` | Policy & Evidence Verifier with citations |
| `mcp/` | rovo:mcp notes |
| `agent-connector/` | Dec 14 test + decision |
| `spike/` | SPIKE-ONLY synthetic network + temporary days-of-supply view; delete when the records module's seed and the data module's model land |
| `safety.js` | Synthetic / safety notice every answer carries |
| `/skills/shortage-playbook/` | Open-source SKILL.md |
| `/data/policies/` | Sample hospital policies (Markdown → Confluence pages via the records module's seed) |
| `/tests/p2-rovo/` | Tests |

## Tasks (days)
- [ ] App setup, scopes, install link (0.75)
- [x] Rovo agent (1): `pharmaguard-agent` with safety-line prompt (first version)
- [x] Actions (2): `who-runs-out-next`, `days-of-supply`, `find-transfer`, `check-policy`, `approve-plan`
- [x] FDA → JSM from Rovo (Dec 18): `fda-shortage-status` (GET, reads the data module's openFDA snapshot) and
  `open-shortage-incident` (CREATE, behind Rovo's confirmation card) open or return the drug's JSM incident through
  The records module's Trigger shortage, citing the FDA record. Not MCP tools: outside clients stay read-only, and the MCP list is
  unchanged.
- [x] Seed from Rovo (Dec 19, #35): `seed-demo-network` (CREATE, behind Rovo's confirmation card) runs the records module's seed, the
  same one as the map's Seed button: Jira admins only, safe to run again. Each call seeds for up to 6 s
  (`SEED_PASS_BUDGET_MS`) and the agent calls it again until `done`. Not an MCP tool. No new scopes.
- [ ] Approval flow (1): approval saved, policy-checked, behind Rovo's confirmation card (`approval/`); Jira/JSM/Confluence records wait on records
- [x] Policy Verifier with citations (1.5): reads the Confluence policy pages, falls back to the bundled samples per policy
- [x] rovo:mcp tools (0.5): `pharmaguard-mcp` with 4 read-only tools (`mcp/README.md`)
- [x] rovo:skill and SKILL.md (0.5): `shortage-playbook`, linked to the agent
- [x] rovo:agentConnector decision: **no-go** (Dec 14); its 1 day moves to the Verifier and approval flow
- [x] Sample Confluence policies (1): four drafts in `data/policies/`, handed to records
- [ ] Testing own part (0.5)

## Gates
- **Dec 13:** app created with all planned scopes, teammates invited to the Developer Space; one Rovo action runs on a demo site; policy pages drafted
- **Dec 16:** agent answers "who runs out next?"; Verifier cites sections; approval calls the records module's writers; **scopes locked**
- **Dec 18:** rovo:mcp + rovo:skill
- **Dec 21:** MCP testing instructions, production install link

## Hand-offs
- In: Teamwork Graph scopes from records (Dec 13); writer functions from records (Dec 15)
- Out: policy pages to records (Dec 14); approve function to map (Dec 15)

## Status and next steps
Done (Dec 16):
- App registered in the PharmaGuard Developer Space, deployed to `development`, installed on the demo site.
- Actions `who-runs-out-next`, `days-of-supply`, `find-transfer`, `check-policy` (all GET, `forge lint` clean).
- **Policy Verifier** (`verifier/`): reads the four policy pages; their Rules tables and PG-CC Appendix A decide
  what is blocked and which routes must use a temperature-controlled van (`vehicleChanges`, PG-CC §3.2), with
  citations ("PG-CC §3.2") and quoted text. Output contract:
  `src/shared/contracts/blocked-move.schema.json` (draft, needs data review).
- `find-transfer` and `approve-plan` plan with **the data module's LP solver** (`src/p3-data-solver/solver/transfer-solver.js`, Dec 17);
  the old spike planner (`spike/greedy-plan.js`) is kept only for reference and is no longer used.
- **Approval flow** (`approval/`, Dec 16): `approve-plan` (CREATE) approves a plan ID from `find-transfer`, refuses stale
  plans and blocked moves, saves the approval once in Forge storage and hands it to records. Map gets `approvePlanForResolver`.
- **MCP + skill** (Dec 16): `rovo:mcp` exposes the four read-only actions; `rovo:skill` `shortage-playbook` is linked
  to the agent; `app.rovo` metadata added. Judges' MCP steps in `launch/testing-instructions.md`.
- **Confluence policies** (Dec 16): the Verifier reads each policy page from Confluence by title (`verifier/policy-source.js`,
  `verifier/storage-format.js`), falls back to the bundled sample per policy, and every answer says which. Publish the
  samples with `npm run publish:policies` (see `scripts/publish-sample-policies.mjs`).
- **Review fixes for PR #6** (Dec 16): policy pages are read only from the trusted space (`PGPOL`, or `POLICY_SPACE_KEY`;
  development uses `PG`), and fail closed: a page missing a rule or with an unreadable number is not used, the answer
  starts with a warning, and `find-transfer` / `approve-plan` refuse to plan on unreadable rules.
- **Seeded network** (Dec 17): every action reads hospitals, stock and routes from the records module's seed in Forge storage
  (`network/network-source.js`, key `p4:network`), so Rovo, the solver and the map use the same numbers. Before the site
  is seeded it uses the built-in demo copy (`spike/demo-network.js`) and every answer says so in `networkSource`.
  Each installation has its own storage; the installation that didn't run the seed uses the same bundled seed data once
  the site's PGS project exists, and find-transfer reads approvals made from the other installation from the Jira
  tasks (`approval/approval-on-jira.js`), so both agents give the same answers (#82). The Seed button needs the map page
  (`jira:globalPage`) in the manifest; until then every site shows the built-in copy (same numbers).
- Jira-only approvals report the incident and tasks and explain a skipped Confluence brief. The app uses Jira issue APIs for those records, so the manifest omits the service-desk request scopes.

How the policy pages get in: `data/policies/*.md` is the source. `npm run build:policies` bundles it as the fallback
(a test fails if you forget); `npm run publish:policies` or the records module's seed puts it in Confluence, where hospitals edit it.
The app must also be installed in Confluence on the site (`forge install -p Confluence -s <site> -e development`).
Rovo then lists the agent twice under the same name, once per installation; that is platform behaviour, kept on
purpose (#82, note in `manifest.yml` above `rovo:agent`).

Next, in order:
1. Try the MCP server from an outside client once external MCP is switched on for the site (`mcp/README.md`)
2. Dec 21 gate: MCP testing instructions final, production install link
