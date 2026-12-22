// Area: Rovo agents. Run: npm test
// The Verifier reading policy pages from Confluence, with a fake Confluence (no network).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { POLICY_PAGES } from '../../src/p2-rovo/verifier/policy-pages.generated.js';
import { parsePolicyMarkdown } from '../../src/p2-rovo/verifier/parse-policy.js';
import { markdownToStorage, storageToMarkdown } from '../../src/p2-rovo/verifier/storage-format.js';
import { confluencePageFetcher, loadBundledPolicyPages, loadPolicies } from '../../src/p2-rovo/verifier/policy-source.js';
import { expandRoutes, policyPageIssues, verifyPolicies } from '../../src/p2-rovo/verifier/policy-verifier.js';
import { networkInput } from '../../src/p2-rovo/spike/supply-view.js';
import { approvePlan } from '../../src/p2-rovo/approval/approve-plan.js';
import { checkPolicy, findTransfer } from '../../src/index.js';

const titleOf = (md) => md.match(/^# (.+)$/m)[1];
const comparable = (p) => ({ policyId: p.policyId, title: p.title, sections: p.sections, sectionRows: p.sectionRows, rules: p.rules, routes: p.routes });

// A fake Confluence holding the sample pages as published by markdownToStorage, optionally edited.
function fakeConfluence(edit = (md) => md) {
  const byTitle = new Map(POLICY_PAGES.map(({ markdown }) => [titleOf(markdown), edit(markdown)]));
  return async (title) => {
    const md = byTitle.get(title);
    return md === undefined ? null : { id: '1', title, body: markdownToStorage(md), version: 3, url: 'https://example.atlassian.net/wiki/x' };
  };
}

test('every sample page survives Markdown → Confluence storage → back unchanged', () => {
  for (const { file, markdown } of POLICY_PAGES) {
    const roundTrip = parsePolicyMarkdown(storageToMarkdown(markdownToStorage(markdown), titleOf(markdown)));
    assert.deepEqual(comparable(roundTrip), comparable(parsePolicyMarkdown(markdown)), file);
  }
});

test('reads a page the way the Confluence editor stores it (colgroup, attributes, entities, macros)', () => {
  const storage = `
    <ac:structured-macro ac:name="info"><ac:rich-text-body><p><strong>SAMPLE POLICY.</strong> Synthetic.</p></ac:rich-text-body></ac:structured-macro>
    <table data-layout="default" ac:local-id="t1"><colgroup><col style="width: 200px;" /></colgroup><tbody>
      <tr><th><p><strong>Field</strong></p></th><th><p><strong>Value</strong></p></th></tr>
      <tr><td><p>Policy ID</p></td><td><p>PG-CC</p></td></tr></tbody></table>
    <h2>3. Transport rules</h2>
    <p>3.2&nbsp;<strong>Standard courier limit.</strong> CRT products may travel by standard courier only when the transit time is <strong>2&nbsp;hours or less</strong>.</p>
    <table><tbody><tr><th><p>Rule ID</p></th><th><p>Section</p></th><th><p>Applies to</p></th><th><p>Condition</p></th><th><p>Effect</p></th></tr>
      <tr><td><p>CC-3.2</p></td><td><p>3.2</p></td><td><p>CRT products</p></td><td><p>Route vehicle = standard courier and transit &gt; 2 h</p></td><td><p>Block the route</p></td></tr>
      <tr><td><p>CC-3.4</p></td><td><p>3.4</p></td><td><p>All products</p></td><td><p>Forecast &lt; 10 &deg;C or &gt; 30 &deg;C</p></td><td><p>Block the route</p></td></tr></tbody></table>
    <table><tbody><tr><th><p>Route</p></th><th><p>Transit (h)</p></th><th><p>Vehicle</p></th></tr>
      <tr><td><p>H4 Hillcrest &rarr; H2 Riverside</p></td><td><p>4.0</p></td><td><p>Standard courier</p></td></tr>
      <tr><td><p>H1 Northside &#8596; H2 Riverside</p></td><td><p>1.0</p></td><td><p>Standard courier</p></td></tr></tbody></table>`;
  const page = parsePolicyMarkdown(storageToMarkdown(storage, 'Cold-Chain and Temperature Limits for Drug Transport'));
  assert.equal(page.policyId, 'PG-CC');
  assert.equal(page.title, 'Cold-Chain and Temperature Limits for Drug Transport');
  assert.match(page.sections['3.2'], /2 hours or less/);
  assert.equal(page.rules[0].condition, 'Route vehicle = standard courier and transit > 2 h');
  assert.equal(page.rules[1].condition, 'Forecast < 10 °C or > 30 °C');
  assert.deepEqual(page.routes, [
    { from: 'H4', to: 'H2', bothWays: false, transitHours: 4, vehicle: 'standard-courier' },
    { from: 'H1', to: 'H2', bothWays: true, transitHours: 1, vehicle: 'standard-courier' },
  ]);
});

test('Confluence pages are used when present, with their source', async () => {
  const r = await loadPolicies({ fetchPage: fakeConfluence() });
  assert.equal(r.summary, 'All policies read from Confluence.');
  assert.ok(r.sources.every((s) => s.from === 'confluence' && /^Confluence page "/.test(s.source)));
  assert.deepEqual(r.pages.map(comparable), loadBundledPolicyPages().map(comparable));
});

test('editing the Confluence page changes which routes need a van', async () => {
  const stricter = fakeConfluence((md) => md.replace('transit > 2 h', 'transit > 1 h'));
  const load = () => loadPolicies({ fetchPage: stricter });
  const r = await checkPolicy({}, undefined, { load });
  assert.deepEqual(r.vehicleChanges.map((m) => `${m.from}->${m.to}`).sort(), ['H3->H5', 'H4->H2', 'H5->H2', 'H5->H3']);
  assert.ok(r.vehicleChanges.every((m) => m.vehicle === 'tc-van' && m.vehicleLabel === 'temperature-controlled van' && m.insteadLabel === 'standard courier'));
  assert.match(r.vehicleChanges[0].source, /^Confluence page "Cold-Chain/);
  const plan = await findTransfer({}, undefined, { load });
  const vans = new Set(r.vehicleChanges.map((m) => `${m.from}->${m.to}`));
  assert.ok(plan.legs.every((l) => !vans.has(`${l.from}->${l.to}`) || l.vehicle === 'tc-van'), 'a leg on such a route goes by van');

  // A Confluence page that still says "Block the route" blocks those routes instead.
  const blocking = fakeConfluence((md) => md.replace('transit > 2 h', 'transit > 1 h').replace('Use a temperature-controlled van instead', 'Block the route'));
  const old = await checkPolicy({}, undefined, { load: () => loadPolicies({ fetchPage: blocking }) });
  assert.match(old.policySources.summary, /PG-CC §3.2 blocks the route.*Update sample policy pages/);
  assert.deepEqual(old.blockedMoves.map((m) => `${m.from}->${m.to}`).sort(), ['H3->H5', 'H4->H2', 'H5->H2', 'H5->H3']);
  assert.equal(plan.policySources.summary, 'All policies read from Confluence.');
});

test('falls back to the bundled page per policy, and says why', async () => {
  const onlyCold = async (title) => (title.startsWith('Cold-Chain') ? fakeConfluence()(title) : null);
  const partial = await loadPolicies({ fetchPage: onlyCold });
  assert.equal(partial.summary, '1 of 4 policies read from Confluence; the rest from the bundled sample pages.');
  assert.match(partial.sources.find((s) => s.policyId === 'PG-TR').note, /No Confluence page/);

  const down = await loadPolicies({ fetchPage: async () => { throw new Error('HTTP 401'); } });
  assert.equal(down.summary, 'Policies read from the bundled sample pages (none usable in Confluence).');
  assert.match(down.sources[0].note, /not reachable \(HTTP 401\)/);

  const empty = await loadPolicies({ fetchPage: async (title) => ({ title, body: '<p>Draft, no rules yet.</p>', version: 1 }) });
  assert.match(empty.sources[0].warning, /is missing rule TR-2.1/);

  const slow = await loadPolicies({ fetchPage: () => new Promise(() => {}), timeoutMs: 20 });
  assert.match(slow.sources[0].note, /no answer within/);
});

test('an approval records where each policy came from', async () => {
  const store = new Map();
  const memory = { get: async (k) => store.get(k), set: async (k, v) => void store.set(k, structuredClone(v)) };
  const load = () => loadPolicies({ fetchPage: fakeConfluence() });
  const { planId } = await findTransfer({}, undefined, { load });
  const r = await approvePlan({ planId, approverAccountId: 'acc', channel: 'rovo', store: memory, load });
  assert.equal(r.approved, true);
  assert.ok(store.get(`approval:${planId}`).policySources.every((s) => s.from === 'confluence'));
});

// ---- Review fixes: fail closed on incomplete pages, and read only from the trusted space ----

test('a Confluence page missing a rule, or with an unreadable number, is not used; the rule stays on', async () => {
  for (const [label, edit, why] of [
    ['row deleted', (md) => md.replace(/^\| CC-3\.2 .*\n/m, ''), /is missing rule CC-3\.2/],
    ['number unreadable', (md) => md.replace('transit > 2 h', 'transit is too long'), /no readable number in CC-3\.2/],
  ]) {
    const load = () => loadPolicies({ fetchPage: fakeConfluence((md) => (md.includes('Policy ID | PG-CC') ? edit(md) : md)) });
    const r = await checkPolicy({}, undefined, { load });
    assert.deepEqual(r.vehicleChanges.map((m) => `${m.from}->${m.to}`), ['H4->H2'], `${label}: the rule stays on`);
    assert.match(r.vehicleChanges[0].source, /^Sample policy page/, `${label}: the bundled PG-CC is used`);
    assert.match(r.policySources.summary, /3 of 4 policies read from Confluence/);
    assert.match(r.policySources.summary, why);
    assert.match(r.answer, /Warning:/, `${label}: the answer itself carries the warning`);
  }
});

test('if a blocking rule still has an unreadable number, the routes it covers stay blocked', () => {
  const broken = loadBundledPolicyPages().map((p) =>
    p.policyId === 'PG-CC'
      ? { ...p, rules: p.rules.map((r) => (r.ruleId === 'CC-3.2' ? { ...r, condition: 'transit is too long' } : r)) }
      : p,
  );
  const v = verifyPolicies({ ...networkInput(), pages: broken });
  const courierRoutes = expandRoutes(networkInput().routes).filter((r) => r.vehicle === 'standard-courier');
  assert.equal(v.blockedMoves.filter((m) => m.ruleId === 'CC-3.2').length, courierRoutes.length);
  assert.ok(v.problems.some((p) => /CC-3\.2/.test(p)));
});

test('find-transfer and approve-plan refuse to plan on broken policy rules', async () => {
  const broken = loadBundledPolicyPages().map((p) =>
    p.policyId === 'PG-TR' ? { ...p, rules: p.rules.map((r) => (r.ruleId === 'TR-2.4' ? { ...r, condition: 'whole cases only' } : r)) } : p,
  );
  const load = async () => ({ pages: broken, sources: [], summary: 'test', warnings: [] });
  const plan = await findTransfer({}, undefined, { load });
  assert.match(plan.error, /TR-2\.4/);
});

// A fake Confluence REST API holding pages in two spaces, for the real fetcher.
function fakeRest(pagesBySpace) {
  const spaces = [{ id: '100', key: 'PGPOL' }, { id: '200', key: 'SANDBOX' }];
  const calls = [];
  const request = async (r) => {
    const path = r.value ?? String(r);
    calls.push(path);
    const q = new URLSearchParams(path.split('?')[1]);
    if (path.startsWith('/wiki/api/v2/spaces')) return { results: spaces.filter((s) => s.key === q.get('keys')) };
    const spaceId = q.get('space-id');
    const title = q.get('title');
    // Like a careless API: return same-title pages from every space; the fetcher must still pick its own.
    const results = Object.entries(pagesBySpace).flatMap(([sid, pages]) =>
      pages.filter((p) => p.title === title).map((p) => ({ ...p, spaceId: sid, status: 'current', version: { number: 1 } })),
    );
    return { results: results.sort((a) => (a.spaceId === spaceId ? 1 : -1)), _links: { base: 'https://x.atlassian.net/wiki' } };
  };
  return { request, calls };
}

test('only the trusted policy space is read; a same-title page in another space is ignored', async () => {
  const cold = POLICY_PAGES.find((p) => p.markdown.includes('Policy ID | PG-CC')).markdown;
  const title = titleOf(cold);
  const weakened = cold.replace(/^\| CC-3\.2 .*\n/m, '').replace(/^\| CC-2\.3 .*\n/m, '');
  const { request, calls } = fakeRest({
    100: [{ id: 'good', title, body: { storage: { value: markdownToStorage(cold) } } }],
    200: [{ id: 'evil', title, body: { storage: { value: markdownToStorage(weakened) } } }],
  });
  const fetchPage = confluencePageFetcher({ spaceKey: 'PGPOL', request });
  const page = await fetchPage(title);
  assert.equal(page.id, 'good');
  assert.equal(page.spaceKey, 'PGPOL');
  assert.ok(calls.some((c) => c.includes('space-id=100')), 'pages are queried inside the trusted space');

  const onlySandbox = fakeRest({ 200: [{ id: 'evil', title, body: { storage: { value: markdownToStorage(weakened) } } }] });
  assert.equal(await confluencePageFetcher({ spaceKey: 'PGPOL', request: onlySandbox.request })(title), null);

  const missingSpace = await loadPolicies({ fetchPage: confluencePageFetcher({ spaceKey: 'NOPE', request }) });
  assert.match(missingSpace.sources[0].note, /no Confluence space with key NOPE/);
});

test("the records module's seed converter produces pages the Verifier reads exactly like the originals", async () => {
  const { markdownToStorage: p4ToStorage } = await import('../../src/p4-records/confluence/markdown-to-storage.js');
  for (const { file, markdown } of POLICY_PAGES) {
    const viaP4 = parsePolicyMarkdown(storageToMarkdown(p4ToStorage(markdown), titleOf(markdown)));
    assert.deepEqual(comparable(viaP4), comparable(parsePolicyMarkdown(markdown)), file);
    assert.deepEqual(policyPageIssues(viaP4, loadBundledPolicyPages().find((p) => p.policyId === viaP4.policyId)), [], file);
  }
});

test('legacy courier policy cannot silently replace an active approval through the map or Rovo', async () => {
  const fetchPage = fakeConfluence((md) => md.replace('Use a temperature-controlled van instead', 'Block the route'));
  const load = () => loadPolicies({ fetchPage });
  const planIds = ['TP-59b1babc'];
  const plan = await findTransfer({}, undefined, {
    load, getApproval: async () => null, fromJira: async () => null,
    earlierFromJira: async () => ({ action: 'replaces', planIds, openTasks: ['PGS-11'] }),
  });
  assert.equal(plan.earlierPlan.action, 'blocked');
  assert.match(plan.answer, /approved plan is in progress.*TP-59b1babc.*PG-CC/);
  for (const channel of ['map', 'rovo']) {
    const result = await approvePlan({
      channel, load, planId: plan.planId, approverAccountId: 'acc-pharmacist',
      store: { get: async () => null },
      writers: { checkEarlierPlans: async () => ({ supersede: { planIds, tasks: [{ key: 'PGS-11' }] } }) },
    });
    assert.equal(result.approved, false);
    assert.match(result.error, /Resolve the policy warning/);
  }
});
