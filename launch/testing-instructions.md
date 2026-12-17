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

## MCP tools (P2, draft)
PharmaGuard exposes four read-only tools through `rovo:mcp`: `who-runs-out-next`, `days-of-supply`, `check-policy`,
`find-transfer`. Approving a plan stays inside Rovo chat, behind Rovo's confirmation card.

1. **Turn on external MCP (site or org admin, one time).** In Atlassian Administration go to **Apps → Sites → your
   site → Connected apps → PharmaGuard**, open the app details and switch on the four tools. External MCP is off by
   default.
2. **Connect a client.** In any MCP client (for example Claude or VS Code), add a remote MCP server with the URL
   `https://mcp.atlassian.com/forge/6269ff1d-b395-46c1-95bf-6dfcd83342f0`, sign in, pick your site and approve.
3. **Try it.** Ask: "Which hospital runs out next?", then "Can Hillcrest Regional send stock to Riverside Medical
   Center?" (blocked, PG-CC §3.2), then "Propose a transfer plan".
4. **In Rovo Studio** the same tools are available to custom agents, and the PharmaGuard agent uses the
   `shortage-playbook` skill.
