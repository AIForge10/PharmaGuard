# P2 · Rovo agents

Owns: app setup, `manifest.yml` scopes and install link, the Rovo agent, actions, approval flow, Policy Verifier,
`rovo:mcp`, `rovo:skill` + SKILL.md, `rovo:agentConnector` decision (no-go), sample Confluence policies. Branch prefix: `p2/`.

| Folder / file | What goes there |
| --- | --- |
| `agent/` | Notes; the prompt itself is inline in `manifest.yml` |
| `actions/` | One file per Rovo action (keep each under ~10 s, read from storage) |
| `approval/` | approve-plan: confirmation card + map button, calls P4 writers |
| `verifier/` | Policy & Evidence Verifier with citations |
| `mcp/` | rovo:mcp notes |
| `agent-connector/` | Dec 14 test + decision |
| `spike/` | SPIKE-ONLY synthetic network + temporary days-of-supply view; delete when P4's seed and P3's model land |
| `safety.js` | Synthetic / safety notice every answer carries |
| `/skills/shortage-playbook/` | Open-source SKILL.md |
| `/data/policies/` | Sample hospital policies (Markdown → Confluence pages via P4's seed) |
| `/tests/p2-rovo/` | Tests |

## Tasks (days)
- [ ] App setup, scopes, install link (0.75)
- [x] Rovo agent (1): `pharmaguard-agent` with safety-line prompt (first version)
- [x] Actions (2): `who-runs-out-next`, `days-of-supply`, `find-transfer`, `check-policy`, `approve-plan`
- [ ] Approval flow (1): approval saved, policy-checked, behind Rovo's confirmation card (`approval/`); Jira/JSM/Confluence records wait on P4
- [x] Policy Verifier with citations (1.5): reads the Confluence policy pages, falls back to the bundled samples per policy
- [x] rovo:mcp tools (0.5): `pharmaguard-mcp` with 4 read-only tools (`mcp/README.md`)
- [x] rovo:skill and SKILL.md (0.5): `shortage-playbook`, linked to the agent
- [x] rovo:agentConnector decision: **no-go** (Dec 14); its 1 day moves to the Verifier and approval flow
- [x] Sample Confluence policies (1): four drafts in `data/policies/`, handed to P4
- [ ] Testing own part (0.5)

## Gates
- **Dec 13:** app created with all planned scopes, teammates invited to the Developer Space; one Rovo action runs on a demo site; policy pages drafted
- **Dec 16:** agent answers "who runs out next?"; Verifier cites sections; approval calls P4's writers; **scopes locked**
- **Dec 18:** rovo:mcp + rovo:skill
- **Dec 21:** MCP testing instructions, production install link

## Hand-offs
- In: Teamwork Graph scopes from P4 (Dec 13); writer functions from P4 (Dec 15)
- Out: policy pages to P4 (Dec 14); approve function to P1 (Dec 15)

## Status and next steps (branch `p2/satyabrata-confluence-policies`)
Done (Dec 16):
- App registered in the PharmaGuard Developer Space, deployed to `development`, installed on the demo site.
- Actions `who-runs-out-next`, `days-of-supply`, `find-transfer`, `check-policy` (all GET, `forge lint` clean).
- **Policy Verifier** (`verifier/`): reads the four policy pages; their Rules tables and PG-CC Appendix A decide
  what is blocked, with citations ("PG-CC §3.2") and quoted text. Output contract:
  `src/shared/contracts/blocked-move.schema.json` (draft, needs P3 review).
- `find-transfer` uses a **spike planner** (`spike/greedy-plan.js`) until P3's LP solver lands; same inputs.
- **Approval flow** (`approval/`, Dec 16): `approve-plan` (CREATE) approves a plan ID from `find-transfer`, refuses stale
  plans and blocked moves, saves the approval once in Forge storage and hands it to P4. P1 gets `approvePlanForResolver`.
- **MCP + skill** (Dec 16): `rovo:mcp` exposes the four read-only actions; `rovo:skill` `shortage-playbook` is linked
  to the agent; `app.rovo` metadata added. Judges' MCP steps in `launch/testing-instructions.md`.
- **Confluence policies** (Dec 16): the Verifier reads each policy page from Confluence by title (`verifier/policy-source.js`,
  `verifier/storage-format.js`), falls back to the bundled sample per policy, and every answer says which. Publish the
  samples with `npm run publish:policies` (see `scripts/publish-sample-policies.mjs`).
- **Review fixes for PR #6** (Dec 16): policy pages are read only from the trusted space (`PGPOL`, or `POLICY_SPACE_KEY`;
  development uses `PG`), and fail closed: a page missing a rule or with an unreadable number is not used, the answer
  starts with a warning, and `find-transfer` / `approve-plan` refuse to plan on unreadable rules.
- 57 tests (`npm test`, P2 + P4).

How the policy pages get in: `data/policies/*.md` is the source. `npm run build:policies` bundles it as the fallback
(a test fails if you forget); `npm run publish:policies` or P4's seed puts it in Confluence, where hospitals edit it.
The app must also be installed in Confluence on the site (`forge install -p Confluence -s <site> -e development`).

Next, in order:
1. Invite P1, P3, P4 to the PharmaGuard Developer Space (developer.atlassian.com/console); see `docs/forge-setup.md`
2. P3 reviews `blocked-move.schema.json`; swap the spike planner for P3's solver when it exists
3. Connect P4's `recordApprovedPlan` in `approval/record-writers.js` once it exists (was due Dec 15)
4. Try the MCP server from an outside client once external MCP is switched on for the site (`mcp/README.md`)
5. Friendlier `source` labels in answers (they show file paths today)
