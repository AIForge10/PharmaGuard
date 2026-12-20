# Linked work items on PGS issues

Open an issue in the PGS project and expand **PharmaGuard linked work items** in the details sidebar on the right (`jira:issueContext`). Users who can edit the issue can also add it as a panel from the issue's app actions (`jira:issuePanel`); Jira shows that button only to users with edit permission, which on a JSM project means licensed agents. The panel shows the titles of linked Jira work items visible to the signed-in user, including transfer tasks created by PharmaGuard. Choose **Show more** to load another page of up to 25 items.

The UI Kit panel calls the `incidentLinks` resolver. The resolver takes the site and issue ID from the Forge invocation context and calls the curated `jiraWorkItemHierarchy` query with the `LINKED` relationship as the user. It uses the existing `read:graph:issue:jira` scope. An empty successful result has its own message. If Teamwork Graph can't resolve some items on a page (for example a deleted work item it still lists), the panel shows the rest and skips those. It falls back to Jira's own links, with a note saying so, only when no usable list comes back. Access errors, rate limits and service failures offer a retry.

For a live check, open a PGS incident with approved transfers and compare the panel titles with the linked items in Jira. Repeat on an incident with no links and with a user who can see the incident but has restricted access to a linked item.

[Atlassian curated queries](https://developer.atlassian.com/platform/teamwork-graph/curated-queries/)
