// Read one page of Jira work items linked to the incident open in a Forge issue panel.
import api from '@forge/api';

const query = `query PharmaGuard_incidentLinks($id: ID!, $after: String) {
  jiraWorkItemHierarchy(id: $id, kinds: [LINKED], first: 25, after: $after) {
    edges { node { ... on JiraWorkItem { id title } } }
    pageInfo { hasNextPage endCursor }
  }
}`;

function failure(status) {
  if (Number(status) === 429) return { status: 'rate-limited' };
  if ([401, 403].includes(Number(status))) return { status: 'access-required' };
  return { status: 'unavailable' };
}

// Use the issue from the invocation context. Only the pagination cursor comes from the UI.
export async function incidentLinks({ context, payload }, request = (q, vars) => api.asUser().requestTeamworkGraph(q, vars)) {
  const cloudId = context?.cloudId;
  const issueId = context?.extension?.issue?.id;
  if (!cloudId || !/^\d+$/.test(String(issueId))) return { status: 'no-issue' };
  const after = payload?.after ?? null;
  if (after !== null && typeof after !== 'string') return { status: 'invalid-cursor' };

  try {
    const response = await request(query, { id: `ari:cloud:jira:${cloudId}:issue/${issueId}`, after });
    if (!response.ok) return failure(response.status);
    const { data, errors } = await response.json();
    if (errors?.length) return failure(errors[0]?.extensions?.statusCode);
    const connection = data?.jiraWorkItemHierarchy;
    if (!Array.isArray(connection?.edges) || typeof connection.pageInfo?.hasNextPage !== 'boolean') return failure();
    const items = [];
    for (const edge of connection.edges) {
      if (!edge?.node?.id) return failure();
      items.push({ id: edge.node.id, title: edge.node.title ?? 'Untitled Jira work item' });
    }
    const { hasNextPage, endCursor } = connection.pageInfo;
    if (hasNextPage && !endCursor) return failure();
    return { status: 'ready', items, nextCursor: hasNextPage ? endCursor : null };
  } catch {
    return failure();
  }
}
