// Owner: P4 · Records and launch. Run: npm test
// #85: a site seeded before a policy change keeps the old pages unless the seed updates them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fakeSite, memoryKv } from './fake-site.mjs';
import { getSeedState, runSeed, SEED_STEPS } from '../../src/p4-records/seed/seed-network.js';
import { markdownToStorage } from '../../src/p4-records/confluence/markdown-to-storage.js';
import { POLICY_PAGES } from '../../src/p2-rovo/verifier/policy-pages.generated.js';
import { loadPolicies } from '../../src/p2-rovo/verifier/policy-source.js';
import { checkPolicy, findTransfer } from '../../src/index.js';
import { P4_KEYS } from '../../src/shared/storage-keys.js';

const LEAD = 'acc-lead';
const COLD_TITLE = 'Cold-Chain and Temperature Limits for Drug Transport';
const coldMarkdown = POLICY_PAGES.find((p) => p.markdown.includes('Policy ID | PG-CC')).markdown;
// PG-CC as seeded before #70: CC-3.2 blocked long courier routes instead of sending them by van.
const PRE_70_COLD = markdownToStorage(coldMarkdown.replace('Use a temperature-controlled van instead', 'Block the route'));

/** A site seeded before #85: its seed state has no policy hashes, and PG-CC still has the pre-#70 text. */
async function seededBefore85() {
  const { site, client } = fakeSite();
  const kv = memoryKv();
  assert.equal((await runSeed({ client, kv, accountId: LEAD })).done, true);
  const state = await kv.get(P4_KEYS.seedState);
  for (const record of Object.values(state.pages.policies)) delete record.hash;
  await kv.set(P4_KEYS.seedState, state);
  site.pages.find((p) => p.title === COLD_TITLE).body.value = PRE_70_COLD;
  return { site, client, kv };
}

/** What the Verifier reads from the seeded space. */
const siteLoad = (site) => () =>
  loadPolicies({
    fetchPage: async (title) => {
      const pg = site.pages.find((p) => p.title === title && p.spaceId === site.spaces[0].id);
      return pg ? { id: pg.id, title, spaceKey: 'PGPOL', body: pg.body.value, version: pg.version.number } : null;
    },
  });

const moves = (list) => list.map((m) => `${m.from}->${m.to}`).sort();

test('a fresh seed records which bundled policy text each page holds, and is done', async () => {
  const { client } = fakeSite();
  const kv = memoryKv();
  await runSeed({ client, kv, accountId: LEAD });
  const state = await getSeedState(kv);
  assert.ok(state.completed.includes('policyPages'));
  assert.ok(Object.values(state.pages.policies).every((p) => /^[0-9a-f]{16}$/.test(p.hash)));
});

test('pages seeded from older policy text are updated in place, and the live answer becomes the current one (#85)', async () => {
  const { site, client, kv } = await seededBefore85();
  const before = await checkPolicy({}, undefined, { load: siteLoad(site) });
  assert.ok(moves(before.blockedMoves).includes('H4->H2'), 'reproduces the live site: H4→H2 blocked');
  assert.equal((await findTransfer({}, undefined, { load: siteLoad(site) })).planId, 'TP-1c89ff82');

  assert.equal((await getSeedState(kv)).completed.includes('policyPages'), false, 'the map and Rovo offer the seed again');
  const pageCount = site.pages.length;
  const r = await runSeed({ client, kv, accountId: LEAD });
  assert.equal(r.done, true);
  assert.equal(site.pages.length, pageCount, 'no new pages');
  const cold = site.pages.find((p) => p.title === COLD_TITLE);
  assert.equal(cold.version.number, 2);
  assert.match(cold.body.value, /Use a temperature-controlled van instead/);
  const info = r.log.find((l) => l.step === 'policyPages').info;
  assert.ok(info.updated.includes('PG-CC'));
  assert.deepEqual(info.kept, []);

  const after = await checkPolicy({}, undefined, { load: siteLoad(site) });
  assert.equal(moves(after.blockedMoves).includes('H4->H2'), false);
  assert.deepEqual(moves(after.vehicleChanges), ['H4->H2']);
  assert.equal(after.policySources.summary, 'All policies read from Confluence.');
  assert.equal((await findTransfer({}, undefined, { load: siteLoad(site) })).planId, 'TP-59b1babc');
});

test('once the pages are current, running the seed again writes nothing', async () => {
  const { site, client, kv } = await seededBefore85();
  await runSeed({ client, kv, accountId: LEAD });
  const calls = site.calls.length;
  const r = await runSeed({ client, kv, accountId: LEAD });
  assert.equal(r.done, true);
  assert.deepEqual(r.log, []);
  assert.equal(site.calls.length, calls, 'no Confluence or Jira calls');
});

test('a policy page someone edited on the site is kept, not overwritten', async () => {
  const { site, client, kv } = await seededBefore85();
  const cold = site.pages.find((p) => p.title === COLD_TITLE);
  cold.body.value = '<p>Our hospital rules.</p>' + PRE_70_COLD;
  cold.version = { number: 4, authorId: 'acc-pharmacist' };
  const r = await runSeed({ client, kv, accountId: LEAD });
  assert.equal(r.done, true);
  assert.deepEqual(r.log.find((l) => l.step === 'policyPages').info.kept, ['PG-CC']);
  assert.equal(cold.version.number, 4);
  assert.match(cold.body.value, /^<p>Our hospital rules\.<\/p>/);
  assert.equal((await kv.get(P4_KEYS.seedState)).pages.policies['PG-CC'].kept, true);
  assert.equal((await runSeed({ client, kv, accountId: LEAD })).log.length, 0, 'not asked again until the bundled text changes');

  await bundledTextChanges(kv, 'PG-CC');
  const again = await runSeed({ client, kv, accountId: LEAD });
  assert.deepEqual(again.log.find((l) => l.step === 'policyPages').info.kept, ['PG-CC'], 'still kept after a later policy change');
  assert.equal(cold.version.number, 4);
});

/** As if a later build changed this policy's bundled text. */
async function bundledTextChanges(kv, policyId) {
  const state = await kv.get(P4_KEYS.seedState);
  state.pages.policies[policyId].hash = 'older-build';
  await kv.set(P4_KEYS.seedState, state);
}

test("the seed's own latest version is updated even when written by another account than the page's creator", async () => {
  const { site, client, kv } = await seededBefore85();
  await runSeed({ client, kv, accountId: LEAD });
  const cold = site.pages.find((p) => p.title === COLD_TITLE);
  cold.authorId = 'acc-lead'; // created as the signed-in admin, later updated as the app
  cold.body.value = PRE_70_COLD;
  await bundledTextChanges(kv, 'PG-CC');
  const r = await runSeed({ client, kv, accountId: LEAD });
  assert.deepEqual(r.log.find((l) => l.step === 'policyPages').info.updated, ['PG-CC']);
  assert.equal(cold.version.number, 3);
});

test('only a Jira admin can update the policy pages', async () => {
  const { site, client, kv } = await seededBefore85();
  const r = await runSeed({ client, kv, accountId: 'acc-pharmacist' });
  assert.equal(r.done, false);
  assert.equal(r.next, 'policyPages');
  assert.equal(site.pages.find((p) => p.title === COLD_TITLE).body.value, PRE_70_COLD);
});

test('a page deleted on the site is created again', async () => {
  const { site, client, kv } = await seededBefore85();
  site.pages = site.pages.filter((p) => p.title !== COLD_TITLE);
  const r = await runSeed({ client, kv, accountId: LEAD });
  assert.deepEqual(r.log.find((l) => l.step === 'policyPages').info.created, ['PG-CC']);
  assert.ok(site.pages.some((p) => p.title === COLD_TITLE));
});

test('#98: when Confluence is unavailable on re-seed, finish Jira-only, clear stale pointers and say both steps were skipped', async () => {
  const { site, client, kv } = await seededBefore85();
  site.confluenceStatus = 403;
  const before = await kv.get(P4_KEYS.seedState);
  assert.ok(before.space && before.pages, 'the old seed still has Confluence pointers');
  const cold = site.pages.find((p) => p.title === COLD_TITLE);

  const r = await runSeed({ client, kv, accountId: LEAD });
  assert.equal(r.done, true);
  assert.equal(r.failed, false);
  assert.deepEqual(r.state.errors, []);
  assert.deepEqual(r.state.completed, SEED_STEPS);
  assert.equal(r.state.confluence.available, false);
  assert.match(r.state.confluence.reason, /HTTP 403/);
  assert.equal(r.state.space, undefined, 'stale space pointer is cleared');
  assert.equal(r.state.pages, undefined, 'stale page records are cleared');

  const saved = await kv.get(P4_KEYS.seedState);
  assert.equal(saved.confluence.available, false);
  assert.equal(saved.space, undefined);
  assert.equal(saved.pages, undefined);
  assert.deepEqual(saved.completed, SEED_STEPS);

  for (const step of ['space', 'policyPages']) {
    const entry = r.log.find((l) => l.step === step);
    assert.equal(entry?.ok, true, `${step} was logged as skipped, not failed`);
    assert.equal(entry.info?.skipped, true);
    assert.equal(entry.info.reason, r.state.confluence.reason);
  }
  assert.equal(cold.version.number, 1, 'the old page was left as it was');
  assert.equal((await getSeedState(kv)).completed.includes('policyPages'), true, 'a Jira-only seed stays complete');

  // Confluence is installed again: the explicit seed retries the space and updates the old policy page.
  site.confluenceStatus = null;
  const restored = await runSeed({ client, kv, accountId: LEAD });
  assert.equal(restored.done, true, JSON.stringify(restored.state.errors));
  assert.equal(restored.failed, false);
  assert.equal(restored.state.confluence.available, true);
  assert.equal(cold.version.number, 2);
  assert.match(cold.body.value, /Use a temperature-controlled van instead/);
  assert.deepEqual(restored.log.find((l) => l.step === 'policyPages').info.updated, ['PG-CC']);
});

test('#98: a real Confluence server error stops the seed instead of hiding it as unavailable', async () => {
  const { site, client, kv } = await seededBefore85();
  site.confluenceStatus = 500;
  const r = await runSeed({ client, kv, accountId: LEAD });
  assert.equal(r.done, false);
  assert.equal(r.failed, true);
  assert.equal(r.state.errors[0].step, 'policyPages');
  assert.match(r.state.errors[0].message, /Look up Confluence space PGPOL failed \(HTTP 500/);
  assert.equal(r.state.confluence.available, true, 'a 5xx is not treated as "not installed"');
  assert.ok(r.state.space && r.state.pages, 'pointers remain for the next retry');
});

test('#98: a non-admin fails the admin check before Confluence is probed', async () => {
  const { site, client, kv } = await seededBefore85();
  site.confluenceStatus = 403;
  const calls = site.calls.length;
  const r = await runSeed({ client, kv, accountId: 'acc-pharmacist' });
  assert.equal(r.done, false);
  assert.equal(r.failed, true);
  assert.equal(r.next, 'policyPages');
  assert.match(r.state.errors[0].message, /admin/i);
  assert.equal(r.state.confluence.available, true);
  assert.equal(site.calls.slice(calls).some((c) => c.startsWith('confluence ')), false, 'no Confluence probe as a non-admin');
});
