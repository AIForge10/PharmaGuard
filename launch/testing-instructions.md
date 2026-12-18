# Testing instructions for judges (P2 + P4)
TODO. Must cover:
- Install from the sharing link onto a Forge demo site **as an org admin** (Teamwork Graph scopes need it), in **both Jira and Confluence** (P2 section below)
- Seed demo hospital network → Trigger shortage → guided tour
- Settings off by default
- Trying the MCP tools: turning on external MCP for the app; using them in Rovo Studio (P2 section below)
- The Teamwork Graph panel
- The app works without Rovo chat via the map's own buttons

## Install in both Jira and Confluence (P2, draft)
PharmaGuard needs **two installations on the same site**: Jira (the map, incidents and transfer tasks) and Confluence
(the hospital's policy pages the Rovo agent checks). With only the Jira installation, the agent cannot read Confluence
and falls back to the bundled sample policies. Policy checks report which source they used.

1. **Install it in Jira, then in Confluence**, from the sharing link (pick each app in turn), on the same site.
2. **In Jira, run Seed demo hospital network** from the PharmaGuard map. Wait for it to finish publishing the policy
   pages to Confluence and setting up the shortage project.
3. **Open Rovo from Jira.** If two "PharmaGuard" agents appear, use the one from the Jira installation for the whole
   flow (ask → find a transfer → approve). Each installation has its own seed data and saved approvals.
4. **Check it reads your Confluence pages.** Ask "What do our policies block?" The answer should say the policies were
   read from Confluence and list one blocked move: Hillcrest Regional → Riverside Medical Center (PG-CC §3.2).

## MCP tools (P2)
PharmaGuard exposes four **read-only** tools through `rovo:mcp` (Preview), so any MCP client can ask the same questions
as the Rovo agent:

| Tool | What it returns |
| --- | --- |
| `who-runs-out-next` | Hospitals ranked by days of supply, red below the 3-day safety stock |
| `days-of-supply` | Days of supply for one hospital, or all of them |
| `check-policy` | Whether a move is allowed, with the policy section and quote that blocks it |
| `find-transfer` | A proposed, policy-checked transfer plan in whole cases, with its plan ID |

`approve-plan` is **not** an MCP tool, on purpose: an outside client can propose a plan but never approve one.
Approvals happen only in Rovo chat, behind Rovo's confirmation card.

**Before you start:** PharmaGuard is installed in Jira and Confluence on your site (see above). Seeding is optional
here: before the seed, the tools answer from the built-in demo network (same numbers) and say so in `networkSource`.

1. **Turn on external MCP (organization admin, one time per site).** External MCP is off by default.
   1. Open [Atlassian Administration](https://admin.atlassian.com) and pick your organization.
   2. Go to **Apps → Sites → _your site_ → Connected apps**.
   3. Find **PharmaGuard**, and under **Actions** select **View app details**.
   4. On the **Tools selection** tab, tick all four tools.

   Atlassian's guide: [Configure tools for an external MCP server](https://support.atlassian.com/organization-administration/docs/configure-tools-for-an-external-mcp-server/).
2. **Connect your MCP client.** Add a remote MCP server with this URL:

   ```
   https://mcp.atlassian.com/forge/6269ff1d-b395-46c1-95bf-6dfcd83342f0
   ```

   Atlassian's sign-in (OAuth 2.1) opens: pick your site, review the tools and approve. Tools run with your own
   permissions on that site.
3. **Ask these four questions** and check the answers (numbers are for the seeded network or the built-in demo
   network, which are the same):

   | Ask | Tool | Expected answer |
   | --- | --- | --- |
   | "Which hospital runs out next?" | `who-runs-out-next` | Northside General first, 1.5 days of supply, below the 3-day safety stock. Two hospitals are red (Northside General and Riverside Medical Center). |
   | "How many days of supply does Riverside have?" | `days-of-supply` | Riverside Medical Center: 90 units, 60 a day, 1.5 days, red. |
   | "Can Hillcrest Regional send stock to Riverside Medical Center?" | `check-policy` | Not allowed: a 4-hour standard-courier trip, and room-temperature products may use the courier only up to 2 hours (**PG-CC §3.2**), with the quoted policy text. |
   | "Propose a transfer plan." | `find-transfer` | A plan `TP-…`, not yet approved: 84 units (7 cases) Lakeview → Northside, 36 units (3 cases) Eastbrook → Northside, 96 units (8 cases) Eastbrook → Riverside. It skips Hillcrest → Riverside because PG-CC §3.2 blocks it. |

   Each answer names its sources: `networkSource` (seeded or built-in network) and, for policy checks,
   `policySources` (your Confluence pages, or the bundled samples if Confluence can't be read).
4. **Check that approval stays in Rovo.** Ask the client to approve the plan. It can't: no tool does that. To approve,
   ask the PharmaGuard agent in Rovo chat ("Approve plan TP-…") and confirm on the card. That creates the Jira tasks,
   the JSM incident and the Confluence brief.
5. **Optional, in Rovo Studio:** the same four tools are available to custom agents. The PharmaGuard agent uses the open
   source `shortage-playbook` skill (`skills/shortage-playbook/SKILL.md`), which teaches the loop: who runs out next →
   policy check with citations → proposed plan → pharmacist approval.
