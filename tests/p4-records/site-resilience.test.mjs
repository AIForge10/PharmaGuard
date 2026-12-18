// Owner: P4 · Records and launch. Run: npm test
// Two real-site situations found on Dec 17:
//  - a Jira-only install (free Marketplace listings can't add Confluence): seed and records must work without Confluence
//  - two installations (Jira + Confluence), each with its own storage: the unseeded one must still write records
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fakeSite, memoryKv } from './fake-site.mjs';
import { runSeed, resolveSite } from '../../src/p4-records/seed/seed-network.js';
import { makeRecordApprovedPlan } from '../../src/p4-records/record-approved-plan.js';
import { triggerShortage } from '../../src/p4-records/jsm/trigger-shortage.js';
import { SEED_INVENTORY } from '../../src/p4-records/seed/seed-data.generated.js';

const DRUG = SEED_INVENTORY.drugs[0];
const APPROVAL = {
  planId: 'TP-test0001',
  status: 'approved',
  drugId: DRUG.id,
  drugName: DRUG.name,
  legs: [{ from: 'H3', fromName: 'Lakeview Community Hospital', to: 'H1', toName: 'Northside General', units: 84, cases: 7, transitHours: 1.5, vehicle: 'tc-van' }],
  outcome: [],
  approvedBy: 'acc-pharmacist',
  approvedAt: '2026-12-17T11:00:00.000Z',
  channel: 'rovo',
  approvalRule: null,
  blockedMovesAvoided: [],
  planner: 'test',
};

// ---------- Jira-only install ----------
test('without Confluence the seed still finishes: it skips the policy pages and says why', async () => {
  const { site, client } = fakeSite({ confluenceStatus: 403 });
  const kv = memoryKv();
  const r = await runSeed({ client, kv, accountId: 'acc-lead' });
  assert.equal(r.done, true, JSON.stringify(r.state.errors));
  assert.equal(r.state.confluence.available, false);
  assert.match(r.state.confluence.reason, /not installed/);
  assert.ok(r.log.find((l) => l.step === 'space').info.skipped);
  assert.ok(r.log.find((l) => l.step === 'policyPages').info.skipped);
  assert.equal(site.projects.length, 1, 'the Jira project is still created');
});

test('without Confluence an approval writes the Jira records, no brief, and says so', async () => {
  const { site, client } = fakeSite({ confluenceStatus: 403 });
  const kv = memoryKv();
  await runSeed({ client, kv, accountId: 'acc-lead' });
  const r = await makeRecordApprovedPlan({ client, kv })(APPROVAL);
  assert.equal(r.status, 'written');
  assert.equal(r.brief, null);
  assert.match(r.message, /No Confluence incident brief/);
  assert.equal(site.issues.length, 2, 'incident + 1 task');
  assert.equal(site.links.length, 1);
});

test('a real Confluence error (not "unavailable") still stops the seed', async () => {
  const { client } = fakeSite({ confluenceStatus: 500 });
  const r = await runSeed({ client, kv: memoryKv(), accountId: 'acc-lead' });
  assert.equal(r.done, false);
  assert.equal(r.next, 'space');
});

// ---------- Two installations, separate storage ----------
test('an unseeded installation finds PGS and PGPOL on the site and writes the full records', async () => {
  const { site, client } = fakeSite();
  await runSeed({ client, kv: memoryKv(), accountId: 'acc-lead' }); // seeded from the Jira installation
  const confluenceInstallKv = memoryKv(); // the other installation: empty storage

  const where = await resolveSite({ client, kv: confluenceInstallKv });
  assert.equal(where.from, 'site');
  assert.equal(where.project.key, 'PGS');
  assert.equal(where.space.key, 'PGPOL');

  const r = await makeRecordApprovedPlan({ client, kv: confluenceInstallKv })(APPROVAL);
  assert.equal(r.status, 'written');
  assert.ok(r.brief?.url, 'brief written into the existing space');
  assert.equal(site.projects.length, 1, 'no second project');
  assert.equal(site.spaces.length, 1, 'no second space');
});

test('trigger shortage works from the unseeded installation too', async () => {
  const { site, client } = fakeSite();
  await runSeed({ client, kv: memoryKv(), accountId: 'acc-lead' });
  const incident = await triggerShortage({ client, kv: memoryKv(), accountId: 'acc-pharmacist', payload: {} });
  assert.equal(incident.created, true);
  assert.equal(site.issues.length, 1);
});

test('a site that was never seeded gets the seed message from either installation', async () => {
  const { client } = fakeSite();
  await assert.rejects(resolveSite({ client, kv: memoryKv() }), /Seed the demo hospital network first/);
  await assert.rejects(triggerShortage({ client, kv: memoryKv(), accountId: 'acc-pharmacist', payload: {} }), /Seed the demo hospital network first/);
});

test('two installations never open two incidents for the same drug', async () => {
  const { site, client } = fakeSite();
  await runSeed({ client, kv: memoryKv(), accountId: 'acc-lead' });
  const jiraInstallKv = memoryKv();
  const confluenceInstallKv = memoryKv();

  const fromMap = await triggerShortage({ client, kv: jiraInstallKv, accountId: 'acc-pharmacist', payload: {} });
  const r = await makeRecordApprovedPlan({ client, kv: confluenceInstallKv })(APPROVAL); // approved via the other agent
  assert.equal(fromMap.created, true);
  assert.equal(r.incident.key, fromMap.key, 'the approval reused the incident opened from the map');
  assert.equal(site.issues.filter((i) => i.fields.labels?.includes('drug-shortage')).length, 1);
});

test('a resolved incident is not reused; a new one opens', async () => {
  const { site, client } = fakeSite();
  await runSeed({ client, kv: memoryKv(), accountId: 'acc-lead' });
  const first = await triggerShortage({ client, kv: memoryKv(), accountId: 'acc-pharmacist', payload: {} });
  site.issues.find((i) => i.key === first.key).status = 'done';
  const second = await triggerShortage({ client, kv: memoryKv(), accountId: 'acc-pharmacist', payload: {} });
  assert.equal(second.created, true);
  assert.notEqual(second.key, first.key);
});
