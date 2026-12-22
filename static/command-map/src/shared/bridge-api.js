// Area: 3D map
// Every resolver call the map makes, in one place. Inside Jira (live) it calls invoke(); in the browser (mock) it
// serves the committed backend snapshot (src/fixtures/demo-snapshot.json). Every method resolves and never throws:
// a failed call comes back as { ok: false, error }, which the store shows in its error state.
import demoSnapshot from '../fixtures/demo-snapshot.json';
import { DEFAULT_REGION } from './regions.js';

// Resolver function keys. approvePlan and p4.* are the names Rovo/records documented; the p2.* read keys are the map's proposal.
export const RESOLVER_KEYS = Object.freeze({
  network: 'p4.network',
  seedStatus: 'p4.seedStatus',
  seedDemo: 'p4.seedDemo',
  triggerShortage: 'p4.triggerShortage',
  supply: 'p2.daysOfSupply',
  plan: 'p2.findTransfer',
  policy: 'p2.checkPolicy',
  regionNetwork: 'p2.regionNetwork',
  approvePlan: 'approvePlan',
});

// Arizona is the site's seeded network (p4.network); the other regions are bundled samples (p2.regionNetwork).
const isDefaultRegion = (region) => !region || region === DEFAULT_REGION;

// Mirrors SEED_STEPS in src/p4-records/seed/seed-network.js.
export const SEED_STEPS = Object.freeze(['network', 'space', 'policyPages', 'project', 'issueTypes']);

const MOCK_RECORDS_MESSAGE = 'Mock mode: no Jira, JSM or Confluence records were written.';

const clone = (value) => (value === undefined ? undefined : structuredClone(value));
const errorMessage = (err) => err?.message ?? (typeof err === 'string' ? err : 'The resolver call failed.');

// 'mock' outside Jira (no iframe), when VITE_PG_MOCK=1, or without a window (tests, SSR); 'live' otherwise.
export function detectMode({ env = import.meta.env, win = globalThis.window } = {}) {
  if (env?.VITE_PG_MOCK === '1') return 'mock';
  if (typeof win === 'undefined' || win === null) return 'mock';
  try {
    if (win.top === win.self) return 'mock';
  } catch {
    return 'live'; // a cross-origin parent throws on access: we are framed
  }
  return 'live';
}

// Loads @forge/bridge only when a live call is made, so mock mode never touches it.
export async function forgeInvoke(key, payload) {
  const { invoke } = await import('@forge/bridge');
  return invoke(key, payload);
}

function mockSeedState() {
  return { completed: [...SEED_STEPS], errors: [] };
}

function createMockApi(fixtures) {
  const snapshot = fixtures ?? {};
  // Arizona is the snapshot itself; the other regions sit under snapshot.regions[id].
  const of = (opts) => (isDefaultRegion(opts?.region) ? snapshot : snapshot.regions?.[opts.region] ?? {});
  const plans = [snapshot.plan, ...Object.values(snapshot.regions ?? {}).map((r) => r.plan)].filter((p) => p?.planId);
  return {
    getNetwork: async (opts) => clone(of(opts).network),
    getSupply: async (opts) => clone(of(opts).supply),
    getPlan: async (opts) => clone(of(opts).plan),
    getPolicy: async (opts) => clone(of(opts).policy),
    async approvePlan(id) {
      const plan = plans.find((p) => p.planId === id);
      if (!plan) {
        const known = plans.map((p) => p.planId).join(', ') || 'no plan';
        return { approved: false, error: `${id ?? 'That plan'} is not the current plan (mock mode knows only ${known}).` };
      }
      return {
        approved: true,
        planId: id,
        answer: `Approved ${id} (mock mode).`,
        legs: clone(plan.legs ?? []),
        records: { status: 'mock', message: MOCK_RECORDS_MESSAGE },
      };
    },
    seedStatus: async () => ({ ok: true, state: mockSeedState() }),
    seedDemo: async () => ({
      ok: true,
      done: true,
      failed: false,
      progress: { completed: SEED_STEPS.length, total: SEED_STEPS.length },
      next: null,
      log: [],
      state: mockSeedState(),
    }),
    async triggerShortage(payload) {
      const drug = snapshot.network?.inventory?.drugs?.find((d) => d.id === payload?.drugId) ?? snapshot.network?.inventory?.drugs?.[0];
      const name = drug?.shortName ?? drug?.name ?? payload?.drugId ?? 'the shortage drug';
      return { ok: true, incident: { key: 'PGS-1', url: '#', created: true, summary: `Shortage: ${name} (mock mode)` } };
    },
  };
}

const regionPayload = (opts) => (isDefaultRegion(opts?.region) ? {} : { region: opts.region });

function createLiveApi(invoke) {
  const call = async (key, payload) => {
    try {
      if (typeof invoke !== 'function') throw new Error('No invoke() available for live mode.');
      return await invoke(key, payload);
    } catch (err) {
      return { ok: false, error: errorMessage(err) };
    }
  };
  return {
    getNetwork: (opts) =>
      isDefaultRegion(opts?.region) ? call(RESOLVER_KEYS.network, {}) : call(RESOLVER_KEYS.regionNetwork, { region: opts.region }),
    getSupply: (opts) => call(RESOLVER_KEYS.supply, regionPayload(opts)),
    getPlan: (opts) => call(RESOLVER_KEYS.plan, regionPayload(opts)),
    getPolicy: (opts) => call(RESOLVER_KEYS.policy, regionPayload(opts)),
    approvePlan: (planId) => call(RESOLVER_KEYS.approvePlan, { planId }),
    seedStatus: () => call(RESOLVER_KEYS.seedStatus, {}),
    seedDemo: () => call(RESOLVER_KEYS.seedDemo, {}),
    triggerShortage: (payload) => call(RESOLVER_KEYS.triggerShortage, payload ?? {}),
  };
}

export function createBridgeApi({ mode = 'mock', invoke = forgeInvoke, fixtures = demoSnapshot } = {}) {
  const resolved = mode === 'live' ? 'live' : 'mock';
  const api = resolved === 'live' ? createLiveApi(invoke) : createMockApi(fixtures);
  return { mode: resolved, ...api };
}

export const bridgeApi = createBridgeApi({ mode: detectMode(), invoke: forgeInvoke, fixtures: demoSnapshot });
export default bridgeApi;
