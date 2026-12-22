// Area: Rovo agents. The seed-demo-network Rovo action, the fallback for the map's Seed button (#35).
// Runs the records module's real seed against the records module's in-memory fake site. Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fakeSite, memoryKv } from '../p4-records/fake-site.mjs';
import { runSeed, SEED_STEPS, TIME_BUDGET_MS } from '../../src/p4-records/seed/seed-network.js';
import { makeSeedDemoNetwork, seedAnswer, SEED_PASS_BUDGET_MS } from '../../src/p2-rovo/actions/seed-demo-network.js';
import * as entry from '../../src/index.js';

const asUser = (accountId) => ({ accountId });

function action(opts, extra = {}) {
  const { site, client } = fakeSite(opts);
  const kv = memoryKv();
  return { site, kv, seed: makeSeedDemoNetwork({ client: () => client, kv, ...extra }) };
}

test('a Jira admin seeds the demo network from Rovo: PGS project and PGPOL policy space', async () => {
  const { site, seed } = action();
  let r;
  let passes = 0;
  do {
    r = await seed({}, asUser('acc-lead'));
    passes += 1;
    assert.equal(r.ok, true, r.answer);
  } while (!r.done && passes < SEED_STEPS.length);
  assert.equal(r.done, true);
  assert.equal(r.project.key, 'PGS');
  assert.equal(r.space.key, 'PGPOL');
  assert.match(r.answer, /^The demo hospital network is seeded \(synthetic data\): .*PGS.*PGPOL/);
  assert.match(r.answer, /Open the shortage incident/);
  assert.equal(site.projects.length, 1);
  assert.ok(site.pages.length > 0);
});

test('seeding again reuses everything and creates nothing new', async () => {
  const { site, seed } = action();
  for (let i = 0; i < SEED_STEPS.length; i += 1) if ((await seed({}, asUser('acc-lead'))).done) break;
  const before = { projects: site.projects.length, spaces: site.spaces.length, pages: site.pages.length };
  const again = await seed({}, asUser('acc-lead'));
  assert.equal(again.done, true);
  assert.deepEqual({ projects: site.projects.length, spaces: site.spaces.length, pages: site.pages.length }, before);
});

test('a user who is not a Jira admin gets a plain refusal, and nothing is created on the site', async () => {
  const { site, seed } = action();
  const r = await seed({}, asUser('acc-pharmacist'));
  assert.equal(r.ok, false);
  assert.equal(r.done, false);
  assert.match(r.error, /Only a Jira admin can seed/);
  assert.match(r.answer, /^The seed stopped at the policy space in Confluence: Only a Jira admin/);
  assert.equal(site.spaces.length + site.pages.length + site.projects.length, 0);
});

test('no signed-in user: the seed does not run', async () => {
  let called = false;
  const seed = makeSeedDemoNetwork({ seed: async () => { called = true; }, client: () => null, kv: memoryKv() });
  const r = await seed({}, {});
  assert.equal(r.ok, false);
  assert.equal(called, false);
  assert.match(r.answer, /needs a signed-in Jira admin/);
});

test('Jira-only site: the seed finishes without Confluence and says what that means', async () => {
  const { site, seed } = action({ confluenceStatus: 403 });
  let r;
  for (let i = 0; i < SEED_STEPS.length; i += 1) if ((r = await seed({}, asUser('acc-lead'))).done) break;
  assert.equal(r.done, true);
  assert.equal(r.space, null);
  assert.match(r.answer, /policy pages were skipped/);
  assert.equal(site.projects.length, 1);
});

test('an unfinished pass reports progress and asks to run it again', () => {
  const r = seedAnswer({ done: false, failed: false, progress: { completed: 2, total: 5 }, next: 'policyPages', state: { completed: ['network', 'space'], errors: [] } });
  assert.equal(r.ok, true);
  assert.equal(r.done, false);
  assert.match(r.answer, /^Seeding: 2 of 5 steps done\. Next: the sample policy pages\. Run seed-demo-network again/);
});

test('the Rovo action passes a shorter time budget than the map, and runSeed honours it', async () => {
  assert.ok(SEED_PASS_BUDGET_MS < TIME_BUDGET_MS && SEED_PASS_BUDGET_MS <= 6000);
  let got;
  await makeSeedDemoNetwork({ seed: async (args) => { got = args.budgetMs; return { done: true, state: {} }; }, client: () => null, kv: memoryKv() })({}, asUser('acc-lead'));
  assert.equal(got, SEED_PASS_BUDGET_MS);

  // Clock: start at 0, first step check at 0, second step check at 5 s. A 4 s budget stops after one step.
  const { client } = fakeSite();
  const times = [0, 0, 5000];
  const r = await runSeed({ client, kv: memoryKv(), accountId: 'acc-lead', now: () => times.shift() ?? 5000, budgetMs: 4000 });
  assert.equal(r.progress.completed, 1);
  assert.equal(r.next, SEED_STEPS[1]);
});

test('wired into Forge: index export, manifest action on the agent, never an MCP tool', () => {
  assert.equal(typeof entry.seedDemoNetwork, 'function');
  const manifest = readFileSync(new URL('../../manifest.yml', import.meta.url), 'utf8');
  assert.match(manifest, /- key: seed-demo-network\n\s+name: Seed demo network\n\s+function: seed-demo-network-fn\n\s+actionVerb: CREATE/);
  assert.match(manifest, /- key: seed-demo-network-fn\n\s+handler: index\.seedDemoNetwork/);
  assert.match(manifest, /actions:[\s\S]*- seed-demo-network\n\s+skills:/);
  const mcpTools = manifest.match(/rovo:mcp:[\s\S]*?tools:\n((?:\s+- .+\n)+)/)[1];
  assert.doesNotMatch(mcpTools, /seed-demo-network/);
});
