// Area: Rovo agents (with the records module's seed and record writers). Run: npm test
// #82: PharmaGuard is installed twice on a site, in Jira and in Confluence. Each installation has its own Rovo agent
// (both named after the same manifest entry) and its own Forge storage, but they share the site's Jira. Testers can't
// tell the two agents apart, so both must give the same answers: the same seeded network, and the same approval status
// for a plan approved from either one.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { approvePlan } from '../../src/p2-rovo/approval/approve-plan.js';
import { makeApproverCheck } from '../../src/p2-rovo/approval/approver-check.js';
import { findTransfer } from '../../src/p2-rovo/actions/find-transfer.js';
import { loadNetwork, networkFromSeed, networkSeededElsewhere, siteHasSeed } from '../../src/p2-rovo/network/network-source.js';
import { approvalFromJira, approvalOnJira, earlierPlanOnJira, isoFromJira } from '../../src/p2-rovo/approval/approval-on-jira.js';
import { makeRecordApprovedPlan } from '../../src/p4-records/record-approved-plan.js';
import { findEarlierPlans, findPlanTasks } from '../../src/p4-records/jira/earlier-plans.js';
import { runSeed } from '../../src/p4-records/seed/seed-network.js';
import { SEED_INVENTORY, SEED_NETWORK } from '../../src/p4-records/seed/seed-data.generated.js';
import { DEMO_DRUG } from '../../src/p2-rovo/spike/demo-network.js';
import { P4_KEYS } from '../../src/shared/storage-keys.js';
import { fakeSite, memoryKv } from '../p4-records/fake-site.mjs';

const OLD = 'TP-6a6acb7d';
const OLD_APPROVAL = {
  planId: OLD,
  status: 'approved',
  drugId: DEMO_DRUG.id,
  drugName: DEMO_DRUG.name,
  legs: [
    { from: 'H4', fromName: 'Hillcrest Regional', to: 'H1', toName: 'Northside General', units: 120, cases: 10, transitHours: 3, vehicle: 'tc-van' },
    { from: 'H3', fromName: 'Lakeview Community Hospital', to: 'H2', toName: 'Riverside Medical Center', units: 96, cases: 8, transitHours: 2.5, vehicle: 'tc-van' },
  ],
  outcome: [],
  approvedBy: 'acc-pharmacist',
  approvedAt: '2026-12-16T11:53:34.000Z',
  channel: 'rovo',
};

const quiet = { log() {}, warn() {} };
const NOW = () => '2026-12-19T09:30:00.000Z';

function memoryStore() {
  const data = new Map();
  return {
    data,
    async get(key) {
      return data.has(key) ? structuredClone(data.get(key)) : undefined;
    },
    async set(key, value, options) {
      if (options?.keyPolicy === 'FAIL_IF_EXISTS' && data.has(key)) throw new Error('key exists');
      data.set(key, structuredClone(value));
    },
  };
}

/** One site, two installations: each has its own Forge storage (kv for records, store for approvals), one shared Jira. */
async function siteWithTwoInstallations({ seed = true } = {}) {
  const { site, client } = fakeSite();
  const install = (name) => {
    const kv = memoryKv();
    const store = memoryStore();
    const deps = {
      loadNet: () => loadNetwork({ get: (key) => kv.get(key), siteSeeded: () => siteHasSeed(client) }),
      getApproval: (planId) => store.get(`approval:${planId}`),
      fromJira: (args) => approvalOnJira({ ...args, client, kv }),
      earlierFromJira: (args) => earlierPlanOnJira({ ...args, client, kv }),
    };
    const ask = (payload = {}) => findTransfer(payload, undefined, deps);
    const approve = (planId) =>
      approvePlan({
        planId,
        approverAccountId: 'acc-pharmacist',
        channel: name === 'jira' ? 'map' : 'rovo',
        store,
        now: NOW,
        loadNet: deps.loadNet,
        writers: {
          recordApprovedPlan: makeRecordApprovedPlan({ client, kv, log: quiet, sleep: async () => {} }),
          checkEarlierPlans: ({ drugId, planId: id }) => findEarlierPlans({ client, kv, drugId, planId: id }),
        },
        checkApprover: makeApproverCheck({ client, kv }),
      });
    return { name, kv, store, ask, approve, loadNet: deps.loadNet };
  };
  const jira = install('jira');
  const confluence = install('confluence');
  if (seed) assert.equal((await runSeed({ client, kv: jira.kv, accountId: 'acc-lead' })).done, true, 'seeded from Jira');
  return { site, client, jira, confluence };
}

test('the installation that did not run the seed uses the same seeded network', async () => {
  const { jira, confluence } = await siteWithTwoInstallations();
  assert.equal(await confluence.kv.get(P4_KEYS.network), undefined, "the Confluence installation's storage has no seed");
  const fromJira = await jira.ask();
  const fromConfluence = await confluence.ask();
  assert.match(fromJira.networkSource, /this site's seeded network/);
  assert.equal(fromConfluence.networkSource, "Stock and routes from this site's seeded network.");
  assert.equal(fromConfluence.planId, fromJira.planId, 'same network, same plan');
  assert.deepEqual(fromConfluence.legs, fromJira.legs);
  assert.deepEqual(fromConfluence.outcome, fromJira.outcome);
});

test("the bundled seed data is exactly what the seed stores, so 'seeded elsewhere' has the same numbers", () => {
  const stored = networkFromSeed({ network: SEED_NETWORK, inventory: SEED_INVENTORY, seededAt: '2026-12-17T09:00:00.000Z' });
  const elsewhere = networkSeededElsewhere();
  assert.equal(elsewhere.seeded, true);
  for (const key of ['drug', 'hospitals', 'routes', 'safetyStockDays']) assert.deepEqual(elsewhere[key], stored[key], key);
});

test('before anyone seeds the site, both installations say so and use the built-in copy', async () => {
  const { jira, confluence } = await siteWithTwoInstallations({ seed: false });
  for (const inst of [jira, confluence]) {
    const r = await inst.ask();
    assert.match(r.networkSource, /built-in demo network, because this site has not been seeded yet/, inst.name);
    assert.equal(r.status, 'proposed');
  }
  const failing = await loadNetwork({ get: async () => undefined, siteSeeded: async () => { throw new Error('Jira down'); } });
  assert.equal(failing.seeded, false, "Jira can't be read: not seeded, as before");
});

for (const [approver, other] of [['jira', 'confluence'], ['confluence', 'jira']]) {
  test(`a plan approved from the ${approver} installation shows as approved from the ${other} one too`, async () => {
    const inst = await siteWithTwoInstallations();
    const by = inst[approver];
    const seen = inst[other];
    const { planId } = await by.ask();
    assert.equal((await seen.ask()).status, 'proposed', 'nothing approved yet');

    const ok = await by.approve(planId);
    assert.equal(ok.approved, true);
    assert.equal(ok.records.status, 'written');
    assert.equal(seen.store.data.size, 0, `the ${other} installation's storage has no approval`);

    const r = await seen.ask();
    assert.equal(r.status, 'approved');
    assert.equal(r.planId, planId);
    assert.deepEqual(r.approval.records.tasks.map((t) => t.key), ok.records.tasks.map((t) => t.key));
    assert.equal(r.approval.records.incident.key, ok.records.incident.key);
    assert.match(r.approval.records.incident.url, /^https:\/\/demo\.atlassian\.net\/browse\/PGS-\d+$/);
    // Both agents show the same records: the same tasks, with the same hospitals, as the map lists them.
    const own = await by.ask();
    assert.equal(own.status, 'approved');
    const tasksOf = (x) => x.approval.records.tasks.map((t) => `${t.key} ${t.from}->${t.to} ${t.fromName} → ${t.toName} ${t.url}`);
    assert.deepEqual(tasksOf(r), tasksOf(own));
    assert.deepEqual(r.approval.records.incident, own.approval.records.incident);
    assert.ok(tasksOf(r).every((t) => !t.includes('undefined')), 'every task names its hospitals');
    assert.equal(r.approval.approvedAt, '2026-12-19T09:30:12.345Z', "when the plan's first task was created");
    assert.equal(r.approval.channel, null, "how it was approved isn't recorded in Jira");
    assert.match(r.answer, new RegExp(`^Plan ${planId}: .* It is already approved \\(19 Dec 2026, 09:30 UTC\\)\\. The receiving pharmacists confirm on the Jira tasks ${ok.records.tasks.map((t) => t.key).join(', ')} \\(incident ${ok.records.incident.key}\\)`));
    assert.doesNotMatch(JSON.stringify(r), /acc-pharmacist/, 'who approved is never returned');

    const again = await seen.approve(planId);
    assert.match(again.error, /cannot verify a Confluence brief/);
    assert.equal(again.approved, false, 'approving it again from the other installation writes nothing');
    assert.match(again.error, /already approved on PGS-\d+/);
  });
}

test('findPlanTasks: nothing before the site is seeded or before the plan has tasks; Jira errors are thrown', async () => {
  const unseeded = fakeSite();
  assert.equal(await findPlanTasks({ client: unseeded.client, kv: memoryKv(), drugId: 'x', planId: 'TP-00000000' }), null);
  const { client, jira } = await siteWithTwoInstallations();
  const { planId } = await jira.ask();
  const drugId = (await jira.ask()).legs.length ? SEED_INVENTORY.drugs.find((d) => d.demoShortage).id : null;
  assert.equal(await findPlanTasks({ client, kv: memoryKv(), drugId, planId }), null, 'no incident yet');
  await jira.approve(planId);
  const found = await findPlanTasks({ client, kv: memoryKv(), drugId, planId });
  assert.equal(found.tasks.length, (await jira.ask()).legs.length);
  assert.equal(await findPlanTasks({ client, kv: memoryKv(), drugId, planId: 'TP-00000000' }), null, "another plan's tasks don't count");
});

test("find-transfer keeps 'proposed' when Jira can't be read", async () => {
  const r = await findTransfer({}, undefined, {
    getApproval: async () => undefined,
    fromJira: async () => {
      throw new Error('Jira down');
    },
    earlierFromJira: async () => {
      throw new Error('Jira down');
    },
  });
  assert.equal(r.status, 'proposed');
  assert.equal(r.earlierPlan, null);
  assert.match(r.answer, /not yet approved/);
});

test('both installations warn the same way when approving a new plan would replace an earlier live plan', async () => {
  const { client, jira, confluence } = await siteWithTwoInstallations();
  // An earlier plan is approved on the site and its transfer tasks are still open on the incident.
  const record = makeRecordApprovedPlan({ client, kv: jira.kv, log: quiet, sleep: async () => {} });
  const old = await record(OLD_APPROVAL);
  assert.equal(old.tasks.length, 2);

  const fromJira = await jira.ask();
  const fromConfluence = await confluence.ask();
  for (const [name, r] of [['jira', fromJira], ['confluence', fromConfluence]]) {
    assert.equal(r.status, 'proposed', name);
    assert.equal(r.earlierPlan.action, 'replaces', name);
    assert.deepEqual(r.earlierPlan.planIds, [OLD], name);
    assert.deepEqual(r.earlierPlan.openTasks, old.tasks.map((t) => t.key), name);
    assert.match(
      r.answer,
      new RegExp(`Approving this plan replaces earlier plan ${OLD} on PGS-1: its open transfer tasks ${old.tasks.map((t) => t.key).join(', ')} will be closed first`),
      name
    );
  }
  assert.deepEqual(fromConfluence.earlierPlan, fromJira.earlierPlan);
  assert.equal(fromConfluence.answer, fromJira.answer);
});

test('approvalFromJira and isoFromJira', () => {
  assert.equal(isoFromJira('2026-12-19T09:30:12.345+0000'), '2026-12-19T09:30:12.345Z');
  assert.equal(isoFromJira('2026-12-19T15:00:00.000+0530'), '2026-12-19T09:30:00.000Z');
  assert.equal(isoFromJira(null), null);
  assert.equal(isoFromJira('soon'), null);
  const legs = [{ from: 'H4', fromName: 'Hillcrest Regional', to: 'H1', toName: 'Northside General' }];
  const a = approvalFromJira({
    planId: 'TP-1',
    base: 'https://x.atlassian.net',
    legs,
    found: {
      incidentKey: 'PGS-1',
      tasks: [
        { key: 'PGS-3', summary: 'Transfer 444 bags (37 cases): Hillcrest Regional → Northside General', created: '2026-12-19T09:31:00.000+0000' },
        { key: 'PGS-2', summary: 'Renamed by someone', created: '2026-12-19T09:30:00.000+0000' },
      ],
    },
  });
  assert.equal(a.approvedAt, '2026-12-19T09:30:00.000Z', 'the earliest task');
  assert.deepEqual(a.records.tasks[0], { key: 'PGS-3', url: 'https://x.atlassian.net/browse/PGS-3', from: 'H4', to: 'H1', fromName: 'Hillcrest Regional', toName: 'Northside General' });
  assert.equal(a.records.tasks[1].fromName, undefined, 'a renamed task still links, without hospital names');
  assert.equal(a.records.incident.url, 'https://x.atlassian.net/browse/PGS-1');
});

test('a written local approval cannot hide a replacement in the other installation', async () => {
  const { jira, confluence, client } = await siteWithTwoInstallations();
  const { planId } = await jira.ask();
  const current = await jira.approve(planId);
  const record = makeRecordApprovedPlan({ client, kv: jira.kv, log: quiet, sleep: async () => {} });
  const supersedes = (await findEarlierPlans({ client, kv: jira.kv, drugId: DEMO_DRUG.id, planId: OLD })).supersede;
  assert.equal(supersedes.tasks.length, current.records.tasks.length);
  await record({ ...OLD_APPROVAL, supersedes });
  for (const install of [jira, confluence]) {
    const result = await install.ask();
    assert.equal(result.status, 'superseded');
    assert.equal(result.approval.supersededBy, OLD);
  }
});

test('brief repair writes only the Confluence brief, from either installation, and never Jira records', async () => {
  const { repairBrief } = await import('../../src/p2-rovo/approval/repair-brief.js');
  const { currentPlanWithId } = await import('../../src/p2-rovo/approval/approve-plan.js');
  const { site, client, jira, confluence } = await siteWithTwoInstallations();
  const { planId } = await jira.ask();
  site.confluenceStatus = 403;
  const first = await jira.approve(planId);
  assert.equal(first.records.brief, null);
  site.confluenceStatus = null;
  const counts = () => [site.issues.length, site.links.length, site.comments.length];
  const before = counts();
  const repair = (install, id = planId) => repairBrief({
    client, kv: install.store, accountId: 'acc-pharmacist', planId: id,
    planFor: (pid) => currentPlanWithId(pid, { loadNet: install.loadNet }),
  });
  // No saved approval in the Confluence installation: it rebuilds the brief from the current plan and Jira's tasks.
  const rebuilt = await repair(confluence);
  assert.ok(rebuilt.records?.brief?.url, rebuilt.error);
  assert.equal(await confluence.store.get(`approval:${planId}`), undefined, 'the repair saves no approval');
  // The installation that saved the approval finds the same page (ensurePage by title), never a second one.
  const result = await repair(jira);
  assert.equal(result.records.brief.id, rebuilt.records.brief.id);
  assert.equal((await repair(jira)).records.brief.url, result.records.brief.url);
  assert.deepEqual(counts(), before);
  assert.equal((await jira.ask()).approval.records.brief.id, result.records.brief.id);
  assert.deepEqual((await confluence.ask()).approval.records.brief, { id: result.records.brief.id, url: result.records.brief.url });
  // A plan that isn't the current one is refused, and nothing is written.
  assert.equal((await repair(confluence, 'TP-00000000')).approved, false);
  site.confluenceStatus = 503;
  const unavailable = await confluence.ask();
  assert.equal(unavailable.status, 'approved');
  assert.equal(unavailable.approval.records.brief, null);
  assert.match(unavailable.answer, /No matching Confluence brief/);
  assert.deepEqual(counts(), before);
});
