# Security questionnaires and Privacy & Security tab (P4)

Draft answers for the three forms Marketplace asks for, checked against the code on Dec 17. Signals in brackets are
Atlassian's: (fail) blocks the listing, (warning) is reviewed, (info) is informational.

## ⚠️ Open items before submitting

| # | Item | Why it matters | Owner |
| --- | --- | --- | --- |
| 1 | ✅ **Done.** Permission checks before writing as the app are on main, with `read:permission:jira`: seed needs ADMINISTER; approval needs BROWSE_PROJECTS, CREATE_ISSUES, LINK_ISSUES, ADD_COMMENTS in PGS; Trigger shortage needs BROWSE_PROJECTS, CREATE_ISSUES. Fail closed. Tested live Dec 17 with a user without PGS access (nothing written). | Question 3 (fail signal) | Done |
| 2 | **Unused scopes.** `read:servicedesk-request` / `write:servicedesk-request` are unused (incidents go through the Jira API): P2 agreed to remove them. The six `read:graph:*` scopes are only needed if the Teamwork Graph panel ships (team decision pending; the Devpost draft claims that bonus). | Question 7 (least privilege, warning). | P2 removes; team decides on graph |
| 3 | **Dependency scanning.** `npm audit` shows 0 vulnerabilities (Dec 16). Turn on GitHub Dependabot alerts for the repo so there is an ongoing process. | Question 10 is a **fail** signal without a plan. | Repo owner (P2) |
| 4 | **Security contact.** Create an account on ecosystem.atlassian.net for whoever is the security contact, and set up a monitored email. | Questions 15–17 and Privacy & Security tab question 21. | Team |
| 5 | **No dev webtrigger in the production manifest.** P4's `p4DevWebtrigger` handler exists for local testing only; its manifest block must never be merged. | Keeps the answer to question 4 "No". | P4 |
| 6 | **Account closures.** Approval records retain Atlassian account IDs. Before submission, implement and verify a process for reporting stored personal data and handling erasure instructions, then update the privacy policy. | Privacy policy §6 | Team |
| 7 | **openFDA key in request URLs.** Review question 13 before submission. The client puts the app key in the HTTPS query string. | Question 13 (fail signal) | P3 and submission owner |

## 1. Forge app security questionnaire

| # | Question (paraphrased) | Answer | Notes |
| --- | --- | --- | --- |
| 1 | Does the app include user interactions? (info) | Yes | Map page, Rovo agent actions, approval. |
| 1a | Does it use `asUser()` for user-initiated actions? (warning) | Partly | Writes run `asApp()` after an explicit permission check of the acting user (question 3); the map's resolver retries `asUser()` on 401/403. |
| 2 | Does the app use Forge Remote? (info) | No | `rovo:agentConnector` was a no-go (Dec 14). |
| 3 | Before `asApp()` actions that need user permissions, are permissions checked? (fail) | Yes | Approver: BROWSE_PROJECTS, CREATE_ISSUES, LINK_ISSUES, ADD_COMMENTS in the shortage project. Trigger shortage: BROWSE_PROJECTS, CREATE_ISSUES. Seed: ADMINISTER. Via `POST /rest/api/3/permissions/check` (`src/p4-records/permissions.js`); fails closed. |
| 4 | Does the app use web triggers? (info) | No | Production manifest has none. |
| 5 | Does the app use display conditions? (info) | No | |
| 6 | Does the app send data to external hosts? (info) | Yes | Only `api.fda.gov` (declared backend egress, `inScopeEUD: false`). Requests carry no customer data. |
| 6a | Wildcard egress domains? (warning) | No | One exact domain. |
| 6b | All remote communication over TLS 1.2+? (fail) | Yes | HTTPS to api.fda.gov through Forge fetch. |
| 6c | Plan to renew egress domains and certificates? (warning) | Not applicable | We don't own api.fda.gov; if it changes, we update the manifest. |
| 6d | Controls for customer data at rest on the remote host? (warning) | Not applicable | No customer data is sent or stored outside Atlassian. |
| 7 | Scopes limited to what the app needs? (warning) | **Yes, after open item 2** | Reasons per scope below. |
| 8 | Does the app log sensitive information? (warning) | No | No `console.log` of user data in `src/` (checked Dec 16). Keep it that way. |
| 9 | Input validation against injection? (warning) | Yes | See "Input handling" below. |
| 10 | Dependencies scanned automatically, with an update plan? (fail) | **Yes, after open item 3** | `npm audit`: 0 vulnerabilities on Dec 16. |
| 11 | Does the app collect Atlassian credentials (passwords, API tokens)? (fail) | No | |
| 12 | Does the app collect third-party credentials or tokens? (info) | No | Our own openFDA API key is set by us as an encrypted Forge variable (`forge variables set --encrypt`); users never provide one. |
| 13 | Secrets in plain text in URLs, source or repos? (fail) | Yes, in outgoing request URLs | The openFDA client reads the app key from a Forge variable and sends it as the `api_key` query parameter over HTTPS. See open item 7. |
| 14 | Vulnerability scans performed? Which types? (info) | Yes: SCA | `npm audit` and Dependabot (open item 3). |
| 15 | Read the Marketplace Security Bug Fix policy? (info) | **[TEAM: read it, then Yes]** | |
| 16 | Plan to notify customers and Atlassian of incidents? (info) | Yes | Email affected sites' admins via support contact and raise an ECOHELP ticket within 24 h of confirming an incident. |
| 17 | Security contact with an ecosystem.atlassian.net account? (info) | **[TEAM]** | Open item 4. |

### Input handling (question 9)
- Every Jira and Confluence URL is built with Forge's `route` template, which escapes inserted values.
- Text written into Confluence pages is HTML-escaped; Jira descriptions are built as structured Atlassian Document
  Format, not string-concatenated markup.
- Approvals accept only a plan ID, which must match the plan PharmaGuard recomputes; the approver's identity comes from
  Forge's context, never from input.
- "Trigger shortage" accepts only drug IDs on the seeded formulary.

## 2. Partner security questionnaire

Answered once per partner account by whoever owns it (P2, who owns the PharmaGuard Developer Space and the app). It covers company security practices,
infrastructure, development process, policies and vulnerability management. For a student hackathon team, answer
plainly: no separate infrastructure (everything runs on Forge), code review through pull requests, dependency
scanning (open item 3), secrets in Forge encrypted variables.

## 3. Privacy & Security tab (shown on the listing)

| # | Question | Answer |
| --- | --- | --- |
| 1 | Store End-User Data outside Atlassian? | No |
| 2 | Process End-User Data outside Atlassian or the user's browser? | No |
| 3 | Log End-User Data? | No |
| 7 | Share End-User Data with third parties? | No. openFDA receives no customer data. |
| 8 | Store End-User Data after uninstall? | Only Forge's own retention: 28 days in Forge-hosted storage, then deleted by Atlassian |
| 12 | Data residency | Yes, stores data exclusively within Atlassian products that support data residency (Forge-hosted storage) |
| 14 | GDPR data controller? | No |
| 15 | GDPR data processor? | **[TEAM: check with whoever owns the partner account]** Suggested: No. We have no access to customer data; Atlassian hosts and processes it. |
| 16–17 | CCPA business / service provider? | No / No |
| 18 | Data Processing Agreement? | No |
| 19 | Transfer EEA residents' data outside the EEA? | No, apart from Atlassian's own hosting |
| 21 | Security issues email | satyabratadas996@gmail.com |
| 24 | Full-disk encryption for data outside Atlassian? | Not applicable: none stored outside Atlassian |
| 25 | Access PATs, passwords or shared secrets? | No |
| 28 | Compliance certifications | No |
| 29 | Privacy policy link | https://gist.github.com/Satyabratadas/2aef34be054537aa619b1d444ac45e24 |

## 4. Scope justifications (one line each; the form wants 250–5,000 characters in total)

| Scope | Why PharmaGuard needs it |
| --- | --- |
| `storage:app` | Stores the hospital network, approvals, seed progress and incident pointers in Forge storage. |
| `read:permission:jira` | Checks the acting user's Jira permissions before the app writes on their behalf (seed, Trigger shortage, approval). |
| `read:jira-work` | Reads the shortage incident's status, searches for an open incident for the same drug (no duplicates), reads issue types and the site URL to link records. |
| `write:jira-work` | Creates the shortage incident, one transfer task per approved leg, issue links and incident comments. |
| `read:jira-user` | **[TEAM: confirm a use or say so honestly]** Reserved for showing approver details. |
| `manage:jira-project` | The seed creates the PGS shortage project and reads its configuration. |
| `manage:jira-configuration` | Needed by Jira to create a project from a template during the seed. |
| `read:servicedesk-request` / `write:servicedesk-request` | **Being removed (open item 2).** Not used. |
| `read:page:confluence` / `write:page:confluence` | Writes the sample policy pages and incident briefs; the Verifier reads policy pages. |
| `read:space:confluence` / `write:space:confluence` | The seed creates and finds the PGPOL policy space. |
| `search:confluence` | **[P2: confirm]** Finding policy pages by title. |
| `read:app-global-channel:realtime` | The map subscribes to live agent events over Forge Realtime. |
| `read:chat:rovo` | The map opens Rovo chat with a prefilled prompt (`rovo.open()`). |
| `read:graph:*` (6 scopes) | **Open item 2.** Teamwork Graph panel showing work items, pages, teams and people related to an incident. |
