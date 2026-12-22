// Area: 3D map
// The command map's resolver registers every key the map calls (static/command-map/src/shared/bridge-api.js), and the
// Rovo read adapters pass the payload through. Runs with the root `npm test` (node:test), not vitest.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mapResolverFunctions } from '../../src/p1-map/resolver.js';
import { P4_RESOLVER_FUNCTIONS } from '../../src/p4-records/handlers.js';
import { resolver } from '../../src/index.js';
import { readFileSync } from 'node:fs';

// bridge-api.js imports JSON the Vite way, so read its RESOLVER_KEYS block as text instead of importing it.
const bridgeSource = readFileSync(new URL('../../static/command-map/src/shared/bridge-api.js', import.meta.url), 'utf8');
const keysBlock = bridgeSource.slice(bridgeSource.indexOf('RESOLVER_KEYS = Object.freeze({'), bridgeSource.indexOf('});'));
const RESOLVER_KEYS = Object.fromEntries([...keysBlock.matchAll(/(\w+): '([^']+)'/g)].map((m) => [m[1], m[2]]));

const approvePlan = async () => ({ approved: true });
const fns = mapResolverFunctions({ approvePlan });

test('every key the map calls is registered', () => {
  assert.ok(Object.keys(RESOLVER_KEYS).length >= 8, 'RESOLVER_KEYS was read from bridge-api.js');
  for (const key of Object.values(RESOLVER_KEYS)) assert.equal(typeof fns[key], 'function', key);
});

test("all of the records module's resolver functions are registered, and approvePlan is the one passed in", () => {
  for (const key of Object.keys(P4_RESOLVER_FUNCTIONS)) assert.equal(fns[key], P4_RESOLVER_FUNCTIONS[key], key);
  assert.equal(fns.approvePlan, approvePlan);
});

test('src/index.js exports the resolver handler the manifest names (index.resolver)', () => {
  assert.equal(typeof resolver, 'function');
});

test('p2 read adapters answer from the actions with the resolver payload', async () => {
  const supply = await fns['p2.daysOfSupply']({ payload: { hospital: 'H1' }, context: {} });
  assert.equal(supply.hospitals?.length ?? 1, 1);
  const plan = await fns['p2.findTransfer']({ payload: undefined, context: {} });
  assert.match(plan.planId, /^TP-[0-9a-f]{8}$/);
  const policy = await fns['p2.checkPolicy']({ payload: { from: 'H4', to: 'H2' }, context: {} });
  assert.ok(JSON.stringify(policy).includes('PG-CC §3.2'));
});
