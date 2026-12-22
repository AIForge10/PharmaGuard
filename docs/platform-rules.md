# Platform rules we build around

Checked against Atlassian docs and the official rules in December 2026 (see the PDF's Sources).

1. **Develop on a Forge demo site** (`forge site provision`): free developer sites lack Rovo chat. Each of all four areas gets one for 90 days. Judges test on the same kind of site.
2. **Ship `rovo:agent` and `action` modules first**: they secure Best Agents with no external server.
3. **No backend API to run a Rovo agent.** The map opens chat with `rovo.open()`; background steps are our own Forge functions.
4. **Rovo's confirmation card is the approval step**; the map's Approve button calls the same function.
5. **openFDA needs a free API key** (120,000 requests/day). Encrypted Forge variable, `api.fda.gov` egress with `inScopeEUD: false`, refreshed on a schedule into Forge storage, never per click.
6. **Forge Realtime is GA**: pushes each agent event to the open map.
7. **Host the map in `jira:globalPage` or `global:fullPage` (Preview)**; `jira:fullPage` is removed. Bundle R3F and models inside the app.
8. **`rovo:agentConnector`** needs a service hosted through Feb 3, 2027. **No-go, decided Dec 14** (`src/p2-rovo/agent-connector/README.md`).
9. **`rovo:mcp` + `rovo:skill`**: up to 50 action keys; outside MCP clients need an admin to turn on external MCP (testing instructions must say so). Publish SKILL.md open source.
10. **`requestTeamworkGraph()` (Preview)** runs as the user, needs `read:graph` scopes per object type, install needs an org admin; empty results may mean missing scope or rate limit, so treat empty as unknown and retry. No raw Cypher.
11. **Lock scopes by Dec 16**: a scope change is a new major version and re-enters Marketplace approval.
12. **Keep each Rovo action under ~10 s**: read solver inputs and FDA data from Forge storage.
13. **Healthcare teams can use Rovo** (HIPAA offering exists).
