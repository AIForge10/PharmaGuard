// Owner: P4 · Records and launch. Permission checks before writing as the app (Marketplace security Q3). Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fakeSite, memoryKv } from './fake-site.mjs';
import { runSeed } from '../../src/p4-records/seed/seed-network.js';
import { makeRecordApprovedPlan } from '../../src/p4-records/record-approved-plan.js';
import { SEED_INVENTORY } from '../../src/p4-records/seed/seed-data.generated.js';
import { triggerShortage } from '../../src/p4-records/jsm/trigger-shortage.js';

const DRUG = SEED_INVENTORY.drugs[0];
const approval = (approvedBy) => ({
  planId: 'TP-6a6acb7d',
  status: 'approved',
  drugId: DRUG.id,
  drugName: DRUG.name,
  legs: [{ from: 'H4', fromName: 'Hillcrest Regional', to: 'H1', toName: 'Northside General', units: 120, cases: 10, transitHours: 3, vehicle: 'tc-van' }],
  outcome: [],
  approvedBy,
  approvedAt: '2026-12-16T11:53:34.000Z',
  channel: 'rovo',
  approvalRule: null,
  blockedMovesAvoided: [],
  planner: 'test',
});

async function seeded(opts) {
  const { site, client } = fakeSite(opts);
  const kv = memoryKv();
  const r = await runSeed({ client, kv, accountId: 'acc-lead' });
  assert.equal(r.done, true, JSON.stringify(r.state.errors));
  return { site, client, kv };
}

test('only a Jira admin can run the seed; a non-admin creates nothing on the site', async () => {
  const { site, client } = fakeSite();
  const kv = memoryKv();
  const r = await runSeed({ client, kv, accountId: 'acc-pharmacist' }); // a project user, not an admin
  assert.equal(r.done, false);
  assert.equal(r.next, 'space');
  assert.match(r.state.errors[0].message, /Only a Jira admin can seed/);
  assert.equal(site.spaces.length + site.pages.length + site.projects.length, 0);
});

test('the seed checks admin access once per run, not once per step', async () => {
  const { site, client } = fakeSite();
  await runSeed({ client, kv: memoryKv(), accountId: 'acc-lead' });
  assert.equal(site.calls.filter((c) => c.endsWith('/rest/api/3/permissions/check')).length, 1);
});

test('an approver with access gets the records', async () => {
  const { site, client, kv } = await seeded();
  const r = await makeRecordApprovedPlan({ client, kv })(approval('acc-pharmacist'));
  assert.equal(r.status, 'written');
  assert.equal(site.issues.length, 2); // incident + 1 task
});

test('an approver without project access gets nothing written, with a clear reason', async () => {
  const { site, client, kv } = await seeded();
  await assert.rejects(makeRecordApprovedPlan({ client, kv })(approval('acc-stranger')), /doesn't have .*CREATE_ISSUES.*in PGS/);
  assert.equal(site.issues.length, 0);
  assert.equal(site.pages.filter((p) => p.title.startsWith('Incident brief')).length, 0);
});

test('if Jira cannot answer the permission check (e.g. missing scope), nothing is written', async () => {
  const { site, client, kv } = await seeded();
  site.permissionCheckStatus = 401;
  await assert.rejects(makeRecordApprovedPlan({ client, kv })(approval('acc-pharmacist')), /Could not check Jira permissions/);
  assert.equal(site.issues.length, 0);
});

test('an approval with no approver is refused before any write', async () => {
  const { site, client, kv } = await seeded();
  await assert.rejects(makeRecordApprovedPlan({ client, kv })(approval(undefined)), /who is signed in/);
  assert.equal(site.issues.length, 0);
});

// ---------- Trigger shortage (Dec 16 review) ----------

test('trigger shortage: a user with BROWSE_PROJECTS and CREATE_ISSUES in PGS opens the incident', async () => {
  const { site, client, kv } = await seeded();
  const incident = await triggerShortage({ client, kv, accountId: 'acc-pharmacist', payload: {} });
  assert.equal(incident.created, true);
  assert.equal(site.issues.length, 1);
  assert.ok(site.issues[0].fields.labels.includes('source-demo'));
});

test('trigger shortage: a user without PGS access opens nothing, with a clear reason', async () => {
  const { site, client, kv } = await seeded();
  await assert.rejects(triggerShortage({ client, kv, accountId: 'acc-stranger', payload: {} }), /don't have BROWSE_PROJECTS, CREATE_ISSUES in PGS/);
  assert.equal(site.issues.length, 0);
});

test('trigger shortage: no signed-in user, or Jira unable to answer, opens nothing', async () => {
  const { site, client, kv } = await seeded();
  await assert.rejects(triggerShortage({ client, kv, accountId: undefined, payload: {} }), /who is signed in/);
  site.permissionCheckStatus = 503;
  await assert.rejects(triggerShortage({ client, kv, accountId: 'acc-pharmacist', payload: {} }), /Could not check Jira permissions/);
  assert.equal(site.issues.length, 0);
});

test('trigger shortage: asks for the seed before checking permissions on an unseeded site', async () => {
  const { site, client } = fakeSite();
  await assert.rejects(triggerShortage({ client, kv: memoryKv(), accountId: 'acc-pharmacist', payload: {} }), /Seed the demo hospital network first/);
  assert.equal(site.calls.filter((c) => c.includes('permissions/check')).length, 0);
});

test('trigger shortage: an FDA payload keeps its source; anything else is a demo trigger', async () => {
  const { site, client, kv } = await seeded();
  await triggerShortage({ client, kv, accountId: 'acc-pharmacist', payload: { source: 'archive', recordDate: '2024-10-09', fdaStatus: 'Currently in Shortage' } });
  assert.ok(site.issues[0].fields.labels.includes('source-archive'));
});
