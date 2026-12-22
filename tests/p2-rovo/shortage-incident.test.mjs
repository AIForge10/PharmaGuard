// Area: Rovo agents. The FDA → JSM step from Rovo (fda-shortage-status, open-shortage-incident). Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  findDrug,
  fdaShortageStatus,
  isoDate,
  loadFdaSnapshot,
  openShortageIncident,
  pickFdaRecord,
  supplierLabels,
} from '../../src/p2-rovo/actions/open-shortage-incident.js';
import { P3_KEYS } from '../../src/shared/storage-keys.js';
import { SEED_INVENTORY } from '../../src/p4-records/seed/seed-data.generated.js';
import { triggerShortage as runTrigger } from '../../src/p4-records/jsm/trigger-shortage.js';
import { runSeed } from '../../src/p4-records/seed/seed-network.js';
import { fakeSite, memoryKv } from '../p4-records/fake-site.mjs';

const SALINE = SEED_INVENTORY.drugs.find((d) => d.demoShortage);
const drug = { id: SALINE.id };
const record = (over = {}) => ({
  status: 'Current',
  availability: 'Limited Availability',
  company_name: 'Zeta Pharma',
  generic_name: 'Sodium Chloride 0.9% Injection',
  presentation: 'ZetaFlex Sodium Chloride 0.9%, Injection, 1000 mL (NDC 0338-0049-04)',
  update_date: '12/10/2026',
  initial_posting_date: '01/05/2022',
  package_ndc: '0338-0049-04',
  ...over,
});
const liveSnapshot = (records) => ({
  source: 'live',
  asOf: '2026-12-18T10:00:00.000Z',
  matches: records.map((r) => ({ drug, record: r })),
  summary: 'the live openFDA drug shortages feed, refreshed 2026-12-18',
});
const ctx = { accountId: 'acc-pharmacist' };

test('finds the seeded drug by ID, name or a common name, and defaults to the shortage drug', () => {
  assert.equal(findDrug(undefined).id, SALINE.id);
  assert.equal(findDrug('').id, SALINE.id);
  assert.equal(findDrug(SALINE.id).id, SALINE.id);
  assert.equal(findDrug('sodium chloride').id, SALINE.id);
  assert.equal(findDrug('saline').id, SALINE.id);
  assert.equal(findDrug('aspirin'), undefined);
});

test("reads the data module's snapshot from storage, and falls back to the bundled snapshot with the reason", async () => {
  const keys = [];
  const live = await loadFdaSnapshot({
    get: async (key) => {
      keys.push(key);
      return { asOf: '2026-12-18T10:00:00.000Z', sourceKind: 'openfda-live', matches: [] };
    },
  });
  assert.ok(keys.includes(P3_KEYS.fdaSnapshot));
  assert.equal(live.source, 'live');
  assert.match(live.summary, /live openFDA drug shortages feed, refreshed 2026-12-18/);

  const cached = await loadFdaSnapshot({
    get: async () => ({ asOf: '2026-12-18T10:00:00.000Z', sourceKind: 'openfda-cached', cachedBundledAt: '2026-12-17T05:39:15Z', matches: [] }),
  });
  assert.equal(cached.source, 'cached');
  assert.match(cached.summary, /offline copy of the FDA shortage list as archived on 2026-12-17 \(Backfill, from Internet Archive captures\), not today's list, because the live openFDA feed could not be read at the 2026-12-18 \(UTC\) refresh/);

  const never = await loadFdaSnapshot({ get: async () => undefined });
  assert.equal(never.source, 'cached');
  assert.ok(Array.isArray(never.matches));
  assert.match(never.summary, /as archived on \d{4}-\d{2}-\d{2} \(Backfill, from Internet Archive captures\), not today's list, because the hourly openFDA refresh has not run on this site yet/);

  const down = await loadFdaSnapshot({ get: async () => { throw new Error('HTTP 500'); } });
  assert.match(down.summary, /because Forge storage could not be read \(HTTP 500\)/);

  const broken = await loadFdaSnapshot({ get: async () => ({ matches: 'nope' }) });
  assert.match(broken.summary, /saved openFDA snapshot is unreadable/);
});

test("uses the data module's tiny last-refresh key for the answer date when the stored snapshot was reused", async () => {
  const snap = await loadFdaSnapshot({
    get: async (key) =>
      key === P3_KEYS.fdaSnapshot
        ? { asOf: '2026-12-18T10:00:00.000Z', sourceKind: 'openfda-live', matches: [] }
        : '2026-12-20T11:00:00.000Z',
  });
  assert.equal(snap.asOf, '2026-12-20T11:00:00.000Z');
  assert.match(snap.summary, /live openFDA drug shortages feed, refreshed 2026-12-20 \(UTC\)/);
});

test('cites the most pressing, most recent record for the drug, never a resolved one or another drug', () => {
  assert.equal(isoDate('12/10/2026'), '2026-12-10');
  const matches = [
    { drug, record: record({ status: 'Resolved', update_date: '12/17/2026' }) },
    { drug, record: record({ status: 'To Be Discontinued', update_date: '12/16/2026' }) },
    { drug, record: record({ update_date: '11/01/2026', company_name: 'Alpha Labs' }) },
    { drug, record: record({ update_date: '12/10/2026' }) },
    { drug: { id: 'iv-dextrose-monohydrate' }, record: record({ update_date: '12/18/2026', company_name: 'Dextrose Co' }) },
  ];
  const fda = pickFdaRecord(matches, SALINE.id);
  assert.equal(fda.status, 'Current');
  assert.equal(fda.supplier, 'Supplier B', 'Alpha Labs is A, Zeta Pharma is B');
  assert.doesNotMatch(JSON.stringify(fda), /Zeta|Alpha|Dextrose Co/, 'no manufacturer or brand name leaves the action');
  assert.equal(fda.updated, '2026-12-10');
  assert.equal(fda.otherRecords, 2);
  assert.equal(fda.url, 'https://api.fda.gov/drug/shortages.json?search=package_ndc%3A%220338-0049-04%22');
  assert.equal(pickFdaRecord([{ drug, record: record({ status: 'Resolved' }) }], SALINE.id), null);
  assert.equal(pickFdaRecord(undefined, SALINE.id), null);
});

test('suppliers get stable Supplier A/B/C labels in alphabetical order of company', () => {
  const labels = supplierLabels([{ company_name: 'Zeta Pharma' }, { company_name: ' Alpha Labs ' }, { company_name: 'Zeta Pharma' }, {}]);
  assert.deepEqual([...labels], [['Alpha Labs', 'Supplier A'], ['Zeta Pharma', 'Supplier B']]);
  const many = supplierLabels(Array.from({ length: 28 }, (_, i) => ({ company_name: `Co ${String(i).padStart(2, '0')}` })));
  assert.equal(many.get('Co 25'), 'Supplier Z');
  assert.equal(many.get('Co 27'), 'Supplier 28');
});

test('fda-shortage-status reports the record and its source, or says plainly there is none', async () => {
  const yes = await fdaShortageStatus({}, ctx, { getSnapshot: async () => liveSnapshot([record()]) });
  assert.equal(yes.shortageListed, true);
  assert.match(yes.answer, /openFDA lists Sodium Chloride 0\.9% Injection as "Current" \(Supplier A, updated 2026-12-10\), from the live openFDA/);
  assert.ok(yes.notice);

  const no = await fdaShortageStatus({ drug: 'saline' }, ctx, { getSnapshot: async () => liveSnapshot([]) });
  assert.equal(no.shortageListed, false);
  assert.match(no.answer, /openFDA lists no current shortage for Sodium chloride 0\.9% injection, 1000 mL bag, from the live openFDA/);

  const unknown = await fdaShortageStatus({ drug: 'aspirin' }, ctx, { getSnapshot: async () => assert.fail('no lookup for an unknown drug') });
  assert.match(unknown.error, /"aspirin" is not on PharmaGuard's formulary/);
  assert.deepEqual(unknown.drugs, SEED_INVENTORY.drugs.map((d) => d.name));
});

test('the bundled offline copy cites a real saline record, as archived history in the past tense, never as today\'s list', async () => {
  const r = await fdaShortageStatus({}, ctx, { getSnapshot: () => loadFdaSnapshot({ get: async () => undefined }) });
  assert.equal(r.shortageListed, true, 'the bundled copy has a record for the demo drug');
  assert.match(r.answer, /^The archived FDA list showed .* as "Current" \(Supplier [A-Z], updated \d{4}-\d{2}-\d{2}\), from PharmaGuard's offline copy of the FDA shortage list as archived on /);
  assert.match(r.answer, /not today's list/);
  assert.doesNotMatch(r.answer, /openFDA lists/);
});

test('the testing instructions quote both FDA answers a judge can see, word for word (#76)', async () => {
  const doc = readFileSync(new URL('../../launch/testing-instructions.md', import.meta.url), 'utf8');
  const archived = await fdaShortageStatus({}, ctx, { getSnapshot: () => loadFdaSnapshot({ get: async () => undefined }) });
  const archivedQuote = archived.answer.split(', because')[0].replace(' (Backfill, from Internet Archive captures)', ' …');
  assert.ok(doc.includes(archivedQuote), `testing instructions should quote: ${archivedQuote}`);
  assert.match(archivedQuote, /"Current" \(Supplier E, updated 2024-09-16\)/);

  // Today's openFDA feed lists no plain 0.9% saline record (only combination products), so the live answer is "none".
  const live = await fdaShortageStatus({}, ctx, { getSnapshot: async () => liveSnapshot([]) });
  const liveQuote = live.answer.replace(/refreshed \d{4}-\d{2}-\d{2}( \(UTC\))?/, 'refreshed …');
  assert.ok(doc.includes(liveQuote), `testing instructions should quote: ${liveQuote}`);
});

test('open-shortage-incident passes the FDA record and the signed-in user to records, and reports the new incident', async () => {
  let call;
  const trigger = async (args) => {
    call = args;
    return { ok: true, incident: { created: true, key: 'PGS-12', url: 'https://site/browse/PGS-12', summary: 'Drug shortage: IV saline 0.9% 1 L (2 hospitals below safety stock)' } };
  };
  const r = await openShortageIncident({}, ctx, { getSnapshot: async () => liveSnapshot([record()]), trigger });
  assert.equal(call.context, ctx, 'the user comes from Forge context, never from the inputs');
  assert.deepEqual(call.payload, {
    drugId: SALINE.id,
    source: 'live',
    fdaStatus: 'Current',
    recordDate: '2026-12-10',
    fdaUrl: 'https://api.fda.gov/drug/shortages.json?search=package_ndc%3A%220338-0049-04%22',
  });
  assert.deepEqual(r.incident, { key: 'PGS-12', url: 'https://site/browse/PGS-12', created: true, summary: 'Drug shortage: IV saline 0.9% 1 L (2 hospitals below safety stock)' });
  assert.match(r.answer, /^Opened shortage incident PGS-12: .* It cites this FDA record: openFDA lists .* as "Current"/);
});

test('open-shortage-incident says when the incident was already open, and labels a trigger without an FDA record', async () => {
  let call;
  const trigger = async (args) => {
    call = args;
    return { ok: true, incident: { created: false, key: 'PGS-1', url: 'u', summary: 's' } };
  };
  const again = await openShortageIncident({}, ctx, { getSnapshot: async () => liveSnapshot([record()]), trigger });
  assert.equal(again.incident.created, false);
  assert.match(again.answer, /^Shortage incident PGS-1 is already open for this drug \(s\), so no new incident was opened\./);

  const none = await openShortageIncident({}, ctx, { getSnapshot: async () => liveSnapshot([]), trigger });
  assert.deepEqual(call.payload, { drugId: SALINE.id }, 'no FDA fields without an FDA record');
  assert.equal(none.fda, null);
  assert.match(none.answer, /openFDA lists no current shortage .* No supplier label is available .* simulated shortage/);
  assert.match(none.answer, /existing incident was left unchanged/);
  assert.doesNotMatch(again.answer, /It cites this FDA record/);
});

test('open-shortage-incident reports a refusal plainly and claims no incident', async () => {
  const r = await openShortageIncident({}, ctx, {
    getSnapshot: async () => liveSnapshot([record()]),
    trigger: async () => ({ ok: false, error: "You don't have BROWSE_PROJECTS, CREATE_ISSUES in PGS" }),
  });
  assert.equal(r.incident, undefined);
  assert.match(r.answer, /^No shortage incident was opened: You don't have BROWSE_PROJECTS, CREATE_ISSUES in PGS/);
  const unknown = await openShortageIncident({ drug: 'aspirin' }, ctx, { trigger: async () => assert.fail('nothing opened for an unknown drug') });
  assert.match(unknown.error, /not on PharmaGuard's formulary/);
});

// The same wrapper as the records module's `triggerShortage` resolver, against the records module's fake seeded site.
async function seededSite() {
  const { site, client } = fakeSite();
  const kv = memoryKv();
  assert.equal((await runSeed({ client, kv, accountId: 'acc-lead' })).done, true);
  const trigger = async ({ payload, context }) => {
    try {
      return { ok: true, incident: await runTrigger({ client, kv, accountId: context?.accountId, payload }) };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  };
  return { site, trigger };
}

test("with the records module's real trigger: the incident carries the FDA source and status, and a user without access opens nothing", async () => {
  const { site, trigger } = await seededSite();
  const getSnapshot = async () => liveSnapshot([record()]);

  const denied = await openShortageIncident({}, { accountId: 'acc-stranger' }, { getSnapshot, trigger });
  assert.match(denied.answer, /^No shortage incident was opened: .*don't have BROWSE_PROJECTS, CREATE_ISSUES in PGS/);
  assert.equal(site.issues.length, 0);

  const r = await openShortageIncident({}, ctx, { getSnapshot, trigger });
  assert.equal(r.incident.created, true);
  assert.equal(site.issues.length, 1);
  const issue = site.issues[0].fields;
  assert.ok(issue.labels.includes('source-live'));
  const description = JSON.stringify(issue.description);
  assert.match(description, /Live openFDA record/);
  assert.match(description, /Current/);
  assert.match(description, /2026-12-10/);
  assert.doesNotMatch(description + r.answer, /Zeta/, 'no manufacturer name in the incident or the reply');

  const again = await openShortageIncident({}, ctx, { getSnapshot, trigger });
  assert.equal(again.incident.created, false);
  assert.equal(again.incident.key, r.incident.key);
  assert.equal(site.issues.length, 1, 'one open incident per drug');
});
