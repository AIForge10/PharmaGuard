// Owner: P2 · Rovo agents. Run: npm test
// The Verifier reading policy pages from Confluence, with a fake Confluence (no network).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { POLICY_PAGES } from '../../src/p2-rovo/verifier/policy-pages.generated.js';
import { parsePolicyMarkdown } from '../../src/p2-rovo/verifier/parse-policy.js';
import { markdownToStorage, storageToMarkdown } from '../../src/p2-rovo/verifier/storage-format.js';
import { loadBundledPolicyPages, loadPolicies } from '../../src/p2-rovo/verifier/policy-source.js';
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

test('editing the Confluence page changes what PharmaGuard blocks', async () => {
  const stricter = fakeConfluence((md) => md.replace('transit > 2 h', 'transit > 1 h'));
  const load = () => loadPolicies({ fetchPage: stricter });
  const r = await checkPolicy({}, undefined, { load });
  assert.deepEqual(r.blockedMoves.map((m) => `${m.from}->${m.to}`).sort(), ['H3->H5', 'H4->H2', 'H5->H2', 'H5->H3']);
  assert.match(r.blockedMoves[0].source, /^Confluence page "Cold-Chain/);
  const plan = await findTransfer({}, undefined, { load });
  assert.ok(!plan.legs.some((l) => `${l.from}->${l.to}` === 'H5->H2'));
  assert.equal(plan.policySources.summary, 'All policies read from Confluence.');
});

test('falls back to the bundled page per policy, and says why', async () => {
  const onlyCold = async (title) => (title.startsWith('Cold-Chain') ? fakeConfluence()(title) : null);
  const partial = await loadPolicies({ fetchPage: onlyCold });
  assert.equal(partial.summary, '1 of 4 policies read from Confluence; the rest from the bundled sample pages.');
  assert.match(partial.sources.find((s) => s.policyId === 'PG-TR').note, /No Confluence page/);

  const down = await loadPolicies({ fetchPage: async () => { throw new Error('HTTP 401'); } });
  assert.equal(down.summary, 'Policies read from the bundled sample pages (none found in Confluence).');
  assert.match(down.sources[0].note, /not reachable \(HTTP 401\)/);

  const empty = await loadPolicies({ fetchPage: async (title) => ({ title, body: '<p>Draft, no rules yet.</p>', version: 1 }) });
  assert.match(empty.sources[0].note, /no PG-TR Rules table/);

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
