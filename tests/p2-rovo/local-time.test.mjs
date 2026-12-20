// Owner: P2 · Rovo agents
// Approval times read in the reader's time zone, with the zone named; hospital names instead of IDs in the records.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatLocalTime, userTimeZone } from '../../src/p2-rovo/approval/local-time.js';
import { commentOnIncident, taskDescription } from '../../src/p4-records/jira/transfer-tasks.js';

const AT = '2026-12-19T07:52:29.073Z';

test('times show in the given zone with the zone named, and in UTC when the zone is missing or unknown', () => {
  assert.equal(formatLocalTime(AT, 'Asia/Kolkata'), '19 Dec 2026, 13:22 GMT+5:30');
  assert.equal(formatLocalTime(AT, 'America/New_York'), '19 Dec 2026, 02:52 GMT-5');
  assert.equal(formatLocalTime(AT, null), '19 Dec 2026, 07:52 UTC');
  assert.equal(formatLocalTime(AT, 'Not/AZone'), '19 Dec 2026, 07:52 UTC');
  assert.equal(formatLocalTime('not a time', 'Asia/Kolkata'), 'not a time');
  assert.equal(formatLocalTime(undefined), '');
});

test("the user's time zone comes from their Jira profile; no answer means none", async () => {
  const calls = [];
  const client = (res) => ({
    route: (strings, ...values) => strings.reduce((s, part, i) => s + part + (i < values.length ? encodeURIComponent(values[i]) : ''), ''),
    jira: async (path) => {
      calls.push(path);
      if (res instanceof Error) throw res;
      return res;
    },
  });
  assert.equal(await userTimeZone(client({ ok: true, data: { timeZone: 'Asia/Kolkata' } }), 'acc-1'), 'Asia/Kolkata');
  assert.equal(calls[0], '/rest/api/3/user?accountId=acc-1');
  assert.equal(await userTimeZone(client({ ok: false, status: 404, data: null }), 'acc-1'), null);
  assert.equal(await userTimeZone(client({ ok: true, data: {} }), 'acc-1'), null, 'hidden by the profile visibility setting');
  assert.equal(await userTimeZone(client(new Error('network')), 'acc-1'), null);
  assert.equal(await userTimeZone(client({ ok: true, data: { timeZone: 'UTC' } }), undefined), null);
});

const approval = {
  planId: 'TP-1a2b3c4d',
  drugName: 'Sodium chloride 0.9% injection, 1000 mL bag',
  approvedBy: 'acc-1',
  approvedAt: AT,
  timeZone: 'Asia/Kolkata',
  channel: 'map',
  legs: [{ from: 'H3', fromName: 'Lakeview Community Hospital', to: 'H1', toName: 'Northside General', units: 132, cases: 11, transitHours: 1.5, vehicle: 'tc-van' }],
};
const textOf = (node) => (node?.text ?? '') + (node?.content ?? []).map(textOf).join(' ');

test("the incident comment names the hospitals and gives the approver's local time", async () => {
  let posted;
  const client = { route: (s, ...v) => s.reduce((a, p, i) => a + p + (v[i] ?? ''), ''), jira: async (_path, { body }) => ((posted = body), { ok: true, status: 201, data: { id: '1' } }) };
  // A task saved before names were recorded: the name comes from the approved leg.
  await commentOnIncident({ client, approval, incident: { key: 'PGS-1' }, tasks: [{ key: 'PGS-5', from: 'H3', to: 'H1', units: 132 }] });
  const text = textOf(posted.body);
  assert.match(text, /at 19 Dec 2026, 13:22 GMT\+5:30\./);
  assert.match(text, /PGS-5: 132 bags Lakeview Community Hospital → Northside General by temperature-controlled van/);
  assert.doesNotMatch(text, /H3 → H1|2026-12-19T/);
});

test('a transfer task gives its pick-up deadline and approval in local time', () => {
  const text = textOf(taskDescription(approval, approval.legs[0], 'PGS-1'));
  assert.match(text, /at 19 Dec 2026, 13:22 GMT\+5:30/);
  assert.doesNotMatch(text, /2026-12-19T/);
});
