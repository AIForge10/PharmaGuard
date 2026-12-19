// Owner: P2 · Rovo agents (with P4's record writers). Run: npm test
// One shortage incident must never carry two live plans: approving a new plan supersedes an earlier plan that has no
// transfer done yet (its tasks are closed first) and is refused while an earlier plan is partly carried out.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { approvePlan } from '../../src/p2-rovo/approval/approve-plan.js';
import { makeApproverCheck } from '../../src/p2-rovo/approval/approver-check.js';
import { findTransfer } from '../../src/index.js';
import { makeRecordApprovedPlan } from '../../src/p4-records/record-approved-plan.js';
import { findEarlierPlans, planOfTask } from '../../src/p4-records/jira/earlier-plans.js';
import { runSeed } from '../../src/p4-records/seed/seed-network.js';
import { DEMO_DRUG } from '../../src/p2-rovo/spike/demo-network.js';
import { fakeSite, memoryKv } from '../p4-records/fake-site.mjs';

const OLD = 'TP-6a6acb7d'; // the greedy plan approved on the dev site before the LP solver
const quiet = { log() {} };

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

const leg = (from, fromName, to, toName, units) => ({ from, fromName, to, toName, units, cases: units / 12, transitHours: 2, vehicle: 'tc-van' });
const oldApproval = {
  planId: OLD,
  status: 'approved',
  drugId: DEMO_DRUG.id,
  drugName: DEMO_DRUG.name,
  legs: [leg('H4', 'Hillcrest', 'H1', 'Northside', 120), leg('H3', 'Lakeview', 'H2', 'Riverside', 96)],
  outcome: [],
  approvedBy: 'acc-pharmacist',
  approvedAt: '2026-12-16T11:53:34.000Z',
  channel: 'rovo',
};

/** A seeded site where the old plan is already approved and written: incident PGS-1, tasks PGS-2 and PGS-3, a brief. */
async function siteWithOldPlan(opts) {
  const { site, client } = fakeSite(opts);
  const kv = memoryKv();
  assert.equal((await runSeed({ client, kv, accountId: 'acc-lead' })).done, true);
  const record = makeRecordApprovedPlan({ client, kv, log: quiet, sleep: async () => {} });
  const old = await record(oldApproval);
  assert.deepEqual(old.tasks.map((t) => t.key), ['PGS-2', 'PGS-3']);
  const store = memoryStore();
  await store.set(`approval:${OLD}`, { ...oldApproval, records: old });
  const writers = { recordApprovedPlan: record, checkEarlierPlans: ({ drugId, planId }) => findEarlierPlans({ client, kv, drugId, planId }) };
  const planId = (await findTransfer({})).planId;
  const approve = (s = store) =>
    approvePlan({ planId, approverAccountId: 'acc-pharmacist', channel: 'map', store: s, writers, checkApprover: makeApproverCheck({ client, kv }), now: () => '2026-12-19T09:00:00.000Z' });
  const issue = (key) => site.issues.find((i) => i.key === key);
  return { site, client, kv, store, planId, approve, issue, record };
}

test('approving a new plan supersedes the earlier one: its tasks are closed first, then the new tasks are written', async () => {
  const { site, store, planId, approve, issue } = await siteWithOldPlan();
  const r = await approve();
  assert.equal(r.approved, true, r.error);
  assert.deepEqual(r.records.superseded, { planIds: [OLD], closed: ['PGS-2', 'PGS-3'], notClosed: [] });
  assert.match(r.answer, new RegExp(`Superseded ${OLD}: closed its transfer tasks PGS-2, PGS-3\\.`));

  // Old tasks: a comment saying why, then closed as Won't Do (preferred over a plain Done).
  for (const key of ['PGS-2', 'PGS-3']) {
    assert.equal(issue(key).status, 'done');
    assert.equal(issue(key).transitionedTo, "Won't Do");
    const comment = site.comments.find((c) => c.key === key);
    assert.match(JSON.stringify(comment.body), new RegExp(`Superseded by plan ${planId}`));
    assert.match(JSON.stringify(comment.body), /Do not move stock for this task/);
    assert.equal(comment.internal, true, 'the superseded note is an internal comment, never public (#83)');
  }
  // Closed before the new tasks were created.
  const firstNewCreate = site.calls.findIndex((c, i) => c === 'jira POST /rest/api/3/issue' && i > site.calls.indexOf('jira POST /rest/api/3/issue/PGS-3/transitions'));
  assert.ok(firstNewCreate > 0, 'new tasks are created after the old ones are closed');
  // New plan: four open tasks on the same incident; the incident comment and new brief name the superseded plan.
  const newTasks = r.records.tasks.map((t) => t.key);
  assert.deepEqual(newTasks, ['PGS-4', 'PGS-5', 'PGS-6', 'PGS-7']);
  assert.ok(newTasks.every((k) => issue(k).status === 'new'));
  const incidentComment = site.comments.filter((c) => c.key === 'PGS-1').at(-1);
  assert.match(JSON.stringify(incidentComment.body), new RegExp(`Supersedes ${OLD}: closed PGS-2, PGS-3`));
  const newBrief = site.pages.find((p) => p.title.includes(planId));
  assert.match(newBrief.body.value, new RegExp(`<strong>Supersedes:</strong> ${OLD}`));
  const oldBrief = site.pages.find((p) => p.title.includes(OLD));
  assert.match(oldBrief.body.value, /^<ac:structured-macro ac:name="warning">/);
  assert.match(oldBrief.body.value, new RegExp(`Plan ${OLD} was replaced by plan ${planId}`));
  assert.equal(oldBrief.version.number, 2);

  // The old approval in this installation is marked superseded; asking to approve it again says so.
  const saved = store.data.get(`approval:${OLD}`);
  assert.equal(saved.status, 'superseded');
  assert.equal(saved.supersededBy, planId);
  assert.deepEqual(store.data.get(`approval:${planId}`).supersedes.planIds, [OLD]);
  const again = await approvePlan({ planId: OLD, approverAccountId: 'acc-pharmacist', channel: 'rovo', store });
  assert.equal(again.approved, false);
  assert.equal(again.superseded, true);
  assert.match(again.error, new RegExp(`superseded by ${planId}`));
});

test('an earlier plan that is partly carried out blocks a new approval, and nothing is written', async () => {
  const { site, store, planId, approve, issue } = await siteWithOldPlan();
  issue('PGS-2').status = 'done'; // the receiving pharmacist confirmed one transfer
  const issuesBefore = site.issues.length;
  const r = await approve();
  assert.equal(r.approved, false);
  assert.match(r.error, new RegExp(`^Nothing was approved\\. ${OLD} on PGS-1 is partly carried out: PGS-2 is done but PGS-3 is still open\\.`));
  assert.match(r.error, /could move it twice/);
  assert.equal(store.data.has(`approval:${planId}`), false, 'no approval saved');
  assert.equal(site.issues.length, issuesBefore, 'no new tasks');
  assert.equal(issue('PGS-3').status, 'new', 'the old open task is left for the pharmacists');

  // Once the rest of the old plan is done, it is finished: the new plan is approved without superseding anything.
  issue('PGS-3').status = 'done';
  const ok = await approve();
  assert.equal(ok.approved, true, ok.error);
  assert.equal(ok.records.superseded, null);
  assert.equal(store.data.get(`approval:${OLD}`).status, 'approved');
});

test('open tasks of the same plan (approved from the other installation) block a second approval', async () => {
  const { site, approve, planId } = await siteWithOldPlan();
  for (const key of ['PGS-2', 'PGS-3']) site.issues.find((i) => i.key === key).status = 'done';
  const first = await approve();
  assert.equal(first.approved, true, first.error);
  const createdBefore = site.issues.length;
  // The other installation has its own Forge storage: no saved approval there, but the Jira tasks are shared.
  const r = await approve(memoryStore());
  assert.equal(r.approved, false);
  assert.match(r.error, new RegExp(`${planId} is already approved on PGS-1: its transfer tasks PGS-4, PGS-5, PGS-6, PGS-7 are open`));
  assert.equal(site.issues.length, createdBefore);
});

test('a plan whose tasks are all done is not approved again from the other installation (#77)', async () => {
  const { site, approve, planId, issue } = await siteWithOldPlan();
  for (const key of ['PGS-2', 'PGS-3']) issue(key).status = 'done';
  const first = await approve();
  assert.equal(first.approved, true, first.error);
  const tasks = first.records.tasks.map((t) => t.key);
  for (const key of tasks) issue(key).status = 'done'; // every transfer of the plan is carried out
  const createdBefore = site.issues.length;
  const commentsBefore = site.comments.length;
  // The other installation has its own Forge storage, so it has no saved approval for this plan.
  const r = await approve(memoryStore());
  assert.equal(r.approved, false);
  assert.match(r.error, new RegExp(`^Nothing was approved\\. ${planId} is already approved and carried out on PGS-1: its transfer tasks ${tasks.join(', ')} are all done\\.`));
  assert.match(r.error, /move the same stock twice/);
  assert.equal(site.issues.length, createdBefore, 'no second set of tasks');
  assert.equal(site.comments.length, commentsBefore, 'nothing written');
});

test('superseded tasks stay closed when a reopen-on-public-comment rule exists: the note is internal (#83)', async () => {
  const { approve, issue } = await siteWithOldPlan({ reopenOnComment: 'public' });
  const r = await approve();
  assert.equal(r.approved, true, r.error);
  assert.deepEqual(r.records.superseded.closed, ['PGS-2', 'PGS-3']);
  for (const key of ['PGS-2', 'PGS-3']) {
    assert.equal(issue(key).status, 'done');
    assert.equal(issue(key).reopenedTimes ?? 0, 0, 'the rule never fired');
  }
});

test('a task an automation rule reopens right after closing is closed again, and only then reported closed (#83)', async () => {
  const { site, approve, issue } = await siteWithOldPlan({ reopenOnComment: 'any' });
  const r = await approve();
  assert.equal(r.approved, true, r.error);
  assert.deepEqual(r.records.superseded.closed, ['PGS-2', 'PGS-3']);
  for (const key of ['PGS-2', 'PGS-3']) {
    assert.equal(issue(key).reopenedTimes, 1, 'the rule reopened it once');
    assert.equal(issue(key).status, 'done', 'closed again, and it stayed closed');
    assert.equal(site.comments.filter((c) => c.key === key).length, 1, 'closed again without a second comment');
  }
  const incidentComment = site.comments.filter((c) => c.key === 'PGS-1').at(-1);
  assert.match(JSON.stringify(incidentComment.body), /closed PGS-2, PGS-3, so stock moves only once/);
});

test("a task that keeps being reopened is never reported closed, and the message says so (#83)", async () => {
  const { site, approve, issue } = await siteWithOldPlan({ reopenEveryClose: true });
  const r = await approve();
  assert.equal(r.approved, true, r.error);
  assert.deepEqual(r.records.superseded.closed, []);
  assert.deepEqual(r.records.superseded.notClosed.map((t) => t.key), ['PGS-2', 'PGS-3']);
  assert.match(r.records.superseded.notClosed[0].error, /reopened right after closing/);
  assert.match(r.answer, /Could not close PGS-2, PGS-3 .*close them by hand so no stock moves under the old plan/);
  assert.equal(issue('PGS-2').status, 'indeterminate');
  const incidentComment = site.comments.filter((c) => c.key === 'PGS-1').at(-1);
  assert.doesNotMatch(JSON.stringify(incidentComment.body), /closed PGS-2/, 'the incident comment never claims a reopened task is closed');
});

test("nothing is approved when Jira can't say what is already on the incident", async () => {
  const { site, store, planId, approve } = await siteWithOldPlan();
  site.issueGetStatus = 500;
  const r = await approve();
  assert.equal(r.approved, false);
  assert.match(r.error, /could not check whether an earlier plan is still open/);
  assert.equal(store.data.has(`approval:${planId}`), false);
});

test("a task the workflow won't close is reported, and the new plan is still written", async () => {
  const { approve, issue } = await siteWithOldPlan({ transitionStatus: 400 });
  const r = await approve();
  assert.equal(r.approved, true, r.error);
  assert.deepEqual(r.records.superseded.closed, []);
  assert.deepEqual(r.records.superseded.notClosed.map((t) => t.key), ['PGS-2', 'PGS-3']);
  assert.match(r.answer, /Could not close PGS-2, PGS-3 .*close them by hand so no stock moves under the old plan/);
  assert.equal(issue('PGS-2').status, 'new');
  assert.equal(r.records.tasks.length, 4);
});

test('a retry after a failed write closes the old tasks once and never duplicates anything', async () => {
  const { site, store, approve } = await siteWithOldPlan();
  const createsBefore = site.issues.length;
  site.failIssueCreateAfter = createsBefore; // the new tasks fail to create
  const failed = await approve();
  assert.equal(failed.approved, true);
  assert.equal(failed.records.status, 'failed');
  assert.equal(site.issues.find((i) => i.key === 'PGS-2').status, 'done', 'old tasks were already closed');
  site.failIssueCreateAfter = Infinity;
  const retried = await approve();
  assert.equal(retried.alreadyApproved, true);
  assert.equal(retried.records.status, 'written');
  assert.deepEqual(retried.records.superseded.closed, ['PGS-2', 'PGS-3']);
  assert.equal(site.comments.filter((c) => c.key === 'PGS-2').length, 1, 'one superseded comment per old task');
  assert.equal(site.issues.length, createsBefore + 4);
  assert.equal(store.data.get(`approval:${OLD}`).status, 'superseded');
});

test('with no incident yet, or the incident resolved, there is nothing to supersede', async () => {
  const { client } = fakeSite();
  const kv = memoryKv();
  await runSeed({ client, kv, accountId: 'acc-lead' });
  assert.deepEqual(await findEarlierPlans({ client, kv, drugId: DEMO_DRUG.id, planId: 'TP-00000000' }), { incidentKey: null, blocked: null, supersede: null });

  const { site, client: c2, kv: kv2 } = await siteWithOldPlan();
  site.issues.find((i) => i.key === 'PGS-1').status = 'done';
  assert.deepEqual(await findEarlierPlans({ client: c2, kv: kv2, drugId: DEMO_DRUG.id, planId: 'TP-00000000' }), { incidentKey: null, blocked: null, supersede: null });
});

test("a task's plan comes from its label, or from its description when the project hides labels", () => {
  assert.equal(planOfTask({ labels: ['pharmaguard', 'drug-transfer', 'plan-tp-6a6acb7d'] }), OLD);
  const description = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: `${OLD} · shortage incident PGS-1` }] }] };
  assert.equal(planOfTask({ labels: [], description }), OLD);
  assert.equal(planOfTask({ labels: [] }), null);
});

test('superseding also works when the project hides labels', async () => {
  const { approve, issue } = await siteWithOldPlan({ labelsHidden: true });
  const r = await approve();
  assert.equal(r.approved, true, r.error);
  assert.deepEqual(r.records.superseded.planIds, [OLD]);
  assert.equal(issue('PGS-2').status, 'done');
});
