# Testing instructions for judges (P2 + P4)
TODO. Must cover:
- Install from the sharing link onto a Forge demo site **as an org admin** (Teamwork Graph scopes need it)
- Seed demo hospital network → Trigger shortage → guided tour
- Settings off by default
- Trying the MCP tools: turning on external MCP for the app; using them in Rovo Studio (P2 section below)
- The Teamwork Graph panel
- The app works without Rovo chat via the map's own buttons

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
