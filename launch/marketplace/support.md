# PharmaGuard Support

> Publish with the privacy policy (or as a section of the same public page). The setup section below still waits on release verification.

## Get help

- **Email:** satyabratadas996@gmail.com (monitored until at least Feb 3, 2027)
- **Response time:** we aim to reply within 2 business days (U.S. Eastern time).
- **Include:** your site URL (`yoursite.atlassian.net`), what you did, what you expected, and any error text shown by
  the seed panel or Rovo.

## Security issues

Email satyabratadas996@gmail.com with "Security" in the subject. We acknowledge within 2 business days and follow
Atlassian's Marketplace security bug fix policy. Please don't post security issues publicly.

## Common questions

**[TEAM: Setup instructions pending release verification.]** The current manifest disables the Jira command map. Publish the following setup and seed troubleshooting instructions after verifying the Jira Apps entry, seed and Trigger shortage on a fresh release installation.

**Where do I start?** In Jira, open **Apps → PharmaGuard** and click **Seed demo hospital network** (Jira admins only).
It creates a shortage project (PGS) in Jira Service Management and, if PharmaGuard can reach Confluence, a sample
policy space (PGPOL). Then click
**Trigger shortage** and follow the guided tour.

**The seed stopped with an error.** The panel shows which step failed and Atlassian's message. Only Jira admins can run
the seed, because it creates a project and a space. Ask a site admin to run it. Running it again is safe: it reuses
what already exists.

**The seed skipped the Confluence steps.** PharmaGuard couldn't reach Confluence on your site (for example, it is
installed in Jira only). Everything in Jira still works; the agent uses its built-in sample policies, and approvals
write the incident and tasks without a Confluence brief.

**I see two PharmaGuard agents in Rovo.** That happens when PharmaGuard is installed in both Jira and Confluence. Either
one works: both use the same PGS project, and an incident for the same drug is never opened twice.

**My site has no Jira Service Management.** The seed creates a regular Jira project instead, and incidents go there.

**I can't find the PharmaGuard agent in Rovo.** In Rovo chat, open the agent list and search "PharmaGuard".

**Approval or Trigger shortage says I don't have access.** PharmaGuard checks that you can see and create work items
in the PGS project before it writes anything. Ask a PGS project admin to add you.

**Approval says the plan changed.** Stock or policy changed after the plan was proposed. Ask for a new plan, review it
and approve that one.

**Does PharmaGuard make clinical decisions?** No. It supports operations only, suggests substitutes only from your own
Confluence guidelines, and a pharmacist approves every change.

**Is the hospital data real?** No. This version uses a synthetic sample network and sample policies.

**How do I remove PharmaGuard's data?** Delete the PGS project and PGPOL space like any other content, and uninstall
the app. Forge storage is deleted 28 days after uninstall (see the privacy policy).
