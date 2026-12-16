# Risks and cut order

| Risk | Early warning | What we do |
| --- | --- | --- |
| Looks like a separate app inside Jira | Testers don't notice Atlassian in the flow | Show the JSM incident, Confluence citation and Jira tasks on screen at each step |
| Judges doubt the numbers | "Where did 3.2 days come from?" | X-ray traces every number to solver inputs and policy sections |
| openFDA slow or rate-limited | Trigger takes more than a few seconds | Fall back to the cached snapshot automatically |
| Clinical safety concerns | Feedback asks if it decides treatment | Substitutes only from Confluence guidelines, pharmacist approves every change, no patient data |
| ~~Remote agent service goes down~~ | n/a | Removed: `rovo:agentConnector` is a no-go (Dec 14), no remote service |
| Judge site has no JSM | Seed can't create the JSM project | Fall back to a Jira project |
| Commercial tools exist | Testers compare us | Pitch agents, citations, Atlassian workflow |
| Marketplace submission stalls | Form asks for privacy policy/support contact | Identity verification by Dec 14; listing, privacy policy, support page drafted by Dec 16 |
| Bonus extras eat core time | Dec 16 gate at risk | Pause Teamwork Graph panel first |
| Replay data thin | Oct 2024 IV fluid records have gaps | Switch drill to Hurricane Maria (Sept 2017), decided by Dec 13 |
| Judges ask what's new | "What existed before Codegeist?" | Write-up separates Backfill data from work after Oct 27 |
| Teamwork Graph panel empty | Not org admin / scope / rate limit | Testing instructions; empty shows a notice and retries with backoff |

## Cut order (first to go)
1. Supplier escalation drafts
2. Transfer arc polish
3. ~~JSM assignment via `rovo:agentConnector`~~ (already cut: no-go Dec 14)
4. Teamwork Graph panel
5. Free scrubbing on the Time Machine (one preset replay always stays)

**Never cut:** the map, FDA alert → JSM incident, policy check, solver, approval into Jira tasks, Rovo agent, seed button, `rovo:mcp` tools, Marketplace submission.
