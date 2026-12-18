// Read one page of Jira work items linked to the incident open in a Forge issue panel.
import api from '@forge/api';

// Forge raises this when the user has not yet allowed the app to act for them. It must reach Forge, which then shows
// the "Allow access" prompt; swallowing it leaves the panel stuck on an error.
const needsConsent = (err) => err?.name === 'NEEDS_AUTHENTICATION_ERR';
// Logs the reason only (status, GraphQL error text), never the work items themselves.
const logFailure = (why, detail) => console.warn(`PharmaGuard linked work items: ${why}`, detail ?? '');

// Two forms of the same curated query. Teamwork Graph (Preview) has answered the LINKED filter with
// "In evaluation not implemented yet"; when it does, the panel asks again without the filter, which returns every
// related work item (linked, parent, child, blocking). On PGS incidents those are the linked transfer tasks.
const queryFor = (linkedOnly) => `query PharmaGuard_incidentLinks($id: ID!, $after: String) {
  jiraWorkItemHierarchy(id: $id,${linkedOnly ? ' kinds: [LINKED],' : ''} first: 25, after: $after) {
    edges { node { ... on JiraWorkItem { id key summary } } }
    pageInfo { hasNextPage endCursor }
  }
}`;
const ALL = 'all|'; // cursor prefix: this page came from the unfiltered form, so later pages must use it too
const notImplemented = (errors) => errors.some((e) => /not implemented/i.test(e?.message ?? ''));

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

  const id = `ari:cloud:jira:${cloudId}:issue/${issueId}`;
  let linkedOnly = !after?.startsWith(ALL);
  const cursor = after?.startsWith(ALL) ? after.slice(ALL.length) : after;
  try {
    let response = await request(queryFor(linkedOnly), { id, after: cursor });
    if (!response.ok) {
      logFailure(`Teamwork Graph returned HTTP ${response.status}`);
      return failure(response.status);
    }
    let { data, errors } = await response.json();
    if (linkedOnly && errors?.length && notImplemented(errors)) {
      logFailure('LINKED filter not implemented by Teamwork Graph; asking again without it');
      linkedOnly = false;
      response = await request(queryFor(false), { id, after: cursor });
      if (!response.ok) {
        logFailure(`Teamwork Graph returned HTTP ${response.status} (without the LINKED filter)`);
        return failure(response.status);
      }
      ({ data, errors } = await response.json());
    }
    if (errors?.length) {
      logFailure('Teamwork Graph returned errors', errors.map((e) => `${e.message} (${e.extensions?.statusCode ?? e.extensions?.errorType ?? 'no code'})`).join('; '));
      return failure(errors[0]?.extensions?.statusCode);
    }
    const connection = data?.jiraWorkItemHierarchy;
    if (!Array.isArray(connection?.edges) || typeof connection.pageInfo?.hasNextPage !== 'boolean') {
      logFailure('Teamwork Graph answer had no work item list');
      return failure();
    }
    const items = [];
    for (const edge of connection.edges) {
      if (!edge?.node?.id) return failure();
      // JiraWorkItem has `key` and `summary` (no `title`, despite the curated-queries example).
      const { id, key, summary } = edge.node;
      items.push({ id, title: [key, summary ?? 'Untitled Jira work item'].filter(Boolean).join(' ') });
    }
    const { hasNextPage, endCursor } = connection.pageInfo;
    if (hasNextPage && !endCursor) return failure();
    return { status: 'ready', items, nextCursor: hasNextPage ? `${linkedOnly ? '' : ALL}${endCursor}` : null };
  } catch (err) {
    if (needsConsent(err)) throw err;
    logFailure('request failed', err?.message);
    return failure();
  }
}
