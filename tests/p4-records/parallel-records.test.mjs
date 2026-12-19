// Owner: P4 · Records and launch. Issue #64: the approval's writes that don't depend on each other run at the same
// time, so the approve-plan Rovo action stays well under 10 s. Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fakeSite, memoryKv } from './fake-site.mjs';
import { runSeed } from '../../src/p4-records/seed/seed-network.js';
import { makeRecordApprovedPlan, RECORDS_LOG_PREFIX } from '../../src/p4-records/record-approved-plan.js';
import { settleAll } from '../../src/p4-records/settle-all.js';
import { SEED_INVENTORY } from '../../src/p4-records/seed/seed-data.generated.js';
import { P4_KEYS } from '../../src/shared/storage-keys.js';

const DRUG = SEED_INVENTORY.drugs[0];
const leg = (from, to, units) => ({ from, fromName: `Hospital ${from}`, to, toName: `Hospital ${to}`, units, cases: units / 12, transitHours: 2, vehicle: 'tc-van' });
const APPROVAL = {
  planId: 'TP-0000beef',
  status: 'approved',
  drugId: DRUG.id,
  drugName: DRUG.name,
  legs: [leg('H4', 'H1', 84), leg('H3', 'H2', 36), leg('H5', 'H2', 96)],
  outcome: [],
  approvedBy: 'acc-pharmacist',
  approvedAt: '2026-12-16T11:53:34.000Z',
  channel: 'rovo',
  approvalRule: null,
  blockedMovesAvoided: [],
  planner: 'test',
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** A seeded fake site whose every call takes `ms`, and which records which calls were running at the same time. */
async function slowSite({ ms = 5, fail } = {}) {
  const { site, client: fast } = fakeSite();
  const kv = memoryKv();
  const r = await runSeed({ client: fast, kv, accountId: 'acc-lead' });
  assert.equal(r.done, true, JSON.stringify(r.state.errors));

  const running = new Set();
  const overlaps = []; // [call, calls running when it started]
  const wrap = (product) => async (path, o = {}) => {
    const name = `${product} ${o.method ?? 'GET'} ${path.split('?')[0]}`;
    const tag = `${name} #${overlaps.length}`;
    overlaps.push([name, [...running].map((t) => t.replace(/ #\d+$/, ''))]);
    running.add(tag);
    try {
      await sleep(typeof ms === 'function' ? ms(name, o) : ms);
      if (fail?.(name, o)) return { ok: false, status: 500, data: { errorMessages: ['Jira is having a moment'] } };
      return await fast[product](path, o);
    } finally {
      running.delete(tag);
    }
  };
  const client = { route: fast.route, jira: wrap('jira'), confluence: wrap('confluence') };
  return { site, client, kv, overlaps };
}

const startedWith = (overlaps, call, other) => overlaps.some(([c, others]) => c === call && others.includes(other));

test('#64: the transfer tasks are created at the same time', async () => {
  const { client, kv, overlaps } = await slowSite();
  const r = await makeRecordApprovedPlan({ client, kv, log: { log() {} } })(APPROVAL);
  assert.equal(r.status, 'written', r.message);
  assert.ok(startedWith(overlaps, 'jira POST /rest/api/3/issue', 'jira POST /rest/api/3/issue'), 'one create started while another was running');
});

test('#64: links, the incident comment and the Confluence brief run at the same time, after the tasks exist', async () => {
  const { site, client, kv, overlaps } = await slowSite();
  const r = await makeRecordApprovedPlan({ client, kv, log: { log() {} } })(APPROVAL);
  assert.equal(r.status, 'written', r.message);
  const comment = overlaps.find(([c]) => /^jira POST \/rest\/api\/3\/issue\/[^/]+\/comment$/.test(c));
  assert.ok(comment[1].includes('jira POST /rest/api/3/issueLink'), 'the comment started while a link was running');
  assert.ok(overlaps.some(([c, others]) => c.startsWith('confluence') && others.some((o) => o.startsWith('jira POST /rest/api/3/issue'))), 'the brief overlapped the Jira writes');

  // The comment lists every task, so the tasks were all created first.
  assert.equal((JSON.stringify(site.comments[0].body).match(/PGS-\d+/g) ?? []).length, APPROVAL.legs.length);
});

test('#64: the last save holds every record, whichever write finished last', async () => {
  // Uneven delays, so the writes finish in a different order from the one they started in.
  let n = 0;
  const { client, kv } = await slowSite({ ms: () => [9, 1, 6, 3, 8, 2][n++ % 6] });
  const r = await makeRecordApprovedPlan({ client, kv, log: { log() {} } })(APPROVAL);
  assert.equal(r.status, 'written', r.message);
  const saved = await kv.get(P4_KEYS.records(APPROVAL.planId));
  assert.equal(saved.tasks.length, APPROVAL.legs.length);
  assert.ok(saved.tasks.every((t) => t.key && t.linked), JSON.stringify(saved.tasks));
  assert.equal(saved.commented, true);
  assert.ok(saved.brief?.url);
  assert.deepEqual(saved.tasks.map((t) => [t.from, t.to]), APPROVAL.legs.map((l) => [l.from, l.to]), 'task i still belongs to leg i');
});

test('#64: when one create fails, the others finish and are saved before the error is returned', async () => {
  const isSecond = (o) => o.body?.fields?.summary?.includes('Hospital H3');
  let jiraDown = true;
  const { site, client, kv } = await slowSite({
    ms: (name, o) => (name === 'jira POST /rest/api/3/issue' && !isSecond(o) ? 30 : 1), // the others are slower than the failure
    fail: (name, o) => jiraDown && name === 'jira POST /rest/api/3/issue' && isSecond(o),
  });
  const record = makeRecordApprovedPlan({ client, kv, log: { log() {} } });
  await assert.rejects(record(APPROVAL), /Create the transfer task H3 → H2/);
  const saved = await kv.get(P4_KEYS.records(APPROVAL.planId));
  assert.equal(saved.tasks.filter(Boolean).length, APPROVAL.legs.length - 1, 'both slower tasks were saved');
  const issuesBefore = site.issues.length;

  // The retry creates only the missing task.
  jiraDown = false;
  const r = await record(APPROVAL);
  assert.equal(r.status, 'written', r.message);
  assert.equal(site.issues.length, issuesBefore + 1, 'no duplicate incident or tasks');
  assert.equal(r.tasks[0].key, saved.tasks[0].key);
  assert.equal(r.tasks[2].key, saved.tasks[2].key);
});

test('#64: each approval logs one line with the time of every step', async () => {
  const { client, kv } = await slowSite();
  const lines = [];
  await makeRecordApprovedPlan({ client, kv, log: { log: (l) => lines.push(l) } })(APPROVAL);
  assert.equal(lines.length, 1);
  assert.match(lines[0], new RegExp(`^\\${RECORDS_LOG_PREFIX} TP-0000beef: site and access \\d+ ms, incident \\d+ ms, 3 task\\(s\\) \\d+ ms, links, comment and brief \\d+ ms$`));
});

test('#64: a failed approval still logs the steps it finished, and a broken logger changes nothing', async () => {
  const { client, kv } = await slowSite({ fail: (name) => name === 'jira POST /rest/api/3/issue' });
  const lines = [];
  await assert.rejects(makeRecordApprovedPlan({ client, kv, log: { log: (l) => lines.push(l) } })(APPROVAL), /Jira is having a moment/);
  assert.match(lines[0], /: site and access \d+ ms$/);

  const ok = await slowSite();
  const r = await makeRecordApprovedPlan({ client: ok.client, kv: ok.kv, log: { log() { throw new Error('no console'); } } })(APPROVAL);
  assert.equal(r.status, 'written');
});

test('settleAll waits for every promise before throwing the first failure', async () => {
  const finished = [];
  const slow = sleep(20).then(() => finished.push('slow'));
  const failing = Promise.reject(new Error('first'));
  await assert.rejects(settleAll([slow, failing]), /first/);
  assert.deepEqual(finished, ['slow']);
  assert.deepEqual(await settleAll([1, Promise.resolve(2)]), [1, 2]);
});
