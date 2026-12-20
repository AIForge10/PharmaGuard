// Owner: P2 · Rovo agents. Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { renderPolicyPages, GENERATED_PATH } from '../../scripts/build-policy-pages.mjs';
import { POLICY_PAGES } from '../../src/p2-rovo/verifier/policy-pages.generated.js';
import { parsePolicyMarkdown } from '../../src/p2-rovo/verifier/parse-policy.js';
import { loadBundledPolicyPages } from '../../src/p2-rovo/verifier/policy-source.js';
import { expandRoutes, plannableRoutes, verifyPolicies } from '../../src/p2-rovo/verifier/policy-verifier.js';
import { networkInput } from '../../src/p2-rovo/spike/supply-view.js';
import { DEMO_ROUTES, SAFETY_STOCK_DAYS } from '../../src/p2-rovo/spike/demo-network.js';
import { checkPolicy, findTransfer } from '../../src/index.js';

const page = (id) => loadBundledPolicyPages().find((p) => p.policyId === id);
const sortRoutes = (rs) => rs.map((r) => `${r.from}>${r.to}:${r.transitHours}:${r.vehicle}`).sort();

test('bundled policy pages match data/policies (run `npm run build:policies` if this fails)', () => {
  assert.equal(readFileSync(GENERATED_PATH, 'utf8'), renderPolicyPages());
});

test('parser reads policy IDs, sections, rules and the route table', () => {
  assert.deepEqual(loadBundledPolicyPages().map((p) => p.policyId), ['PG-TR', 'PG-CC', 'PG-CS', 'PG-SUB']);
  const cc = page('PG-CC');
  assert.deepEqual(cc.rules.map((r) => r.ruleId), ['CC-2.3', 'CC-3.2', 'CC-3.3', 'CC-3.4']);
  assert.match(cc.sections['3.2'], /2 hours or less/);
  assert.equal(cc.routes.length, 10);
  assert.match(page('PG-SUB').sectionRows['2.1']['Approved option'], /500 mL/);
});

test('spike network routes and safety stock match the policy pages', () => {
  assert.deepEqual(sortRoutes(expandRoutes(DEMO_ROUTES)), sortRoutes(expandRoutes(page('PG-CC').routes)));
  assert.equal(verifyPolicies(networkInput()).parameters.safetyStockDays.value, SAFETY_STOCK_DAYS);
});

test('demo network: nothing is blocked; H4 → H2 (a 4 h courier trip) must use a temperature-controlled van, with a citation', () => {
  const v = verifyPolicies(networkInput());
  assert.deepEqual(v.blockedMoves, []);
  assert.equal(v.vehicleChanges.length, 1);
  const [c] = v.vehicleChanges;
  assert.equal(`${c.from}->${c.to}`, 'H4->H2');
  assert.equal(c.instead, 'standard-courier');
  assert.equal(c.insteadLabel, 'standard courier');
  assert.equal(c.vehicle, 'tc-van');
  assert.equal(c.vehicleLabel, 'temperature-controlled van');
  assert.equal(c.ruleId, 'CC-3.2');
  assert.equal(c.citation, 'PG-CC §3.2');
  assert.match(c.quote, /Longer transits must use a temperature-controlled van/);
  assert.match(c.reason, /4 h; room-temperature products may use the courier only up to 2 h, so this route uses a temperature-controlled van/);
  assert.deepEqual(v.problems, []);
  const h4h2 = plannableRoutes(networkInput().routes, v).find((r) => r.from === 'H4' && r.to === 'H2');
  assert.equal(h4h2.vehicle, 'tc-van', 'the solver sees the route with the van');
});

test('a policy page whose CC-3.2 effect still says "Block the route" keeps blocking (an old Confluence page is never weaker)', () => {
  const old = POLICY_PAGES.map(({ file, markdown }) =>
    ({ ...parsePolicyMarkdown(file.startsWith('02') ? markdown.replace('Use a temperature-controlled van instead', 'Block the route') : markdown), source: file }));
  const v = verifyPolicies({ ...networkInput(), pages: old });
  assert.deepEqual(v.blockedMoves.map((m) => `${m.from}->${m.to}:${m.citation}`), ['H4->H2:PG-CC §3.2']);
  assert.equal(v.blockedMoves[0].vehicleLabel, 'standard courier');
  assert.deepEqual(v.vehicleChanges, []);
});

test('parameters and donor limits come from the pages', () => {
  const v = verifyPolicies(networkInput());
  const p = Object.fromEntries(Object.entries(v.parameters).map(([k, x]) => [k, x.value]));
  assert.deepEqual(p, { safetyStockDays: 3, handlingHours: 2, minExpiryDays: 30, caseSize: 12, courierMaxTransitHours: 2 });
  const limit = Object.fromEntries(v.donorLimits.map((d) => [d.hospitalId, d.maxDonateUnits]));
  assert.deepEqual(limit, { H1: 0, H2: 0, H3: 684, H4: 1092, H5: 132 });
  assert.ok(v.donorLimits.every((d) => d.maxDonateUnits % 12 === 0 && d.citation === 'PG-TR §2.2'));
});

test('editing a policy page changes which routes need a van', () => {
  const stricter = POLICY_PAGES.map(({ file, markdown }) =>
    ({ ...parsePolicyMarkdown(file.startsWith('02') ? markdown.replace('transit > 2 h', 'transit > 1 h') : markdown), source: file }));
  const v = verifyPolicies({ ...networkInput(), pages: stricter });
  assert.deepEqual(v.vehicleChanges.map((m) => `${m.from}->${m.to}`).sort(), ['H3->H5', 'H4->H2', 'H5->H2', 'H5->H3']);
  assert.deepEqual(v.blockedMoves, []);
});

test('controlled, refrigerated and frozen drugs follow their rules', () => {
  const base = networkInput();
  const all = expandRoutes(base.routes).length;
  const controlled = verifyPolicies({ ...base, drug: { ...base.drug, controlled: true } });
  assert.equal(controlled.blockedMoves.filter((m) => m.ruleId === 'CS-2.1').length, all);
  assert.ok(controlled.requirements.some((r) => r.ruleId === 'CS-2.3'));
  const cold = verifyPolicies({ ...base, drug: { ...base.drug, temperatureClass: 'refrigerated' } });
  assert.ok(cold.blockedMoves.filter((m) => m.ruleId === 'CC-3.3').every((m) => m.vehicle === 'standard-courier'));
  assert.ok(cold.blockedMoves.some((m) => m.ruleId === 'CC-3.3'));
  const frozen = verifyPolicies({ ...base, drug: { ...base.drug, temperatureClass: 'frozen' } });
  assert.equal(frozen.blockedMoves.filter((m) => m.ruleId === 'CC-2.3').length, all);
});

test('weather rule blocks a courier route only when a forecast is given', () => {
  const base = networkInput();
  assert.ok(verifyPolicies(base).notChecked.some((n) => n.ruleId === 'CC-3.4'));
  const v = verifyPolicies({ ...base, forecastByRoute: { 'H5->H1': 34 } });
  assert.ok(v.blockedMoves.some((m) => m.ruleId === 'CC-3.4' && m.from === 'H5' && m.to === 'H1'));
});

test('only substitutions written on the page are allowed, for the drug they name', () => {
  const v = verifyPolicies(networkInput());
  assert.deepEqual(v.allowances.map((a) => a.citation), ['PG-SUB §2.1']);
  assert.deepEqual(v.guardrails.map((g) => g.ruleId), ['SUB-1.2', 'SUB-4.1']);
  const other = verifyPolicies({ ...networkInput(), drug: { id: 'x', name: 'Heparin 5000 units/mL vial', temperatureClass: 'CRT', controlled: false } });
  assert.deepEqual(other.allowances, []);
  assert.equal(other.parameters.caseSize, undefined);
});

test('find-transfer avoids the blocked route and respects safety stock and whole cases', async () => {
  const r = await findTransfer({}, { accountId: 'reader' });
  assert.equal(r.status, 'proposed');
  assert.deepEqual(r.legs.map((l) => `${l.from}->${l.to}:${l.units}`), ['H4->H1:444', 'H3->H2:276', 'H4->H2:60', 'H3->H5:24']);
  assert.ok(r.legs.every((l) => l.units % 12 === 0));
  assert.deepEqual(r.timeline.worseOn, [], 'never worse than doing nothing within the timeline');
  assert.ok(r.outcome.every((h) => h.daysOfSupplyWithPlan >= 3));
  assert.match(r.source, /LP solver/);
  assert.doesNotMatch(r.source, /src\//);
  assert.deepEqual(r.blockedMovesAvoided, []);
  assert.deepEqual(r.legs.map((l) => l.vehicleLabel), ['temperature-controlled van', 'temperature-controlled van', 'temperature-controlled van', 'standard courier']);
  assert.deepEqual(r.vehicleRules.map((c) => `${c.from}->${c.to}:${c.vehicle}:${c.citation}`), ['H4->H2:tc-van:PG-CC §3.2']);
  assert.equal(r.vehicleRules[0].vehicleLabel, 'temperature-controlled van');
  assert.equal(r.vehicleRules[0].insteadLabel, 'standard courier');
  assert.match(r.answer, /Policy requires a temperature-controlled van on Hillcrest Regional → Riverside Medical Center \(PG-CC §3\.2\), not the courier\./);
  assert.equal(r.approvalRequired.citation, 'PG-TR §5.1');
  assert.deepEqual(r.shortfalls, []);
  assert.match(r.notice, /Synthetic/);
});

test('find-transfer can focus on one hospital', async () => {
  const r = await findTransfer({ hospital: 'Riverside' });
  assert.deepEqual(r.legs.map((l) => l.from), ['H3', 'H4']);
  assert.match((await findTransfer({ hospital: 'Nowhere' })).error, /No hospital matches/);
});

test('check-policy answers single moves with citations', async () => {
  const van = await checkPolicy({ from: 'Hillcrest', to: 'Riverside' });
  assert.equal(van.allowed, true);
  assert.deepEqual(van.blockedBy, []);
  assert.equal(van.route.vehicle, 'tc-van');
  assert.equal(van.route.vehicleLabel, 'temperature-controlled van');
  assert.equal(van.vehicleRequired.citation, 'PG-CC §3.2');
  assert.equal(van.vehicleRequired.vehicleLabel, 'temperature-controlled van');
  assert.equal(van.vehicleRequired.insteadLabel, 'standard courier');
  assert.equal(
    van.answer,
    "Hillcrest Regional → Riverside Medical Center is allowed only by temperature-controlled van: the route's standard courier takes 4 h, and room-temperature products may use the courier only up to 2 h (PG-CC §3.2). Up to 1092 units (PG-TR §2.2). A pharmacist must approve it.",
  );
  assert.equal((await checkPolicy({ from: 'H3', to: 'H2' })).vehicleRequired, null);
  const ok = await checkPolicy({ from: 'H3', to: 'H2' });
  assert.equal(ok.allowed, true);
  assert.equal(ok.donorLimit.maxDonateUnits, 684);
  const empty = await checkPolicy({ from: 'H1', to: 'H2' });
  assert.equal(empty.allowed, false);
  assert.match(empty.answer, /nothing above its safety stock/);
  assert.equal((await checkPolicy({ from: 'H1', to: 'H3' })).allowed, false);
  assert.match((await checkPolicy({ from: 'H1' })).error, /both/);
});

test('check-policy with no input summarises the network', async () => {
  const r = await checkPolicy({}, { principal: { accountId: 'reader' } });
  assert.equal(r.answer, 'No move in the network is blocked by policy. 1 route(s) must use a temperature-controlled van instead of the courier: Hillcrest Regional → Riverside Medical Center (PG-CC §3.2).');
  assert.deepEqual(r.vehicleChanges.map((c) => `${c.from}->${c.to}`), ['H4->H2']);
  assert.equal(r.vehicleChanges[0].vehicleLabel, 'temperature-controlled van');
  assert.equal(r.vehicleChanges[0].insteadLabel, 'standard courier');
  assert.equal(r.donorLimits.length, 5);
  assert.equal(r.policiesRead.length, 4);
});
