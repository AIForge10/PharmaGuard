// Owner: P4 · Records and launch. Run: npm test
// Live agent feed: event log, Realtime publisher and the events each agent step emits.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeEventLog, memoryEventStore, eventKey } from '../../src/shared/event-log.js';
import { AGENT_EVENTS_CHANNEL, makePublisher, normalizeEvent, SUBJECT_MAX } from '../../src/p4-records/realtime/publish-event.js';
import { AGENT_EVENTS, withAgentEvent } from '../../src/p4-records/realtime/agent-events.js';
import { whoRunsOutNext as rawWhoRunsOutNext } from '../../src/p2-rovo/actions/who-runs-out-next.js';
import { findTransfer as rawFindTransfer } from '../../src/p2-rovo/actions/find-transfer.js';
import { checkPolicy as rawCheckPolicy } from '../../src/p2-rovo/actions/check-policy.js';
import { daysOfSupply as rawDaysOfSupply } from '../../src/p2-rovo/actions/days-of-supply.js';
import { approvePlan } from '../../src/p2-rovo/approval/approve-plan.js';
import { findTransfer, whoRunsOutNext } from '../../src/index.js';

const ALLOWED_KEYS = ['id', 'at', 'actor', 'kind', 'drugId', 'planId', 'subject', 'detail', 'source'];

function harness({ publishGlobal } = {}) {
  const store = memoryEventStore();
  const log = makeEventLog(store);
  const sent = [];
  let n = 0;
  let clock = Date.parse('2026-12-18T10:00:00.000Z');
  const publish = makePublisher({
    log,
    publishGlobal: publishGlobal ?? (async (channel, payload) => (sent.push({ channel, payload }), { eventId: 'e', eventTimestamp: '1' })),
    now: () => new Date((clock += 1000)).toISOString(),
    newId: () => `evt-${++n}`,
    timeoutMs: 200,
  });
  return { store, log, sent, publish };
}

// ---------- event log ----------
test('event log returns the newest events first and caps the limit', async () => {
  const log = makeEventLog(memoryEventStore());
  for (let i = 0; i < 5; i++) await log.append({ id: `e${i}`, at: `2026-12-18T10:00:0${i}.000Z`, actor: 'system', kind: 'info' });
  const recent = await log.recent(3);
  assert.deepEqual(recent.map((e) => e.id), ['e4', 'e3', 'e2']);
  assert.equal((await log.recent(1000)).length, 5);
});

test('event keys sort newest first and are safe storage keys', () => {
  const older = eventKey({ id: 'a', at: '2026-12-18T10:00:00.000Z' });
  const newer = eventKey({ id: 'b', at: '2026-12-18T10:00:01.000Z' });
  assert.ok(newer < older);
  assert.match(eventKey({ id: 'TP-1/ä b', at: 'x' }), /^events:\d{13}:[A-Za-z0-9_.:-]+$/);
});

// ---------- publisher ----------
test('publishes to the global channel and logs the same event', async () => {
  const { publish, sent, log } = harness();
  const r = await publish({ actor: 'optimizer', kind: 'plan.proposed', planId: 'TP-1', subject: 'Proposed TP-1' });
  assert.equal(r.ok, true);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].channel, AGENT_EVENTS_CHANNEL);
  assert.deepEqual(JSON.parse(sent[0].payload), r.event);
  assert.deepEqual(await log.recent(), [r.event]);
  assert.deepEqual(Object.keys(r.event).sort(), ['actor', 'at', 'id', 'kind', 'planId', 'subject']);
});

test('a Realtime failure never throws, and the event is still logged', async () => {
  const { publish, log } = harness({ publishGlobal: async () => { throw new Error('Forge runtime not found'); } });
  const r = await publish({ actor: 'scout', kind: 'info', subject: 'hi' });
  assert.equal(r.ok, false);
  assert.equal(r.logged, true);
  assert.equal(r.published, false);
  assert.match(r.errors.join(), /Forge runtime not found/);
  assert.equal((await log.recent()).length, 1);
});

test('Realtime errors in the result count as a failure', async () => {
  const { publish } = harness({ publishGlobal: async () => ({ eventId: null, eventTimestamp: null, errors: [{ message: 'RATE_LIMIT_EXCEEDED' }] }) });
  const r = await publish({ actor: 'scout', kind: 'info' });
  assert.equal(r.published, false);
  assert.match(r.errors.join(), /RATE_LIMIT_EXCEEDED/);
});

test('a hung publish times out instead of holding up the action', async () => {
  const { publish } = harness({ publishGlobal: () => new Promise(() => {}) });
  const started = Date.now();
  const r = await publish({ actor: 'scout', kind: 'info' });
  assert.equal(r.ok, false);
  assert.match(r.errors.join(), /timed out/);
  assert.ok(Date.now() - started < 1000);
});

test('invalid events are rejected without publishing', async () => {
  const { publish, sent } = harness();
  const r = await publish({ actor: 'llm', kind: 'info' });
  assert.equal(r.ok, false);
  assert.equal(sent.length, 0);
  assert.throws(() => normalizeEvent({ actor: 'scout', kind: 'made.up' }), /kind/);
});

test('long subjects are clipped', () => {
  const e = normalizeEvent({ actor: 'scout', kind: 'info', subject: 'x'.repeat(1000) }, { now: () => 't', newId: () => 'i' });
  assert.equal(e.subject.length, SUBJECT_MAX);
});

// ---------- events per agent step ----------
function assertValidEvents(events) {
  for (const e of events) {
    const full = normalizeEvent(e, { now: () => '2026-12-18T10:00:00.000Z', newId: () => 'x' });
    for (const k of Object.keys(full)) assert.ok(ALLOWED_KEYS.includes(k), `unexpected key ${k}`);
    assert.doesNotMatch(JSON.stringify(full), /acc-|accountId|approvedBy/, 'no account ids on the global channel');
  }
}

test('Scout: who runs out next', async () => {
  const events = AGENT_EVENTS.whoRunsOutNext(await rawWhoRunsOutNext({}));
  assertValidEvents(events);
  assert.equal(events[0].actor, 'scout');
  assert.match(events[0].subject, /Northside General runs out first/);
  assert.equal(events[0].detail.first.hospitalName, 'Northside General');
});

test('Scout: days of supply, one hospital and all', async () => {
  const all = AGENT_EVENTS.daysOfSupply(await rawDaysOfSupply({}));
  const one = AGENT_EVENTS.daysOfSupply(await rawDaysOfSupply({ hospital: 'Riverside' }));
  const none = AGENT_EVENTS.daysOfSupply(await rawDaysOfSupply({ hospital: 'Nowhere' }));
  assertValidEvents([...all, ...one, ...none]);
  assert.match(all[0].subject, /Lowest: Northside General/);
  assert.match(one[0].subject, /Riverside Medical Center: 1.5 days/);
  assert.match(none[0].subject, /Could not read days of supply/);
});

test('Verifier: a policy answer carries its citation (Hillcrest → Riverside only by van, PG-CC §3.2)', async () => {
  const events = AGENT_EVENTS.checkPolicy(await rawCheckPolicy({ from: 'Hillcrest', to: 'Riverside' }));
  assertValidEvents(events);
  assert.equal(events[0].kind, 'policy.checked');
  assert.equal(events[0].detail.allowed, true);
  assert.ok(events[0].detail.citations.includes('PG-CC §3.2'));
  assert.match(events[0].subject, /only by temperature-controlled van/);
});

test('Optimizer: a proposed plan lists its legs', async () => {
  const plan = await rawFindTransfer({});
  const [e] = AGENT_EVENTS.findTransfer(plan);
  assertValidEvents([e]);
  assert.equal(e.kind, 'plan.proposed');
  assert.equal(e.planId, plan.planId);
  assert.equal(e.detail.legs.length, plan.legs.length);
  assert.match(e.subject, /804 units/);
});

test('Pharmacist and Coordinator: approval then records, in that order, without the approver id', async () => {
  const { planId } = await rawFindTransfer({});
  const data = new Map();
  const store = { get: async (k) => data.get(k), set: async (k, v) => data.set(k, structuredClone(v)) };
  const writers = {
    recordApprovedPlan: async () => ({
      status: 'written',
      incident: { key: 'PGS-1', url: 'https://x/browse/PGS-1' },
      tasks: [{ key: 'PGS-2', url: 'https://x/browse/PGS-2', from: 'H2', to: 'H1' }],
      brief: { id: '9', url: 'https://x/wiki/9' },
      message: 'Recorded on incident PGS-1: transfer tasks PGS-2 and a Confluence incident brief.',
    }),
  };
  const result = await approvePlan({ planId, approverAccountId: 'acc-pharmacist', channel: 'map', store, writers });
  const events = AGENT_EVENTS.approvePlan(result);
  assertValidEvents(events);
  assert.deepEqual(events.map((e) => e.kind), ['plan.approved', 'records.written']);
  assert.equal(events[1].detail.incident.key, 'PGS-1');

  // Approving again: no second plan.approved event.
  const again = AGENT_EVENTS.approvePlan(await approvePlan({ planId, approverAccountId: 'acc-pharmacist', channel: 'map', store, writers }));
  assert.deepEqual(again.map((e) => e.kind), ['records.written']);
});

test('a refused approval shows up as info, not as an approval', () => {
  const [e] = AGENT_EVENTS.approvePlan({ approved: false, error: 'TP-x is not the current plan' });
  assert.equal(e.kind, 'info');
  assert.match(e.subject, /Not approved: TP-x is not the current plan/);
});

test('Trigger shortage and seed', () => {
  const [opened] = AGENT_EVENTS.triggerShortage({ ok: true, incident: { created: true, key: 'PGS-1', url: 'u', drugId: 'D1', summary: 'Drug shortage' } });
  assert.equal(opened.kind, 'shortage.detected');
  assert.equal(opened.drugId, 'D1');
  assert.equal(AGENT_EVENTS.seedDemo({ ok: true, done: false }).length, 0);
  assert.equal(AGENT_EVENTS.seedDemo({ ok: true, done: true }).length, 1);
  assertValidEvents([opened]);
});

// ---------- wrapper ----------
test('withAgentEvent returns the handler result unchanged and keeps the order through each event time', async () => {
  const published = [];
  const handler = async (a, b) => ({ a, b });
  const wrapped = withAgentEvent(handler, (r) => [{ actor: 'system', kind: 'info', subject: String(r.a) }, { actor: 'system', kind: 'info', subject: 'second' }], {
    publish: async (e) => published.push(e),
    now: () => Date.parse('2026-12-18T10:00:00.000Z'),
  });
  assert.deepEqual(await wrapped(1, 2), { a: 1, b: 2 });
  assert.deepEqual(published.map((e) => e.at), ['2026-12-18T10:00:00.000Z', '2026-12-18T10:00:00.001Z']);
  // The event log (and the feed) sort newest first by `at`, so the second event shows above the first,
  // even when the two writes land in the opposite order.
  const log = makeEventLog(memoryEventStore());
  for (const [i, e] of [...published].reverse().entries()) await log.append({ ...e, id: `e${i}` });
  assert.deepEqual((await log.recent(10)).map((e) => e.subject), ['second', '1']);
});

test('withAgentEvent publishes concurrently: two hung publishes add one cap, not two (#38)', async () => {
  let started = 0;
  const hung = () => {
    started += 1;
    return new Promise(() => {});
  };
  const wrapped = withAgentEvent(async () => 'done', () => [{ actor: 'pharmacist', kind: 'plan.approved' }, { actor: 'coordinator', kind: 'records.written' }], {
    publish: hung,
    timeoutMs: 100,
  });
  const t0 = Date.now();
  assert.equal(await wrapped(), 'done');
  const took = Date.now() - t0;
  assert.equal(started, 2);
  assert.ok(took >= 90 && took < 180, `took ${took} ms, expected about one 100 ms cap`);
});

test('withAgentEvent survives a publish that throws', async () => {
  const wrapped = withAgentEvent(async () => 7, () => [{ actor: 'system', kind: 'info' }], {
    publish: () => {
      throw new Error('realtime down');
    },
  });
  assert.equal(await wrapped(), 7);
});

// ---------- logs for forge logs (#39) ----------
const recorder = () => {
  const lines = { log: [], warn: [] };
  return { lines, log: { log: (m) => lines.log.push(m), warn: (m) => lines.warn.push(m) } };
};

test('withAgentEvent logs action time, feed time and published count, without event contents', async () => {
  const { lines, log } = recorder();
  let t = 0;
  const now = () => (t += 100); // started 100, handled 200, logged 300
  async function approvePlanAction() {
    return 'ok';
  }
  const wrapped = withAgentEvent(approvePlanAction, () => [{ actor: 'pharmacist', kind: 'plan.approved', subject: 'secret subject' }, { actor: 'coordinator', kind: 'records.written' }], {
    publish: async () => ({ ok: true, errors: [] }),
    now,
    log,
  });
  assert.equal(await wrapped(), 'ok');
  assert.deepEqual(lines.log, ['[pharmaguard-feed] approvePlanAction: action 100 ms, feed 100 ms, 2/2 event(s) published']);
  assert.deepEqual(lines.warn, []);
  assert.doesNotMatch(JSON.stringify(lines), /secret subject/);
});

test('withAgentEvent warns with Forge error text when Realtime or storage fails', async () => {
  const { lines, log } = recorder();
  const wrapped = withAgentEvent(async function checkPolicy() { return 1; }, () => [{ actor: 'verifier', kind: 'policy.checked' }, { actor: 'system', kind: 'info' }], {
    publish: async (e) => (e.kind === 'info' ? { ok: false, errors: ['realtime: Unauthorized', 'event log: rate limited'] } : { ok: true, errors: [] }),
    log,
  });
  await wrapped();
  assert.match(lines.log[0], /checkPolicy: action \d+ ms, feed \d+ ms, 1\/2 event\(s\) published$/);
  assert.deepEqual(lines.warn, ['[pharmaguard-feed] checkPolicy: realtime: Unauthorized', '[pharmaguard-feed] checkPolicy: event log: rate limited']);
});

test('withAgentEvent warns when the feed hits its time cap, and a broken logger never breaks the action', async () => {
  const { lines, log } = recorder();
  const hung = withAgentEvent(async function findTransfer() { return 'plan'; }, () => [{ actor: 'optimizer', kind: 'info' }], { publish: () => new Promise(() => {}), timeoutMs: 20, log });
  assert.equal(await hung(), 'plan');
  assert.match(lines.warn[0], /findTransfer: action \d+ ms, feed \d+ ms; feed gave up after 20 ms, 1 event\(s\) may be missing/);

  const broken = { log: () => { throw new Error('no console'); }, warn: () => { throw new Error('no console'); } };
  const ok = withAgentEvent(async () => 5, () => [{ actor: 'system', kind: 'info' }], { publish: async () => ({ ok: true }), log: broken });
  assert.equal(await ok(), 5);
});

test('withAgentEvent re-throws handler errors and survives a broken event builder', async () => {
  const boom = withAgentEvent(async () => { throw new Error('boom'); }, () => [], { publish: async () => {} });
  await assert.rejects(boom(), /boom/);
  const ok = withAgentEvent(async () => 42, () => { throw new Error('bad builder'); }, { publish: async () => {} });
  assert.equal(await ok(), 42);
});

test('the Forge entry points still return the plain action results outside Forge', async () => {
  assert.deepEqual(await whoRunsOutNext({}), await rawWhoRunsOutNext({}));
  assert.equal((await findTransfer({})).planId, (await rawFindTransfer({})).planId);
});

// ---------- FDA → JSM from Rovo (#33) ----------
import { fdaShortageStatus as rawFdaStatus, openShortageIncident as rawOpenIncident } from '../../src/p2-rovo/actions/open-shortage-incident.js';
import { SEED_INVENTORY } from '../../src/p4-records/seed/seed-data.generated.js';

const SALINE_ID = SEED_INVENTORY.drugs.find((d) => d.demoShortage).id;
const fdaSnapshot = async () => ({
  source: 'live',
  asOf: '2026-12-18T10:00:00.000Z',
  matches: [
    {
      drug: { id: SALINE_ID },
      record: {
        status: 'Current',
        availability: 'Limited Availability',
        company_name: 'Baxter Healthcare',
        generic_name: 'Sodium Chloride 0.9% Injection',
        update_date: '12/10/2026',
        initial_posting_date: '01/05/2022',
        package_ndc: '0338-0049-04',
      },
    },
  ],
  summary: 'the live openFDA drug shortages feed, refreshed 2026-12-18',
});

test('Scout: the openFDA check is an info event with the FDA status', async () => {
  const [e] = AGENT_EVENTS.fdaShortageStatus(await rawFdaStatus({}, undefined, { getSnapshot: fdaSnapshot }));
  assertValidEvents([e]);
  assert.equal(e.actor, 'scout');
  assert.equal(e.kind, 'info');
  assert.equal(e.detail.shortageListed, true);
  assert.equal(e.detail.fda.status, 'Current');
  // The source names this Rovo action (manifest key fda-shortage-status), not the incident-opening one (#79).
  assert.equal(e.source, 'p2-rovo/actions/fda-shortage-status');
  const [bad] = AGENT_EVENTS.fdaShortageStatus(await rawFdaStatus({ drug: 'aspirin' }, undefined, { getSnapshot: fdaSnapshot }));
  assert.match(bad.subject, /Could not check openFDA/);
  assert.equal(bad.source, 'p2-rovo/actions/fda-shortage-status');
});

test('Scout: opening the incident from Rovo is shortage.detected; a refusal is info', async () => {
  const trigger = async () => ({ ok: true, incident: { created: true, key: 'PGS-7', url: 'https://x/browse/PGS-7', summary: 'Drug shortage' } });
  const opened = await rawOpenIncident({}, { accountId: 'acc-pharmacist' }, { getSnapshot: fdaSnapshot, trigger });
  const [e] = AGENT_EVENTS.openShortageIncident(opened);
  assertValidEvents([e]);
  assert.equal(e.kind, 'shortage.detected');
  assert.equal(e.detail.incident.key, 'PGS-7');
  assert.equal(e.detail.created, true);

  const refused = await rawOpenIncident({}, { accountId: 'acc-x' }, { getSnapshot: fdaSnapshot, trigger: async () => ({ ok: false, error: 'You need CREATE_ISSUES in PGS.' }) });
  const [r] = AGENT_EVENTS.openShortageIncident(refused);
  assert.equal(r.kind, 'info');
  assert.match(r.subject, /Could not open the shortage incident: You need CREATE_ISSUES/);
});
