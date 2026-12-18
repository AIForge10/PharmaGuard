# Teamwork Graph incident links prototype

The first traversal reads Jira work items linked to the incident currently open. P4 creates Jira issue links between the incident and transfer tasks. Other linked work items can appear too. The query runs as the signed-in user and uses the existing `read:graph:issue:jira` scope.

For a Forge Jira issue panel resolver, register the exported `incidentLinks` handler with `resolver.define('incidentLinks', incidentLinks)`. Invoke it from the panel with an optional `after` cursor. A ready result contains up to 25 items and a next cursor when another page is available. Display an empty list as “No linked work items visible to you.” Offer retry on rate limiting or service failure. Treat access-required as a permission or consent issue.

Before enabling the panel, verify a fresh PGS incident, an incident with approved transfer tasks, and a user with limited issue visibility on a development site. Compare visible results with Jira issue links for each user. This branch provides the backend reader and fixture tests for P4 to integrate.

[Atlassian curated queries](https://developer.atlassian.com/platform/teamwork-graph/curated-queries/)
