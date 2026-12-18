import test from 'node:test';
import assert from 'node:assert/strict';
import { incidentLinks } from '../../src/p2-rovo/teamwork-graph/incident-links.js';

const context = { cloudId: 'site-id', extension: { issue: { id: '10100' } } };
const success = (body) => ({ ok: true, json: async () => body });

test('loads linked work items for the issue in context and forwards the cursor', async () => {
  const result = await incidentLinks({ context, payload: { issueId: '999', after: 'page2' } }, async (query, vars) => {
    assert.match(query, /kinds: \[LINKED\]/);
    assert.deepEqual(vars, { id: 'ari:cloud:jira:site-id:issue/10100', after: 'page2' });
    return success({ data: { jiraWorkItemHierarchy: {
      edges: [{ node: { id: 'task-ari', title: 'Transfer 7 cases' } }],
      pageInfo: { hasNextPage: true, endCursor: 'page3' },
    } } });
  });
  assert.deepEqual(result, { status: 'ready', items: [{ id: 'task-ari', title: 'Transfer 7 cases' }], nextCursor: 'page3' });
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
