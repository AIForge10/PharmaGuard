# rovo:mcp and rovo:skill (Rovo)

Both are manifest-only modules (Preview) that reuse the existing actions. No new scopes.

## MCP server `pharmaguard-mcp`
| Tool (action key) | What it returns |
| --- | --- |
| `who-runs-out-next` | Hospitals ranked by days of supply |
| `days-of-supply` | One hospital, or all |
| `check-policy` | Blocked/allowed moves with policy citations |
| `find-transfer` | A proposed, policy-checked transfer plan with its plan ID |

`approve-plan` is **not** an MCP tool, on purpose: approvals happen only inside Rovo, behind its confirmation card,
so an outside client can propose but never approve.

**Connecting an outside client** (Claude, Cursor, VS Code and other MCP clients):
- Server URL: `https://mcp.atlassian.com/forge/6269ff1d-b395-46c1-95bf-6dfcd83342f0` (the UUID in `app.id`).
- Sign-in is OAuth 2.1: the user picks a site where the app is installed, reviews the tools and approves.
- **External MCP is off by default.** A site or org admin turns it on in Atlassian Administration: **Apps → Sites →
  _your site_ → Connected apps → PharmaGuard → app details**, then switches on the tools to expose (per site).
  Atlassian's guide: https://support.atlassian.com/organization-administration/docs/configure-tools-for-an-external-mcp-server/
- Tools run with the signed-in user's own permissions on that site.

The tools also show up for custom agents in Rovo Studio.

## Skill `shortage-playbook`
`skills/shortage-playbook/SKILL.md` teaches an agent the loop: who runs out next → policy check with citations →
propose a plan → pharmacist approves → records. The PharmaGuard agent lists it in `skills`. It's open source
(Apache-2.0) for the MCP bonus. `tests/p2-rovo/skill-and-mcp.test.mjs` keeps its frontmatter within Forge's rules and
its tools in step with `manifest.yml`.

## app.rovo metadata
Required when an app has `rovo:mcp` or `rovo:skill`: `tag: pharma` (8 characters max; skills show as
`pharma-shortage-playbook`), a description (100 max) and keywords (50 characters combined).
