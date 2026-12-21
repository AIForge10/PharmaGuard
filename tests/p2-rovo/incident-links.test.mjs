import test from 'node:test';
import assert from 'node:assert/strict';
import { incidentLinks } from '../../src/p2-rovo/teamwork-graph/incident-links.js';

const context = { cloudId: 'site-id', extension: { issue: { id: '10100' } } };
const success = (body) => ({ ok: true, json: async () => body });

test('loads linked work items for the issue in context and forwards the cursor', async () => {
  const result = await incidentLinks({ context, payload: { issueId: '999', after: 'page2' } }, async (query, vars) => {
    assert.match(query, /kinds: \[LINKED\]/);
    assert.match(query, /\{ id key summary \}/, 'JiraWorkItem has key and summary, not title');
    assert.deepEqual(vars, { id: 'ari:cloud:jira:site-id:issue/10100', after: 'page2' });
    return success({ data: { jiraWorkItemHierarchy: {
      edges: [{ node: { id: 'task-ari', key: 'PGS-2', summary: 'Transfer 7 cases' } }],
      pageInfo: { hasNextPage: true, endCursor: 'page3' },
    } } });
  });
  assert.deepEqual(result, { status: 'ready', items: [{ id: 'task-ari', title: 'PGS-2 Transfer 7 cases' }], nextCursor: 'page3' });
});

test('only a successful empty connection reports an empty page', async () => {
  const read = (response) => incidentLinks({ context }, async () => response, { wait: async () => {}, readJira: async () => ({ ok: false, status: 429 }) });
  assert.deepEqual(await read(success({ data: { jiraWorkItemHierarchy: { edges: [], pageInfo: { hasNextPage: false } } } })),
    { status: 'ready', items: [], nextCursor: null });
  for (const [status, reason] of [[403, 'access-required'], [429, 'rate-limited'], [503, 'rate-limited'], [500, 'unavailable']]) {
    assert.deepEqual(await read({ ok: false, status }), { status: reason });
  }
  assert.deepEqual(await read(success({ data: null, errors: [{ message: 'unknown error' }] })), { status: 'unavailable' });
  assert.deepEqual(await read(success({})), { status: 'unavailable' });
});

test('requires an issue in the invocation context', async () => {
  assert.deepEqual(await incidentLinks({ context: {}, payload: { issueId: '10100' } }), { status: 'no-issue' });
});

test('the panel resolver rejects an issue supplied only by the client', async () => {
  const { handler } = await import('../../src/p2-rovo/teamwork-graph/resolver.js');
  const result = await handler({
    call: { functionKey: 'incidentLinks', payload: { issueId: '10100' } },
    context: { cloudId: 'site-id' },
  });
  assert.deepEqual(result, { status: 'no-issue' });
});

test('a user who has not allowed access yet gets Forge\'s "Allow access" prompt, not an error message', async () => {
  const { NeedsAuthenticationError } = await import('@forge/api');
  const consent = new NeedsAuthenticationError('Authentication Required', 'atlassian-token-service-key');
  await assert.rejects(incidentLinks({ context }, async () => { throw consent; }), (err) => err === consent);
  // Any other thrown error still becomes the retryable "unavailable" state.
  assert.deepEqual(await incidentLinks({ context }, async () => { throw new Error('socket hang up'); }), { status: 'unavailable' });
});

test('when Teamwork Graph has not implemented the LINKED filter, it asks again without it and keeps paging that way', async () => {
  const queries = [];
  const page = (cursor, hasNextPage) => success({ data: { jiraWorkItemHierarchy: {
    edges: [{ node: { id: 'task-ari', key: 'PGS-2', summary: 'Transfer 120 bags' } }],
    pageInfo: { hasNextPage, endCursor: cursor },
  } } });
  const graph = async (query, vars) => {
    queries.push({ linked: /kinds: \[LINKED\]/.test(query), after: vars.after });
    if (/kinds: \[LINKED\]/.test(query)) return success({ errors: [{ message: 'An operation is not implemented: In evaluation not implemented yet', extensions: { statusCode: 400 } }] });
    return page('c2', true);
  };
  const first = await incidentLinks({ context }, graph);
  assert.deepEqual(first, { status: 'ready', items: [{ id: 'task-ari', title: 'PGS-2 Transfer 120 bags' }], nextCursor: 'all|c2' });
  assert.deepEqual(queries, [{ linked: true, after: null }, { linked: false, after: null }]);

  queries.length = 0;
  await incidentLinks({ context, payload: { after: first.nextCursor } }, graph);
  assert.deepEqual(queries, [{ linked: false, after: 'c2' }], 'the next page goes straight to the unfiltered form with the real cursor');
});

test('other Teamwork Graph errors are not retried', async () => {
  let calls = 0;
  const result = await incidentLinks({ context }, async () => { calls += 1; return success({ errors: [{ message: 'Forbidden', extensions: { statusCode: 403 } }] }); });
  assert.deepEqual(result, { status: 'access-required' });
  assert.equal(calls, 1);
});

test('"temporarily unavailable" is retried after a short wait, and only twice', async () => {
  const busy = success({ errors: [{ message: 'Permission checks are temporarily unavailable. Please retry after a short delay.', extensions: { statusCode: 503 } }] });
  const ready = success({ data: { jiraWorkItemHierarchy: { edges: [{ node: { id: 't', key: 'PGS-2', summary: 'Transfer' } }], pageInfo: { hasNextPage: false } } } });
  const waits = [];
  const wait = async (ms) => { waits.push(ms); };

  let calls = 0;
  const recovered = await incidentLinks({ context }, async () => (++calls === 1 ? busy : ready), { wait });
  assert.equal(recovered.status, 'ready');
  assert.deepEqual(waits, [500]);

  waits.length = 0;
  calls = 0;
  const stillBusy = await incidentLinks({ context }, async () => { calls += 1; return busy; }, { wait, readJira: async () => ({ ok: false, status: 503 }) });
  assert.deepEqual(stillBusy, { status: 'rate-limited' }, 'the panel says "busy, try again" rather than a generic failure');
  assert.equal(calls, 3, 'one try and two retries');
  assert.deepEqual(waits, [500, 1500]);
});

test('a busy answer during the retry without the LINKED filter is retried too', async () => {
  const seen = [];
  let unfilteredCalls = 0;
  const graph = async (query) => {
    const linked = /kinds: \[LINKED\]/.test(query);
    seen.push(linked ? 'linked' : 'all');
    if (linked) return success({ errors: [{ message: 'An operation is not implemented: In evaluation not implemented yet', extensions: { statusCode: 400 } }] });
    if (++unfilteredCalls === 1) return success({ errors: [{ message: 'Permission checks are temporarily unavailable.', extensions: { statusCode: 503 } }] });
    return success({ data: { jiraWorkItemHierarchy: { edges: [], pageInfo: { hasNextPage: false } } } });
  };
  const result = await incidentLinks({ context }, graph, { wait: async () => {} });
  assert.equal(result.status, 'ready');
  assert.deepEqual(seen, ['linked', 'all', 'all']);
});

test('a busy first page uses Jira links for the context issue, including links in either direction', async () => {
  const issue = { id: '2', key: 'PGS-2', fields: { summary: 'Transfer' } };
  let calls = 0;
  const result = await incidentLinks({ context }, async () => ({ ok: false, status: 429 }), {
    readJira: async path => {
      calls++;
      assert.equal(path.value, '/rest/api/3/issue/10100?fields=issuelinks');
      return success({ fields: { issuelinks: [{ inwardIssue: issue }, { outwardIssue: issue },
        { outwardIssue: { ...issue, id: '3', key: 'PGS-3' } }] } });
    },
  });
  assert.equal(calls, 1);
  assert.deepEqual(result, { status: 'ready', source: 'jira', nextCursor: null,
    items: [{ id: '2', title: 'PGS-2 Transfer' }, { id: '3', title: 'PGS-3 Transfer' }] });
});

test('never switches sources on permission denial or on a later graph page', async () => {
  let calls = 0;
  const options = { readJira: async () => { calls++; }, wait: async () => {} };
  const mixed = success({ errors: [503, 403].map(statusCode => ({ extensions: { statusCode } })) });
  assert.deepEqual(await incidentLinks({ context }, async () => mixed, options), { status: 'access-required' });
  assert.deepEqual(await incidentLinks({ context, payload: { after: 'c2' } }, async () =>
    ({ ok: false, status: 429 }), options), { status: 'rate-limited' });
  assert.equal(calls, 0);
});

test("Atlassian's real busy answer (a 503 plus a follow-on 500) switches the first page to Jira links", async () => {
  // Copied from forge logs on one-atlas-gkxd, Dec 18.
  const busy = success({ errors: [
    { message: 'Permission checks are temporarily unavailable. Please retry after a short delay.', extensions: { statusCode: 503 } },
    { message: "The field at path '/graphStore/cypherQueryV2' was declared as a non null type, but the code involved in retrieving data has wrongly returned a null value.", extensions: { statusCode: 500 } },
  ] });
  let jiraCalls = 0;
  const readJira = async () => {
    jiraCalls += 1;
    return success({ fields: { issuelinks: [{ outwardIssue: { id: '2', key: 'PGS-2', fields: { summary: 'Transfer 120 bags' } } }] } });
  };
  const result = await incidentLinks({ context }, async () => busy, { wait: async () => {}, readJira });
  assert.equal(jiraCalls, 1);
  assert.deepEqual(result, { status: 'ready', items: [{ id: '2', title: 'PGS-2 Transfer 120 bags' }], nextCursor: null, source: 'jira' });

  // A 500 on its own is not "busy": no switch.
  jiraCalls = 0;
  const broken = success({ errors: [{ message: 'Internal error', extensions: { statusCode: 500 } }] });
  assert.deepEqual(await incidentLinks({ context }, async () => broken, { wait: async () => {}, readJira }), { status: 'unavailable' });
  assert.equal(jiraCalls, 0);
});

test('one unresolvable item keeps the rest of the Teamwork Graph page instead of switching to Jira', async () => {
  // Error text from forge logs on one-atlas-gkxd, Dec 20.
  const broken = {
    message: "The field at path '/jiraWorkItemHierarchy/edges[2]/node' was declared as a non null type, but the code involved in retrieving data has wrongly returned a null value.",
    path: ['jiraWorkItemHierarchy', 'edges', 2, 'node'],
  };
  const graph = async (query) => query.includes('kinds:')
    ? success({ errors: [{ message: 'In evaluation not implemented yet' }] })
    : success({ data: { jiraWorkItemHierarchy: {
      edges: [{ node: { id: 'a', key: 'PGS-2', summary: 'Transfer A' } }, { node: { id: 'b', key: 'PGS-3', summary: 'Transfer B' } }, null],
      pageInfo: { hasNextPage: false },
    } }, errors: [broken, { message: 'Not found', extensions: { statusCode: 404 } }] });
  let reads = 0;
  const result = await incidentLinks({ context }, graph, { readJira: async () => { reads++; } });
  assert.deepEqual(result, { status: 'ready', nextCursor: null,
    items: [{ id: 'a', title: 'PGS-2 Transfer A' }, { id: 'b', title: 'PGS-3 Transfer B' }] });
  assert.equal(reads, 0);

  // Without the rest of the page there is nothing to keep: first page falls back to Jira as before.
  const empty = async (query) => query.includes('kinds:')
    ? success({ errors: [{ message: 'In evaluation not implemented yet' }] })
    : success({ data: { jiraWorkItemHierarchy: null }, errors: [{ ...broken, extensions: { statusCode: 404 } }] });
  const fallback = await incidentLinks({ context }, empty, { readJira: async () => success({ fields: { issuelinks: [] } }) });
  assert.equal(fallback.source, 'jira');
});

test('a missing graph record falls back to current Jira links only on the first page', async () => {
  let reads = 0;
  const options = { readJira: async path => {
    reads++;
    assert.equal(path.value, '/rest/api/3/issue/10100?fields=issuelinks');
    return success({ fields: { issuelinks: [] } });
  } };
  const missing = { extensions: { statusCode: 404 } };
  const graph = async query => success({ errors: query.includes('kinds:')
    ? [{ message: 'In evaluation not implemented yet' }] : [{}, missing] });
  assert.deepEqual(await incidentLinks({ context }, graph, options),
    { status: 'ready', source: 'jira', items: [], nextCursor: null });
  assert.equal((await incidentLinks({ context, payload: { after: 'all|next' } }, graph, options)).status, 'unavailable');
  const denied = async () => success({ errors: [missing, { extensions: { statusCode: 403 } }] });
  assert.equal((await incidentLinks({ context }, denied, options)).status, 'access-required');
  assert.equal(reads, 1);
});
