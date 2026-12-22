// Area: Records and launch. Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fakeSite, memoryKv } from './fake-site.mjs';
import { runSeed, resetSeedState, SEED_STEPS } from '../../src/p4-records/seed/seed-network.js';
import { ensureShortageIncident, seededSupply } from '../../src/p4-records/jsm/shortage-incident.js';
import { makeRecordApprovedPlan } from '../../src/p4-records/record-approved-plan.js';
import { markdownToStorage, markdownPolicyId } from '../../src/p4-records/confluence/markdown-to-storage.js';
import { SEED_NETWORK, SEED_INVENTORY } from '../../src/p4-records/seed/seed-data.generated.js';
import { renderSeedData } from '../../scripts/build-seed-data.mjs';
import { DEMO_HOSPITALS, DEMO_ROUTES, DEMO_DRUG } from '../../src/p2-rovo/spike/demo-network.js';
import { POLICY_PAGES } from '../../src/p2-rovo/verifier/policy-pages.generated.js';
import { approvePlan } from '../../src/p2-rovo/approval/approve-plan.js';
import { findTransfer } from '../../src/index.js';
import { P4_KEYS } from '../../src/shared/storage-keys.js';

const LEAD = 'acc-lead';

async function seeded(opts) {
  const { site, client } = fakeSite(opts);
  const kv = memoryKv();
  const r = await runSeed({ client, kv, accountId: LEAD });
  assert.equal(r.done, true, JSON.stringify(r.state.errors));
  return { site, client, kv };
}

/** A real approval, produced by the Rovo agent's approve-plan with the records module's writers plugged in. */
async function approveWith(writers) {
  const { planId } = await findTransfer({});
  const data = new Map();
  const store = { get: async (k) => data.get(k), set: async (k, v) => data.set(k, structuredClone(v)) };
  return approvePlan({ planId, approverAccountId: 'acc-pharmacist', channel: 'rovo', store, writers, now: () => '2026-12-16T11:53:34.000Z' });
}

// ---------- seed data ----------
test('generated seed module is up to date with data/seed/*.json', () => {
  const generated = readFileSync(new URL('../../src/p4-records/seed/seed-data.generated.js', import.meta.url), 'utf8');
  assert.equal(generated, renderSeedData(), 'run: npm run build:seed');
});

test("seed network matches the Rovo agent's hospitals, routes and drug (same ids, names, transit times, vehicles)", () => {
  assert.deepEqual(
    SEED_NETWORK.hospitals.map(({ id, name }) => ({ id, name })),
    DEMO_HOSPITALS.map(({ id, name }) => ({ id, name }))
  );
  assert.deepEqual(SEED_NETWORK.routes, DEMO_ROUTES);
  const stock = SEED_INVENTORY.stock.map(({ hospitalId, stockUnits, dailyUseUnits }) => ({ id: hospitalId, stockUnits, dailyUseUnits }));
  assert.deepEqual(stock, DEMO_HOSPITALS.map(({ id, stockUnits, dailyUseUnits }) => ({ id, stockUnits, dailyUseUnits })));
  assert.equal(SEED_INVENTORY.drugs[0].id, DEMO_DRUG.id);
  assert.equal(SEED_INVENTORY.drugs[0].caseSize, 12, 'PG-TR §2.4');
});

test('with no action, exactly two hospitals run out within 48 hours', () => {
  const under48 = seededSupply(DEMO_DRUG.id).filter((r) => r.daysOfSupply * 24 < 48).map((r) => r.hospitalId);
  assert.deepEqual(under48.sort(), ['H1', 'H2']);
});

test('policy Markdown converts to storage format with the sample banner, sections and rules table', () => {
  for (const { markdown } of POLICY_PAGES) {
    const html = markdownToStorage(markdown);
    assert.match(html, /ac:name="info"/);
    assert.match(html, /SAMPLE POLICY/);
    assert.match(html, /<table><tbody><tr><th>Rule ID<\/th>/);
    assert.doesNotMatch(html, /<h1>/, 'title is the page title, not repeated');
    assert.doesNotMatch(html, /\*\*/, 'no raw Markdown bold left');
    assert.ok(markdownPolicyId(markdown), 'each page has a Policy ID');
  }
});

// ---------- seed flow ----------
test('seed creates the space, five pages, the JSM project and picks issue types', async () => {
  const { site, kv } = await seeded();
  const state = await kv.get(P4_KEYS.seedState);
  assert.deepEqual(state.completed, SEED_STEPS);
  assert.equal(site.pages.length, 1 + POLICY_PAGES.length);
  assert.deepEqual(Object.keys(state.pages.policies).sort(), ['PG-CC', 'PG-CS', 'PG-SUB', 'PG-TR']);
  assert.equal(state.project.kind, 'jsm');
  assert.equal(state.issueTypes.incident.name, '[System] Incident');
  assert.equal(state.issueTypes.task.name, 'Task');
  assert.ok((await kv.get(P4_KEYS.network)).network.hospitals.length === 5);
});

test('seed is idempotent: re-running after a reset creates nothing new', async () => {
  const { site, client, kv } = await seeded();
  const before = [site.spaces.length, site.pages.length, site.projects.length];
  await resetSeedState(kv);
  const r = await runSeed({ client, kv, accountId: LEAD });
  assert.equal(r.done, true);
  assert.equal(r.state.project.reused, true);
  assert.deepEqual([site.spaces.length, site.pages.length, site.projects.length], before);
});

test('a site that rejects the simplified JSM templates still gets a JSM project from the classic ITSM template', async () => {
  const { site, kv } = await seeded({
    rejectTemplates: ['com.atlassian.servicedesk:simplified-it-service-management', 'com.atlassian.servicedesk:simplified-general-service-desk-it'],
  });
  const state = await kv.get(P4_KEYS.seedState);
  assert.equal(state.project.kind, 'jsm');
  assert.equal(state.project.templateKey, 'com.atlassian.servicedesk:itil-v2-service-desk-project');
  assert.equal(site.projects.length, 1);
});

test('falls back to a Jira project when JSM templates are rejected', async () => {
  const { kv } = await seeded({
    rejectTemplates: ['com.atlassian.servicedesk:simplified-it-service-management', 'com.atlassian.servicedesk:simplified-general-service-desk-it', 'com.atlassian.servicedesk:itil-v2-service-desk-project'],
    issueTypes: [{ id: '2', name: 'Task', subtask: false }],
  });
  const state = await kv.get(P4_KEYS.seedState);
  assert.equal(state.project.kind, 'jira');
  assert.equal(state.issueTypes.incident.name, 'Task');
});

test('a permission error stops at the project step with a readable message', async () => {
  const { client } = fakeSite({ projectCreateStatus: 403 });
  const kv = memoryKv();
  const r = await runSeed({ client, kv, accountId: LEAD });
  assert.equal(r.done, false);
  assert.equal(r.next, 'project');
  assert.match(r.state.errors[0].message, /permission/);
});

test('seed without a signed-in user stops before creating anything on the site', async () => {
  const { site, client } = fakeSite();
  const r = await runSeed({ client, kv: memoryKv() });
  assert.equal(r.next, 'space');
  assert.match(r.state.errors[0].message, /who is signed in/);
  assert.equal(site.spaces.length + site.projects.length, 0);
});

test('seed stops at its time budget and resumes on the next call', async () => {
  const { client } = fakeSite();
  const kv = memoryKv();
  let t = 0;
  const r1 = await runSeed({ client, kv, accountId: LEAD, now: () => (t += 9000) });
  assert.equal(r1.done, false);
  const r2 = await runSeed({ client, kv, accountId: LEAD });
  assert.equal(r2.done, true);
});

// ---------- shortage incident ----------
test('opens one incident per drug, returns it while open, opens a new one after it is resolved', async () => {
  const { site, client, kv } = await seeded();
  const a = await ensureShortageIncident({ client, kv, shortage: { drugId: DEMO_DRUG.id, source: 'archive', recordDate: '2024-10-09' } });
  assert.equal(a.created, true);
  assert.equal(a.url, `https://demo.atlassian.net/browse/${a.key}`);
  assert.match(a.summary, /2 hospitals below safety stock/);
  assert.equal(site.issues[0].fields.issuetype.id, '3');
  assert.ok(site.issues[0].fields.labels.includes('source-archive'));

  const b = await ensureShortageIncident({ client, kv, shortage: { drugId: DEMO_DRUG.id } });
  assert.equal(b.created, false);
  assert.equal(b.key, a.key);

  site.issues[0].status = 'done';
  const c = await ensureShortageIncident({ client, kv, shortage: { drugId: DEMO_DRUG.id } });
  assert.equal(c.created, true);
  assert.notEqual(c.key, a.key);
});

test('incident creation retries without labels when the screen hides them', async () => {
  const { site, client, kv } = await seeded({ labelsHidden: true });
  const r = await ensureShortageIncident({ client, kv, shortage: { drugId: DEMO_DRUG.id } });
  assert.equal(r.created, true);
  assert.equal(site.issues[0].fields.labels, undefined);
});

test('incident refuses unknown drugs and unseeded sites', async () => {
  const { client } = fakeSite();
  await assert.rejects(ensureShortageIncident({ client, kv: memoryKv(), shortage: { drugId: 'nope' } }), /not on the seeded formulary/);
  await assert.rejects(ensureShortageIncident({ client, kv: memoryKv(), shortage: { drugId: DEMO_DRUG.id } }), /Seed the demo/);
});

// ---------- recordApprovedPlan (Rovo -> records hand-off) ----------
test("the Rovo agent's approval flow with the records module's writers writes the incident, linked tasks, a comment and the brief", async () => {
  const { site, client, kv } = await seeded();
  const r = await approveWith({ recordApprovedPlan: makeRecordApprovedPlan({ client, kv }) });
  assert.equal(r.approved, true, r.error);
  assert.equal(r.records.status, 'written', r.records.message);

  // the shape the Rovo agent's README asks for
  assert.match(r.records.incident.key, /^PGS-\d+$/);
  assert.match(r.records.incident.url, /^https:\/\/demo\.atlassian\.net\/browse\/PGS-/);
  assert.equal(r.records.tasks.length, r.legs.length);
  for (const [i, t] of r.records.tasks.entries()) {
    assert.deepEqual([t.from, t.to], [r.legs[i].from, r.legs[i].to]);
    assert.equal(t.fromName, r.legs[i].fromName);
    assert.equal(t.toName, r.legs[i].toName);
    assert.match(t.url, /\/browse\/PGS-/);
  }
  assert.match(r.records.brief.url, /\/wiki\/spaces\/PGPOL\/pages\//);

  // what landed on the site
  assert.equal(site.issues.length, 1 + r.legs.length);
  assert.equal(site.links.length, r.legs.length);
  assert.ok(site.links.every((l) => l.outwardIssue.key === r.records.incident.key && l.type.name === 'Relates'));
  assert.equal(site.comments.length, 1);
  const task = site.issues[1];
  const [leg] = r.legs; // planner-agnostic: the first task describes the first leg of whatever plan was approved
  assert.equal(task.fields.summary, `Transfer ${leg.units} bags (${leg.cases} cases): ${leg.fromName} → ${leg.toName}`);
  assert.equal(task.fields.duedate, '2026-12-16');
  const brief = site.pages.find((p) => p.title.startsWith('Incident brief'));
  assert.match(brief.body.value, /<h2>Vehicle policy requires<\/h2><ul><li>Hillcrest Regional → Riverside Medical Center: temperature-controlled van only, by <strong>PG-CC §3\.2<\/strong>/, 'brief cites the van rule');
  assert.match(brief.body.value, /ri:account-id="acc-pharmacist"/);
  assert.ok(site.pages.find((p) => p.title === 'PharmaGuard Incident Briefs'));
});

test('a retry after a partial failure finishes without duplicating records', async () => {
  const { site, client, kv } = await seeded({ failIssueCreateAfter: 2 }); // incident + first task, then Jira fails
  const record = makeRecordApprovedPlan({ client, kv });
  const first = await approveWith({ recordApprovedPlan: record });
  assert.equal(first.records.status, 'failed');
  assert.equal(site.issues.length, 2);

  site.failIssueCreateAfter = Infinity;
  const progress = await kv.get(P4_KEYS.records(first.planId));
  assert.equal(progress.tasks.filter(Boolean).length, 1, 'first task was saved before the failure');

  const again = await record(approvalFrom(first)); // same plan, retried
  assert.equal(again.status, 'written');
  assert.equal(site.issues.length, 1 + first.legs.length, 'no duplicate incident or tasks');
  assert.equal(again.tasks[0].key, progress.tasks[0].key);
  assert.equal(site.comments.length, 1);
});

test('returned tasks keep hospital names immediately after approval, and legacy saved tasks get them from the approved legs', async () => {
  const { client, kv } = await seeded();
  const quiet = { log() {} };
  const first = await approveWith({ recordApprovedPlan: makeRecordApprovedPlan({ client, kv, log: quiet }) });
  assert.equal(first.records.status, 'written');
  for (const [i, t] of first.records.tasks.entries()) {
    assert.equal(t.fromName, first.legs[i].fromName, 'the map shows names, not H4 → H1, before reloading');
    assert.equal(t.toName, first.legs[i].toName);
  }

  // Tasks written by an older build have no names in saved progress; match them to the approval's legs instead.
  const key = P4_KEYS.records(first.planId);
  const progress = await kv.get(key);
  for (const t of progress.tasks) {
    delete t.fromName;
    delete t.toName;
  }
  await kv.set(key, progress);
  const issues = (await kv.get(P4_KEYS.records(first.planId))).tasks.length;
  const again = await makeRecordApprovedPlan({ client, kv, log: quiet })(approvalFrom(first));
  assert.equal(again.status, 'written');
  for (const [i, t] of again.tasks.entries()) {
    assert.equal(t.fromName, first.legs[i].fromName);
    assert.equal(t.toName, first.legs[i].toName);
  }
  assert.equal((await kv.get(P4_KEYS.records(first.planId))).tasks.length, issues, 'nothing rewritten');
});

test('unlinked tasks are reported, not hidden', async () => {
  const { client, kv } = await seeded({ noRelatesLink: true });
  const r = await approveWith({ recordApprovedPlan: makeRecordApprovedPlan({ client, kv }) });
  assert.equal(r.records.status, 'written');
  assert.match(r.records.message, /Could not link/);
});

test('recordApprovedPlan on an unseeded site fails clearly, and the approval stays saved', async () => {
  const { client } = fakeSite();
  const r = await approveWith({ recordApprovedPlan: makeRecordApprovedPlan({ client, kv: memoryKv() }) });
  assert.equal(r.approved, true);
  assert.equal(r.records.status, 'failed');
  assert.match(r.records.message, /Seed the demo hospital network first/);
});

// approvePlan's return value carries legs but not the full approval record; rebuild what Rovo stores.
function approvalFrom(result) {
  return {
    planId: result.planId,
    status: 'approved',
    drugId: DEMO_DRUG.id,
    drugName: DEMO_DRUG.name,
    legs: result.legs,
    outcome: [],
    approvedBy: 'acc-pharmacist',
    approvedAt: result.approvedAt,
    channel: 'rovo',
    approvalRule: null,
    blockedMovesAvoided: [],
    planner: 'test',
  };
}
