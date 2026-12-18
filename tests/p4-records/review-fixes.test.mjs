// Owner: P4 · Records and launch. Regression tests for the PR #5 review (Dec 16). Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fakeSite, memoryKv } from './fake-site.mjs';
import { runSeed } from '../../src/p4-records/seed/seed-network.js';
import { ensureShortageIncident, incidentDescription, seededSupply } from '../../src/p4-records/jsm/shortage-incident.js';
import { createTransferTasks, taskDescription } from '../../src/p4-records/jira/transfer-tasks.js';
import { makeRecordApprovedPlan } from '../../src/p4-records/record-approved-plan.js';
import { getSeedState } from '../../src/p4-records/seed/seed-network.js';
import { SEED_INVENTORY } from '../../src/p4-records/seed/seed-data.generated.js';
import { P4_KEYS } from '../../src/shared/storage-keys.js';

const DRUG = SEED_INVENTORY.drugs[0];

async function seeded(opts) {
  const { site, client } = fakeSite(opts);
  const kv = memoryKv();
  const r = await runSeed({ client, kv, accountId: 'acc-lead' });
  assert.equal(r.done, true, JSON.stringify(r.state.errors));
  return { site, client, kv };
}

const APPROVAL = {
  planId: 'TP-6a6acb7d',
  status: 'approved',
  drugId: DRUG.id,
  drugName: DRUG.name,
  legs: [
    { from: 'H4', fromName: 'Hillcrest Regional', to: 'H1', toName: 'Northside General', units: 120, cases: 10, transitHours: 3, vehicle: 'tc-van' },
    { from: 'H3', fromName: 'Lakeview Community Hospital', to: 'H2', toName: 'Riverside Medical Center', units: 96, cases: 8, transitHours: 2.5, vehicle: 'tc-van' },
  ],
  outcome: [],
  approvedBy: 'acc-pharmacist',
  approvedAt: '2026-12-16T11:53:34.000Z',
  channel: 'rovo',
  approvalRule: null,
  blockedMovesAvoided: [],
  planner: 'test',
};

// ---------- 1. Duplicate transfer tasks ----------
test('review #1: a link that throws does not create a second task on retry; the retry links it', async () => {
  const { site, client, kv } = await seeded({ linkThrows: 1 });
  const record = makeRecordApprovedPlan({ client, kv });

  const first = await record(APPROVAL);
  assert.equal(site.issues.length, 1 + APPROVAL.legs.length, 'incident + one task per leg');
  assert.equal(site.links.length, APPROVAL.legs.length - 1, 'first link failed');
  assert.match(first.message, /Could not link/);

  const again = await record(APPROVAL);
  assert.equal(site.issues.length, 1 + APPROVAL.legs.length, 'no duplicate task');
  assert.equal(site.links.length, APPROVAL.legs.length, 'the unlinked task is linked on retry');
  assert.deepEqual(again.tasks.map((t) => t.key), first.tasks.map((t) => t.key));
  assert.doesNotMatch(again.message, /Could not link/);
  const saved = await kv.get(P4_KEYS.records(APPROVAL.planId));
  assert.ok(saved.tasks.every((t) => t.linked && !t.linkError));
});

test('review #1: the task is saved before linking, so a crash right after create cannot duplicate it', async () => {
  const { site, client, kv } = await seeded();
  const seed = await getSeedState(kv);
  const incident = await ensureShortageIncident({ client, kv, shortage: { drugId: DRUG.id } });
  const base = 'https://demo.atlassian.net';

  // Simulate the function dying on its second save (the one after linking the first task).
  const snapshots = [];
  let saves = 0;
  const crashingSave = async (tasks) => {
    saves += 1;
    snapshots.push(structuredClone(tasks));
    if (saves === 2) throw new Error('function timed out');
  };
  await assert.rejects(createTransferTasks({ client, approval: APPROVAL, incident, seed, base, save: crashingSave }), /timed out/);
  assert.equal(snapshots[0][0].linked, false, 'first save happened right after create, before linking');
  const issuesAfterCrash = site.issues.length;

  const tasks = await createTransferTasks({ client, approval: APPROVAL, incident, seed, base, done: snapshots[0] });
  assert.equal(tasks[0].key, snapshots[0][0].key, 'same task reused');
  assert.equal(site.issues.length, issuesAfterCrash + APPROVAL.legs.length - 1, 'only the missing leg was created');
  assert.ok(tasks.every((t) => t.linked));
});

// ---------- 2. Duplicate incidents ----------
test('review #2: a transient Jira error while checking the incident does not open a second one', async () => {
  const { site, client, kv } = await seeded();
  const first = await ensureShortageIncident({ client, kv, shortage: { drugId: DRUG.id } });

  site.issueGetStatus = 500;
  await assert.rejects(ensureShortageIncident({ client, kv, shortage: { drugId: DRUG.id } }), /Could not check shortage incident/);
  site.issueGetStatus = 429;
  await assert.rejects(ensureShortageIncident({ client, kv, shortage: { drugId: DRUG.id } }), /Could not check/);
  site.issueGetStatus = null;
  site.issueGetThrows = true;
  await assert.rejects(ensureShortageIncident({ client, kv, shortage: { drugId: DRUG.id } }), /ETIMEDOUT/);
  site.issueGetThrows = false;

  assert.equal(site.issues.length, 1, 'still one incident');
  assert.equal((await kv.get(P4_KEYS.incident(DRUG.id))).key, first.key, 'saved incident kept');
  const again = await ensureShortageIncident({ client, kv, shortage: { drugId: DRUG.id } });
  assert.equal(again.created, false);
  assert.equal(again.key, first.key);
});

test('review #2: a deleted incident (404) is forgotten and a new one opens', async () => {
  const { site, client, kv } = await seeded();
  const first = await ensureShortageIncident({ client, kv, shortage: { drugId: DRUG.id } });
  site.issues.splice(0); // the incident was deleted in Jira: GET returns 404 and search finds nothing
  const second = await ensureShortageIncident({ client, kv, shortage: { drugId: DRUG.id } });
  assert.equal(second.created, true);
  assert.notEqual(second.key, first.key);
});

// ---------- 3. Donating pharmacist ----------
test('review #3: lots and expiry are the donating pharmacist’s job (PG-TR §4.3), not the receiver’s', () => {
  const adf = taskDescription(APPROVAL, APPROVAL.legs[0], 'PGS-1');
  const sections = {};
  let current = null;
  for (const node of adf.content) {
    if (node.type === 'heading') current = node.content[0].text;
    else if (current && node.type === 'bulletList') sections[current] = JSON.stringify(node);
  }
  assert.ok(sections['Donating pharmacist'], 'has a Donating pharmacist section');
  assert.match(sections['Donating pharmacist'], /lot number and expiry date.*PG-TR §4\.3/);
  assert.doesNotMatch(sections['Receiving pharmacist'], /lot|expiry/i);
  assert.match(sections['Receiving pharmacist'], /PG-TR §5\.1/);
});

// ---------- 5. Honest source label ----------
test('review #5: a demo trigger is labelled Demo and shows no FDA status', async () => {
  const supply = seededSupply(DRUG.id);
  const demo = JSON.stringify(incidentDescription({ drug: DRUG, shortage: { source: 'demo', fdaStatus: 'Currently in Shortage' }, supply }));
  assert.match(demo, /Demo trigger \(no FDA record read\)/);
  assert.doesNotMatch(demo, /FDA status/);
  assert.doesNotMatch(demo, /openFDA/);

  const approval = JSON.stringify(incidentDescription({ drug: DRUG, shortage: { source: 'approval' }, supply }));
  assert.doesNotMatch(approval, /FDA status/);

  const live = JSON.stringify(incidentDescription({ drug: DRUG, shortage: { source: 'live', fdaStatus: 'Currently in Shortage', recordDate: '2024-10-09' }, supply }));
  assert.match(live, /FDA status/);
  assert.match(live, /Live openFDA record/);

  const { site, client, kv } = await seeded();
  await ensureShortageIncident({ client, kv, shortage: { drugId: DRUG.id } }); // no source given
  assert.ok(site.issues[0].fields.labels.includes('source-demo'), 'defaults to demo, never claims an FDA source');
});
