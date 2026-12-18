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
  const read = (response) => incidentLinks({ context }, async () => response);
  assert.deepEqual(await read(success({ data: { jiraWorkItemHierarchy: { edges: [], pageInfo: { hasNextPage: false } } } })),
    { status: 'ready', items: [], nextCursor: null });
  for (const [status, reason] of [[403, 'access-required'], [429, 'rate-limited'], [503, 'unavailable']]) {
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
