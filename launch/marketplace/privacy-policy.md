# PharmaGuard Privacy Policy

**Effective date:** [TEAM: date of publishing] · **App:** PharmaGuard (Atlassian Forge app for Jira, Jira Service
Management, Confluence and Rovo) · **Provided by:** [TEAM: partner name], contact [TEAM: privacy email]

> Publish this at a public URL and put that URL in the Marketplace listing. Every **[TEAM]** item needs a real value.

## 1. Summary

PharmaGuard runs entirely on Atlassian's Forge platform. It stores its data in Forge storage and in your own Jira and
Confluence site. We, the people who build PharmaGuard, do not receive, copy or store your data on servers of our own.
The only outside service PharmaGuard calls is the public openFDA drug-shortage feed, and it sends no data from your
site to it.

PharmaGuard is an operations tool. It is not built to handle patient data and does not ask for any. Please don't enter
patient information into it.

## 2. What data PharmaGuard uses

| Data | Where it comes from | Where it is kept | Why |
| --- | --- | --- | --- |
| Hospital network, stock levels and daily use | The "Seed demo hospital network" button (synthetic sample data) | Forge storage for your installation | To compute days of supply and propose transfers |
| Policy pages | Created by the seed in your Confluence (space PGPOL), editable by you, when PharmaGuard is installed in Confluence | Your Confluence | So the agent can check transfers and cite your policy |
| Approval records: plan ID, transfers, the approving user's Atlassian account ID, time and channel | Created when a user approves a plan | Forge storage for your installation | Audit trail and to prevent double approval |
| Shortage incidents, transfer tasks, comments, incident briefs | Created by PharmaGuard after a shortage or an approval (briefs only when PharmaGuard is installed in Confluence) | Your Jira Service Management, Jira and Confluence | So your team can work and audit the response |
| Seed progress and IDs of what PharmaGuard created | Created by the app | Forge storage for your installation | So the seed can be re-run safely |
| Drug-shortage records | Public openFDA API (api.fda.gov) | Forge storage for your installation | To detect shortages on your formulary |

PharmaGuard refers to people only by their Atlassian account ID (for example, the approver and the project lead). It
does not collect names, email addresses, passwords or API tokens.

## 3. Who processes the data

- **Atlassian** hosts and runs PharmaGuard (Forge) and stores its data (Forge storage, Jira, Confluence). Atlassian's
  own privacy policy applies: https://www.atlassian.com/legal/privacy-policy
- **Rovo.** When you chat with the PharmaGuard agent, the conversation and the data its actions return are processed by
  Atlassian's Rovo service under Atlassian's terms.
- **openFDA (U.S. Food and Drug Administration).** PharmaGuard requests public drug-shortage records from api.fda.gov.
  The request contains no data from your site; it carries only PharmaGuard's own openFDA API key.
- **MCP clients you choose.** PharmaGuard offers read-only MCP tools. They are off for outside clients until a site
  admin turns them on. If you connect another AI tool, data those tools return goes to that tool under its own terms.

We do not sell data, use it for advertising, or share it with anyone else.

## 4. Where data is stored

Data PharmaGuard stores is kept in Forge-hosted storage and your Atlassian site, in the locations Atlassian uses for
your site. Forge-hosted storage supports Atlassian's data residency. If PharmaGuard is installed in both Jira and
Confluence, each installation has its own Forge storage.

## 5. How long data is kept

- Data in your Jira and Confluence (incidents, tasks, comments, pages) stays until you delete it, like any other
  content on your site.
- Data in Forge storage stays while PharmaGuard is installed. When you uninstall the app, Atlassian keeps Forge-hosted
  storage for 28 days so it can be recovered on request, then deletes it.

## 6. Your choices and rights

- Delete PharmaGuard's records in Jira and Confluence at any time, like any other content.
- Uninstall PharmaGuard to start deletion of its Forge storage (section 5).
- To ask about, access or delete data, contact us at [TEAM: privacy email]. We will respond within 30 days.
  Approval records in Forge storage contain the approver’s Atlassian account ID. PharmaGuard currently has no automated process to erase that ID when an account closes.

**[TEAM: Before publishing, implement and verify personal data reporting and erasure for stored approval records. Update this section to describe the verified process.]**

## 7. Security

PharmaGuard uses only the Atlassian permissions it needs, keeps its openFDA key in Forge's encrypted variable
storage, and never asks for your Atlassian credentials. Report security issues to [TEAM: security email].

## 8. Children

PharmaGuard is a workplace tool and is not directed at children.

## 9. Changes

We will update this page if PharmaGuard starts handling data differently, and change the effective date above.

## 10. Contact

[TEAM: partner name] · [TEAM: privacy email]
