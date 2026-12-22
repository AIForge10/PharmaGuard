# PharmaGuard — Devpost submission checklist

Draft owner: data (Saswata). Final sign-off: full team.
Submission deadline: Dec 21 2026 (one day before the Dec 22 12:00 PM PT deadline).

> **Project Story** (the seven "Inspiration → What's next" sections you paste into Devpost's long box) lives in **[`project-story.md`](./project-story.md)**. This file holds everything else the Devpost form asks for.

---

## Category and bonus prizes

- **Category:** Apps for Specialized Industries (healthcare)
- **Bonus prizes claimed (tick all four):**
  - Best Agents *(main target)*
  - Best app with Atlassian MCP
  - Best apps with Teamwork Graph integration
  - Best Marketplace published app

### Evidence for each bonus

- **Best Agents:** the Rovo agent `pharmaguard-agent`, its actions (`who-runs-out-next`, `days-of-supply`, `find-transfer`, `check-policy`, `approve-plan`, `fda-shortage-status`, `open-shortage-incident`), and the `shortage-playbook` `rovo:skill`. All declared in `manifest.yml`.
- **Best app with Atlassian MCP:** four read-only MCP tools (`who-runs-out-next`, `days-of-supply`, `check-policy`, `find-transfer`) exposed via `rovo:mcp`. `approve-plan` and `open-shortage-incident` deliberately stay inside Rovo, behind its confirmation card. Open-source `SKILL.md` at `skills/shortage-playbook/`. Testing instructions for external MCP clients in `launch/testing-instructions.md` (section "MCP tools").
- **Best apps with Teamwork Graph integration:** Teamwork Graph panel on each shortage incident (`src/p2-rovo/teamwork-graph/`), using `requestTeamworkGraph()` (Preview). Lists linked Jira work items filtered to what the viewer can see, with a fallback to Jira's own links when the graph is busy. Scopes: `read:graph:issue:jira`, `read:graph:project:jira`.
- **Best Marketplace published app:** https://marketplace.atlassian.com/apps/1787142714, submitted and awaiting Atlassian's approval (saving the listing turned off the original app's install link, so judges install PharmaGuard Judges instead). Listing text, privacy policy, support page and security answers are in `launch/marketplace/`.

---

## Short pitch (one-liner)

> A Forge + Rovo app that turns an FDA drug shortage into a policy-checked, solver-optimised transfer plan inside Jira Service Management, Jira and Confluence. Pharmacist approves, records land in Atlassian.

Tighter alternative (<150 chars):

> Drug-shortage operations for multi-hospital pharmacy teams, built on Forge and Rovo. Policy citations and a deterministic solver, not LLM arithmetic.

---

## Built-with tags

Add each one as a separate tag in Devpost's tag field:

```
atlassian-forge
rovo
jira-service-management
jira
confluence
forge-realtime
openfda
javascript-lp-solver
node.js
react
react-three-fiber
internet-archive
apache-2.0
```

---

## Team members

Add each by Devpost handle or Atlassian email:

- Abi — 3D map
- Satyabrata — Rovo agents, MCP, Teamwork Graph panel
- Riddhi (kobe) — Records, Marketplace, video narration
- Saswata (SD170) — Data and solver (Scout, LP, X-ray backend, Devpost draft)

---

## Submission links

- **Try it (install link):** [Install PharmaGuard Judges](https://developer.atlassian.com/console/install/5ce02ccf-4986-41df-9ddf-f524bb9a6ed9?signature=AYABeFlvP16lgf0MYRgdbnMRxbQAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBar9IN%2BIoTpHEDQZ66KcZZAAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDL2WMWWr7RyDeJ%2BkkAIBEIA73WduRQ7qczqypsXlU%2FXe1w%2BsWXx%2BcrVPKtaeshDB%2FIiM%2BcfQmpG7hjC%2FQZVmLKHL2xWapQTzeu%2F%2FiyUAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgFXJ1cWDi2LV02Koq5EkvsMAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMIy58d9lSUNrnC%2BVDAgEQgDun1ZbhegfKxLI2SQMUXIG5oU5swZd%2B9DwBHnuuS1jBRUS%2BY%2Ff17U%2BMPYOigTcSdDpFJB%2BD14KuviVLYgAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEARRtOO4ElymIjkQs%2FoumbwYAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAwKLqcEFTZvRGIAsIcCARCAO0UNBZ4x8PHMO44NJXHxtV1E045diSbgXYNU%2FyiHTAw8yOCP2TJFuHdbg8HBw7hJtR1hTya0pW%2FCG5yaAgAAAAAMAAAQAAAAAAAAAAAAAAAAADrW9%2FKYUnmJXIkE28o95P7%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADKABnVEiPnSQzVBa1gUUFryp%2F2q9IlGwVQYqOhEOi5IjMYZIW9ze0pTdm1GN31fW6kLuj8Pr27iccpNKmypD8wrA2k%3D&product=confluence&product=jira) (Jira and Confluence, same site)
- **Devpost entry:** https://devpost.com/software/pharmaguard-a9hxbf
- **Marketplace listing:** https://marketplace.atlassian.com/apps/1787142714 (submitted, awaiting Atlassian's approval)
- **Demo video (≤5 min, YouTube):** https://youtu.be/x_zTx4f8rk4
- **GitHub repository:** <https://github.com/AIForge10/PharmaGuard>
- **Testing instructions:** [`launch/testing-instructions.md`](../testing-instructions.md)
- **Submission checklist:** [`launch/submission-checklist.md`](../submission-checklist.md)

---

## Safety and provenance disclaimer

Paste at the bottom (or top) of the Devpost Project Story:

> PharmaGuard supports operations only. It never makes clinical decisions, suggests substitutes only from the hospital's own Confluence guidelines, and a pharmacist approves every change. The hospital network, stock levels, transfer rules and substitution guidelines are synthetic and labelled on screen. FDA records (live and archived) are real and sourced from openFDA and Internet Archive captures of FDA shortage pages. Manufacturer names from FDA records display as Supplier A, B, C. PharmaGuard is licensed under Apache 2.0 and credits Backfill (Apache 2.0) in `NOTICE`.

---

## Credits and attribution

Built by Abi, Satyabrata, Riddhi (kobe) and Saswata.

PharmaGuard is licensed under the Apache License 2.0. It credits [Backfill](https://github.com/AIForge10/Backfill) (Apache 2.0) in `NOTICE` and `data/backfill-archive/NOTICE.txt`. Everything else in PharmaGuard was built after Oct 27 2026 in a new Forge-based repo, per the Codegeist 2026 rules on reusing earlier open-source work.
