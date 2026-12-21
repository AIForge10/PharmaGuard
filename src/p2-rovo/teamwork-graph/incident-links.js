// Read one page of Jira work items linked to the incident open in a Forge issue panel.
import api, { route } from '@forge/api';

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
// Teamwork Graph (Preview) can fail to resolve one item, e.g. a deleted work item still in the graph: "The field at
// path '/jiraWorkItemHierarchy/edges[2]/node' was declared as a non null type…". The rest of the page is still in
// `data`, so the panel shows those and drops the broken ones.
const itemError = (e) =>
  (Array.isArray(e?.path) && e.path[0] === 'jiraWorkItemHierarchy' && e.path[1] === 'edges') ||
  /\/jiraWorkItemHierarchy\/edges\[\d+\]/.test(e?.message ?? '');
// Teamwork Graph (Preview) sometimes answers "Permission checks are temporarily unavailable. Please retry after a
// short delay." (503). Those are retried here, twice, before the panel shows anything.
const RETRY_DELAYS_MS = [500, 1500];
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const transient = (status, errors) =>
  [502, 503, 504].includes(Number(status)) ||
  (errors ?? []).some((e) => Number(e?.extensions?.statusCode) === 503 || /temporarily unavailable/i.test(e?.message ?? ''));

function failure(status) {
  // 429 and 503 both mean "busy, try again shortly"; the panel words them the same way.
  if ([429, 503].includes(Number(status))) return { status: 'rate-limited' };
  if ([401, 403].includes(Number(status))) return { status: 'access-required' };
  return { status: 'unavailable' };
}

// Jira returns the links visible to this caller. Keep the read in user context on every load.
async function jiraLinkedItems(issueId, readJira) {
  const response = await readJira(route`/rest/api/3/issue/${issueId}?fields=issuelinks`);
  if (!response.ok) return failure(response.status);
  const links = (await response.json())?.fields?.issuelinks;
  if (!Array.isArray(links)) return failure();
  const items = new Map();
  for (const link of links) {
    const issue = link?.inwardIssue ?? link?.outwardIssue;
    if (!issue?.id || !issue.key || typeof issue.fields?.summary !== 'string') continue;
    items.set(issue.id, { id: issue.id, title: `${issue.key} ${issue.fields.summary}` });
  }
  return { status: 'ready', items: [...items.values()], nextCursor: null, source: 'jira' };
}

// Use the issue from the invocation context. Only the pagination cursor comes from the UI.
export async function incidentLinks(
  { context, payload },
  request = (q, vars) => api.asUser().requestTeamworkGraph(q, vars),
  { wait = sleep, readJira = (path) => api.asUser().requestJira(path) } = {},
) {
  const cloudId = context?.cloudId;
  const issueId = context?.extension?.issue?.id;
  if (!cloudId || !/^\d+$/.test(String(issueId))) return { status: 'no-issue' };
  const after = payload?.after ?? null;
  if (after !== null && typeof after !== 'string') return { status: 'invalid-cursor' };

  const id = `ari:cloud:jira:${cloudId}:issue/${issueId}`;
  let linkedOnly = !after?.startsWith(ALL);
  const cursor = after?.startsWith(ALL) ? after.slice(ALL.length) : after;
  // One question to Teamwork Graph, asked again after a short wait while it says it is temporarily unavailable.
  const ask = async (filtered) => {
    for (let attempt = 0; ; attempt += 1) {
      const response = await request(queryFor(filtered), { id, after: cursor });
      const body = response.ok ? await response.json() : {};
      if (attempt < RETRY_DELAYS_MS.length && transient(response.ok ? undefined : response.status, body.errors)) {
        logFailure(`Teamwork Graph temporarily unavailable; trying again (attempt ${attempt + 2})`);
        await wait(RETRY_DELAYS_MS[attempt]);
        continue;
      }
      return { ok: response.ok, status: response.status, data: body.data, errors: body.errors };
    }
  };

  try {
    let answer = await ask(linkedOnly);
    if (linkedOnly && answer.ok && answer.errors?.length && notImplemented(answer.errors)) {
      logFailure('LINKED filter not implemented by Teamwork Graph; asking again without it');
      linkedOnly = false;
      answer = await ask(false);
    }
    const { data, errors } = answer;
    // A deleted work item arrives as the item error plus a 404 for the missing record.
    const partial = answer.ok && errors?.length > 0 && errors.some(itemError) &&
      errors.every((e) => itemError(e) || Number(e?.extensions?.statusCode) === 404) &&
      Array.isArray(data?.jiraWorkItemHierarchy?.edges);
    if (partial) logFailure(`Teamwork Graph could not resolve ${errors.length} linked item(s); showing the rest`);
    if (!partial && (!answer.ok || errors?.length)) {
      const codes = answer.ok ? errors.map(e => Number(e?.extensions?.statusCode)) : [answer.status];
      const denied = codes.find(code => code === 401 || code === 403);
      if (denied) return failure(denied);
      const messages = (errors ?? []).map(e => e?.message).filter(Boolean).join(' | ');
      logFailure('Teamwork Graph request failed', [codes.map(code => Number.isFinite(code) ? code : 'unknown').join(', '), messages].filter(Boolean).join(' — '));
      const edges = data?.jiraWorkItemHierarchy?.edges;
      logFailure('Teamwork Graph answer shape', Array.isArray(edges)
        ? `${edges.length} edge(s), ${edges.filter((e) => !e?.node?.id).length} without an item`
        : `no edge list (data: ${data === undefined ? 'missing' : data === null ? 'null' : `keys ${Object.keys(data)}, jiraWorkItemHierarchy ${data.jiraWorkItemHierarchy === null ? 'null' : typeof data.jiraWorkItemHierarchy}`})`);
      // Atlassian's busy answer carries a 503 *and* a follow-on 500 (a null-field error caused by the 503), so one
      // busy code is enough. A missing graph node (404) can also break the whole list after a deletion.
      // Keep the same user permissions and never mix Jira links into a later graph page.
      if (after === null && codes.some(code => [404, 429, 502, 503, 504].includes(code))) {
        return await jiraLinkedItems(issueId, readJira);
      }
      return failure(codes[0]);
    }
    const connection = data?.jiraWorkItemHierarchy;
    if (!Array.isArray(connection?.edges) || typeof connection.pageInfo?.hasNextPage !== 'boolean') {
      logFailure('Teamwork Graph answer had no work item list');
      return failure();
    }
    const items = [];
    for (const edge of connection.edges) {
      if (!edge?.node?.id) {
        if (partial) continue;
        return failure();
      }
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
