# P2 · Rovo agents

Owns: app setup, `manifest.yml` scopes and install link, the Rovo agent, actions, approval flow, Policy Verifier,
`rovo:mcp`, `rovo:skill` + SKILL.md, `rovo:agentConnector` test, sample Confluence policies. Branch prefix: `p2/`.

| Folder / file | What goes there |
| --- | --- |
| `agent/prompt.md` | Agent prompt |
| `actions/` | One file per Rovo action (keep each under ~10 s, read from storage) |
| `approval/` | approve-plan: confirmation card + map button, calls P4 writers |
| `verifier/` | Policy & Evidence Verifier with citations |
| `mcp/` | rovo:mcp notes |
| `agent-connector/` | Dec 14 test + decision |
| `/skills/shortage-playbook/` | Open-source SKILL.md |
| `/data/policies/` | Sample hospital policies (Markdown → Confluence pages via P4's seed) |
| `/tests/p2-rovo/` | Tests |

## Tasks (days)
- [ ] App setup, scopes, install link (0.75)
- [ ] Rovo agent (1)
- [ ] Actions (2)
- [ ] Approval flow (1)
- [ ] Policy Verifier with citations (1.5)
- [ ] rovo:mcp tools (0.5)
- [ ] rovo:skill and SKILL.md (0.5)
- [ ] rovo:agentConnector test (1)
- [ ] Sample Confluence policies (1)
- [ ] Testing own part (0.5)

## Gates
- **Dec 13:** app created with all planned scopes, teammates added as Forge contributors; one Rovo action runs on a demo site; policy pages drafted
- **Dec 16:** agent answers "who runs out next?"; Verifier cites sections; approval calls P4's writers; **scopes locked**
- **Dec 18:** rovo:mcp + rovo:skill (+ JSM assignment if Dec 14 passed)
- **Dec 21:** MCP testing instructions, production install link

## Hand-offs
- In: Teamwork Graph scopes from P4 (Dec 13); writer functions from P4 (Dec 15)
- Out: policy pages to P4 (Dec 14); approve function to P1 (Dec 15)
