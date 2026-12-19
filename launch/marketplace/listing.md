# Marketplace listing (P4)

Draft for the Marketplace partner portal: **Publish a new app → Forge → PharmaGuard**. Field limits are Atlassian's.
Items marked **[TEAM]** need a decision or a real value before submitting.

Rules we follow: the name doesn't start with an Atlassian product name or include "Atlassian"; every screenshot shows
the app inside Jira or Confluence and has a caption; exactly three highlights; no third-party logos.

## Basics

| Field | Value |
| --- | --- |
| App name | **PharmaGuard** |
| Hosting / framework | Cloud · Forge |
| Payment model | Free |
| Atlassian apps | Jira (Jira Service Management and Confluence used for records and policy pages; Rovo for the agent) |
| Categories **[TEAM: pick the exact option names in the form]** | IT & helpdesk · Workflow & automation · Project management |
| Keywords | drug shortage, pharmacy, hospital, supply chain, incident management, Rovo agent, transfer planning |
| Languages | English |
| Partner / vendor | PharmaGuard team (partner account: P2, who owns the PharmaGuard Developer Space and the app) |
| Privacy policy URL | https://gist.github.com/Satyabratadas/2aef34be054537aa619b1d444ac45e24 |
| Support URL / email | satyabratadas996@gmail.com (see `support.md`) |
| Documentation URL | **[TEAM: public link to the README / testing instructions]** |

## Tagline (max 130 characters)

> Turn a national drug shortage into a policy-checked transfer plan your pharmacists approve, tracked in Jira Service Management.

(127 characters)

## Summary (max 250 characters, shown in search results)

> PharmaGuard spots which hospitals in your network run out first, checks every proposed stock transfer against your own Confluence policies with citations, and turns the approved plan into a JSM incident, linked Jira tasks and a Confluence brief.

(245 characters)

## Highlights (exactly 3; image 1840×900, caption max 220 characters)

### 1. See who runs out first
**Text:** When a drug goes into shortage, PharmaGuard ranks every hospital in your network by days of supply and opens a
shortage incident in Jira Service Management, so the response starts in one place.
**Screenshot:** the 3D command map with red and amber supply rings, next to the PGS incident.
**Caption:** The command map shows days of supply for each hospital; the shortage incident opens in Jira Service Management with the numbers behind it.

### 2. Every move checked against your policy
**Text:** The PharmaGuard Rovo agent proposes transfers in whole cases, never takes a donor below safety stock, and blocks
any move your Confluence policy forbids, quoting the exact section.
**Screenshot:** Rovo chat showing a plan, and Hillcrest → Riverside allowed only by temperature-controlled van, citing PG-CC §3.2.
**Caption:** Ask Rovo for a transfer plan. Blocked moves cite the policy section that blocks them, such as a cold-chain limit.

### 3. A pharmacist approves, the work lands in Jira
**Text:** Approve in Rovo's confirmation card or on the map. PharmaGuard creates one linked Jira task per transfer for the
donating and receiving pharmacists and, where Confluence is connected, writes an incident brief for the audit trail.
**Screenshot:** the PGS incident with linked transfer tasks, and the Confluence incident brief.
**Caption:** After approval, each transfer becomes a Jira task linked to the incident, and a Confluence brief records who approved what and why.

## More details (max 1000 characters)

> Drug shortages hit every hospital in a network at once, but stock levels, transfer rules and approvals live in different places. PharmaGuard brings them together in Jira, Jira Service Management, Confluence and Rovo.
>
> - Days of supply per hospital, lowest first
> - A Rovo agent that proposes transfers and checks them against your Confluence policy pages, with citations
> - Pharmacist approval through Rovo's confirmation card or the map
> - JSM shortage incident, linked Jira transfer tasks and a Confluence incident brief, written for you
> - Read-only MCP tools so your other AI tools can ask "who runs out next?"
>
> PharmaGuard supports operations only. It never makes clinical decisions, suggests substitutes only from your own guidelines, and a pharmacist approves every change. This version ships with a synthetic sample hospital network and sample policies that a "Seed demo hospital network" button sets up on your site. No patient data is used.

(946 characters; recount after edits)

## Long description (for the Overview tab)

**The problem.** When a drug goes into national shortage, each hospital in a network finds out on its own. Sharing stock
means phone calls, spreadsheets and guesswork, and it is hard to show afterwards who approved which move and why.

**What PharmaGuard does.**
1. **Shortage incident.** A shortage on the formulary opens one incident in Jira Service Management with the
   days-of-supply table for every hospital.
2. **Policy-checked plan.** The PharmaGuard Rovo agent proposes transfers that bring hospitals back to safety stock. It
   moves whole cases, never takes a donor below its own safety stock, and refuses any route your policy blocks, such
   as a room-temperature drug on a courier without temperature control for too long. Every block cites the Confluence
   section behind it.
3. **Pharmacist approval.** Approval happens behind Rovo's confirmation card or the map's Approve button. A plan that
   changed since it was reviewed can't be approved.
4. **Records written for you.** One Jira task per transfer, linked to the incident, with route, timing and space for
   lot numbers; a comment on the incident; and a Confluence incident brief comparing "do nothing" with the plan.

**Built for trust.** PharmaGuard runs on Atlassian Forge. Its data stays in Forge storage and your own Jira and
Confluence. It calls one outside service, the public openFDA drug-shortage feed, and sends it no customer data.

**Safety line.** Operations support only. No clinical decisions, no patient data, substitutes only from your own
guidelines, and a pharmacist approves every change.

**[TEAM: Getting started — pending release verification.]** The current manifest disables the Jira command map. Before publishing the map, approval, screenshot and setup claims in this listing, enable the page in the release build and verify the following flow on a fresh installation.

**Proposed instructions after verification.** Install, open **Apps → PharmaGuard** in Jira, click **Seed demo hospital network**, then
**Trigger shortage** and follow the guided tour. The seed creates a shortage project (PGS) in Jira Service Management
and, when PharmaGuard can reach Confluence on your site, a sample policy space (PGPOL). The hospital network and
policies are synthetic samples.

**Jira and Confluence.** This listing installs PharmaGuard in Jira. Everything in Jira works on its own: shortage
incidents, policy-checked plans using PharmaGuard's built-in sample policies, approval and linked transfer tasks.
Reading your own Confluence policy pages and writing Confluence incident briefs also need PharmaGuard in Confluence on
the same site. **[TEAM: confirm how a Marketplace customer adds that, or keep this sentence as is.]**

## Release notes (version 1.0.0)

> First release: seed a sample hospital network, open shortage incidents in Jira Service Management, policy-checked transfer plans from the PharmaGuard Rovo agent, pharmacist approval, linked Jira transfer tasks and Confluence incident briefs. Read-only MCP tools.

## Screenshot list (capture on the frozen build, Dec 18)

| # | What | Where |
| --- | --- | --- |
| 1 | Command map with rings | Jira → Apps → PharmaGuard |
| 2 | Shortage incident PGS-1 with days-of-supply table | Jira Service Management |
| 3 | Rovo plan with the PG-CC §3.2 van rule | Rovo chat, PharmaGuard agent |
| 4 | Rovo confirmation card for approve-plan | Rovo chat |
| 5 | Incident with linked transfer tasks | Jira |
| 6 | Confluence incident brief | Confluence, PGPOL space |
| 7 | Policy page with the "Sample policy" banner | Confluence, PGPOL space |

## Before submitting

> **On hold: don't submit until the team decides (#42).** The developer console says an app submitted for a
> Marketplace listing can no longer be shared through its installation link, and the judges install PharmaGuard from
> that link. The partner account is P2's, which owns the PharmaGuard Developer Space and the app.

- [ ] Partner verification complete on the partner account linked to the app's Developer Space (business entity question)
- [ ] App deployed to production and **sharing/distribution enabled** for the production app
- [x] Privacy policy at a **public** URL: https://gist.github.com/Satyabratadas/2aef34be054537aa619b1d444ac45e24
      (a gist on P2's GitHub account; keep it in step with `privacy-policy.md`)
- [x] Support contact that someone actually reads until Feb 3, 2027: satyabratadas996@gmail.com
- [ ] Security questionnaire answered (`security-questionnaire.md`), including the open items flagged there
- [ ] Install notes say what works on a Jira-only install (see "Jira and Confluence" above)
- [ ] Verify the Jira Apps entry, seed, Trigger shortage and map approval on the release build before publishing the corresponding copy and screenshots.
- [ ] Save the review ticket link for the Devpost form
