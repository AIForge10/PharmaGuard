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
import { incidentSummary } from '../../src/p4-records/jsm/shortage-incident.js';
import { SEED_INVENTORY } from '../../src/p4-records/seed/seed-data.generated.js';
import { findTransfer } from '../../src/p2-rovo/actions/find-transfer.js';
import { approvePlan } from '../../src/p2-rovo/approval/approve-plan.js';
import { makeApproverCheck } from '../../src/p2-rovo/approval/approver-check.js';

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

test('the full approval entry point from the other installation checks PGS and writes records', async () => {
  const { site, client } = fakeSite();
  await runSeed({ client, kv: memoryKv(), accountId: 'acc-lead' });
  const kv = memoryKv();
  const { planId } = await findTransfer({});
  const approve = (approverAccountId) => approvePlan({
    planId, approverAccountId, channel: 'rovo', store: kv,
    writers: { recordApprovedPlan: makeRecordApprovedPlan({ client, kv }) },
    checkApprover: makeApproverCheck({ client, kv }),
  });
  const denied = await approve('acc-stranger');
  assert.equal(denied.approved, false);
  assert.match(denied.error, /CREATE_ISSUES.*PGS/);
  assert.equal(site.issues.length, 0);
  const allowed = await approve('acc-pharmacist');
  assert.equal(allowed.approved, true, allowed.error);
  assert.equal(allowed.records.status, 'written');
  assert.ok(allowed.records.brief?.url);
});

test('a Jira-only seed revisits skipped Confluence steps when access returns', async () => {
  const { site, client } = fakeSite({ confluenceStatus: 403 });
  const kv = memoryKv();
  const first = await runSeed({ client, kv, accountId: 'acc-lead' });
  assert.equal(first.done, true);
  assert.equal(first.state.confluence.available, false);
  site.confluenceStatus = null;
  const denied = await runSeed({ client, kv, accountId: 'acc-pharmacist' });
  assert.equal(denied.failed, true);
  assert.equal(site.pages.length, 0);
  const retry = await runSeed({ client, kv, accountId: 'acc-lead' });
  assert.equal(retry.done, true, JSON.stringify(retry.state.errors));
  assert.equal(retry.state.confluence.available, true);
  assert.equal(site.projects.length, 1);
  assert.equal(site.pages.length, 5);
  assert.equal((await resolveSite({ client, kv })).space.key, 'PGPOL');
  await runSeed({ client, kv, accountId: 'acc-lead' });
  assert.equal(site.pages.length, 5);
});

test('a repeated approval fills in a previously skipped brief without duplicating Jira records', async () => {
  const { site, client } = fakeSite({ confluenceStatus: 403 });
  const kv = memoryKv();
  await runSeed({ client, kv, accountId: 'acc-lead' });
  const { planId } = await findTransfer({});
  const approvalArgs = {
    planId, approverAccountId: 'acc-pharmacist', channel: 'rovo', store: kv,
    checkApprover: makeApproverCheck({ client, kv }),
    writers: { recordApprovedPlan: makeRecordApprovedPlan({ client, kv }) },
  };
  const first = await approvePlan(approvalArgs);
  assert.equal(first.records.status, 'written');
  assert.equal(first.records.brief, null);
  const counts = [site.issues.length, site.links.length, site.comments.length];

  site.confluenceStatus = 500;
  const unavailable = await approvePlan(approvalArgs);
  assert.equal(unavailable.records.status, 'written');
  assert.equal(unavailable.records.brief, null);
  assert.equal(unavailable.records.incident.key, first.records.incident.key);
  assert.deepEqual(unavailable.records.tasks, first.records.tasks);

  site.confluenceStatus = null;
  await runSeed({ client, kv, accountId: 'acc-lead' });
  const again = await approvePlan(approvalArgs);
  assert.equal(again.alreadyApproved, true);
  assert.ok(again.records.brief?.url);
  assert.deepEqual([site.issues.length, site.links.length, site.comments.length], counts);
});

test('two installations reuse the shared incident ID even with hidden labels and a stale search index', async () => {
  const { site, client } = fakeSite({ labelsHidden: true });
  const jira = memoryKv();
  await runSeed({ client, kv: jira, accountId: 'acc-lead' });
  const first = await triggerShortage({ client, kv: jira, accountId: 'acc-pharmacist', payload: {} });
  const staleSearch = {
    ...client,
    jira: (path, options) => String(path).includes('/search/jql')
      ? Promise.resolve({ ok: true, status: 200, data: { issues: [] } })
      : client.jira(path, options),
  };
  const second = await triggerShortage({ client: staleSearch, kv: memoryKv(), accountId: 'acc-pharmacist', payload: {} });
  assert.equal(second.key, first.key);
  assert.equal(second.created, false);
  assert.equal(site.issues.length, 1);
});

test('an incident created before the shared registry without any labels is recovered by its summary', async () => {
  const { site, client } = fakeSite();
  await runSeed({ client, kv: memoryKv(), accountId: 'acc-lead' });
  const legacy = await client.jira(client.route`/rest/api/3/issue`, {
    method: 'POST',
    body: { fields: { project: { key: 'PGS' }, issuetype: { id: '3' }, summary: incidentSummary(DRUG, 2) } },
  });
  const incident = await triggerShortage({ client, kv: memoryKv(), accountId: 'acc-pharmacist', payload: {} });
  assert.equal(incident.key, legacy.data.key);
  assert.equal(incident.created, false);
  assert.equal(site.issues.length, 1);
});

test('concurrent installations cannot both create an incident after observing an empty search', async () => {
  const { site, client } = fakeSite();
  await runSeed({ client, kv: memoryKv(), accountId: 'acc-lead' });
  let enteredCreate;
  let releaseCreate;
  const creating = new Promise((resolve) => { enteredCreate = resolve; });
  const continueCreate = new Promise((resolve) => { releaseCreate = resolve; });
  const slow = {
    ...client,
    jira: async (path, options) => {
      if (String(path) === '/rest/api/3/issue' && options?.method === 'POST') {
        enteredCreate();
        await continueCreate;
      }
      return client.jira(path, options);
    },
  };
  const jira = memoryKv();
  const confluence = memoryKv();
  const args = { client, accountId: 'acc-pharmacist', payload: {} };
  const first = triggerShortage({ ...args, client: slow, kv: jira });
  await creating;
  try {
    await assert.rejects(triggerShortage({ ...args, kv: confluence }), /creation is in progress/);
    assert.equal(site.issues.length, 0);
  } finally {
    releaseCreate();
    await first;
  }
  const opened = await first;
  const second = await triggerShortage({ ...args, kv: confluence });
  assert.equal(second.key, opened.key);
  assert.equal(site.issues.length, 1);
});

test('a lost creation response is recovered when Jira search catches up, without another creation', async () => {
  const { site, client } = fakeSite();
  await runSeed({ client, kv: memoryKv(), accountId: 'acc-lead' });
  let indexLag = true;
  const interrupted = {
    ...client,
    jira: async (path, options) => {
      if (String(path).includes('/search/jql') && indexLag) return { ok: true, status: 200, data: { issues: [] } };
      const response = await client.jira(path, options);
      if (String(path) === '/rest/api/3/issue' && options?.method === 'POST') throw new Error('connection lost after create');
      return response;
    },
  };
  const args = { client: interrupted, accountId: 'acc-pharmacist', payload: {} };
  await assert.rejects(triggerShortage({ ...args, kv: memoryKv() }), /connection lost/);
  assert.equal(site.issues.length, 1);
  await assert.rejects(triggerShortage({ ...args, kv: memoryKv() }), /result is unconfirmed/);
  assert.equal(site.issues.length, 1);
  indexLag = false;
  const recovered = await triggerShortage({ ...args, kv: memoryKv() });
  assert.equal(recovered.key, site.issues[0].key);
  assert.equal(recovered.created, false);
  assert.equal(site.issues.length, 1);
});

test('a failed shared-record write is recovered from the local incident ID even with stale search', async () => {
  const { site, client } = fakeSite();
  const kv = memoryKv();
  await runSeed({ client, kv, accountId: 'acc-lead' });
  const args = { kv, accountId: 'acc-pharmacist', payload: {} };
  const first = await triggerShortage({ ...args, client });
  site.issues.find((issue) => issue.key === first.key).status = 'done';
  let failSharedSave = true;
  const interrupted = {
    ...client,
    jira: async (path, options) => {
      if (String(path).includes('/search/jql')) return { ok: true, status: 200, data: { issues: [] } };
      if (failSharedSave && options?.method === 'PUT' && String(path).endsWith(`properties/pharmaguard.incident.${DRUG.id}`)) {
        return { ok: false, status: 503, data: { message: 'Shared property service unavailable' } };
      }
      return client.jira(path, options);
    },
  };
  await assert.rejects(triggerShortage({ ...args, client: interrupted }), /Save the shared shortage incident/);
  assert.equal(site.issues.length, 2);
  failSharedSave = false;
  const recovered = await triggerShortage({ ...args, client: interrupted });
  assert.equal(recovered.key, site.issues[1].key);
  assert.equal(recovered.created, false);
  assert.equal(site.issues.length, 2);
});
