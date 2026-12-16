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
- [ ] Actions (2): `who-runs-out-next` and `days-of-supply` done on spike data; `find-transfer`, `check-policy`, `approve-plan` to do
- [ ] Approval flow (1)
- [ ] Policy Verifier with citations (1.5)
- [ ] rovo:mcp tools (0.5)
- [ ] rovo:skill and SKILL.md (0.5)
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

## Status and next steps (branch `p2/app-setup`)
Done: manifest with the agent, two GET actions and every planned scope (validated offline with Forge's validator);
action tests (`npm test`, 4 passing); app registered in the PharmaGuard Developer Space, `app.id` set, `forge lint`
clean, deployed to `development` (Dec 16).

Next, in order:
1. ~~`forge login` → `forge register` → `forge deploy`~~ done; `forge install -e development` on the demo site (`forge site provision` if needed)
2. In Rovo chat on the demo site, ask the agent "Which hospital runs out next?": this is the Dec 13 "one Rovo action runs" check
3. Invite P1, P3, P4 to the PharmaGuard Developer Space (developer.atlassian.com/console). CLI 16 dropped `forge contributors`; see `docs/forge-setup.md`
4. ~~Draft the four sample policies~~ done; tell P4 they're ready (see `data/policies/README.md`)
5. ~~Decide `rovo:agentConnector`~~ no-go, recorded in `agent-connector/README.md`
6. Confirm the scope list with P4 (Teamwork Graph) and P1 (`read:chat:rovo` for `rovo.open()`) before the Dec 16 lock
