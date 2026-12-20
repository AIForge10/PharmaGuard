// Owner: P1 · 3D map
// Every resolver call the map makes, in one place. Inside Jira (live) it calls invoke(); in the browser (mock) it
// serves the committed backend snapshot (src/fixtures/demo-snapshot.json). Every method resolves and never throws:
// a failed call comes back as { ok: false, error }, which the store shows in its error state.
import demoSnapshot from '../fixtures/demo-snapshot.json';

// Resolver function keys. approvePlan and p4.* are the names P2/P4 documented; the p2.* read keys are P1's proposal.
export const RESOLVER_KEYS = Object.freeze({
  network: 'p4.network',
  seedStatus: 'p4.seedStatus',
  seedDemo: 'p4.seedDemo',
  triggerShortage: 'p4.triggerShortage',
  supply: 'p2.daysOfSupply',
  plan: 'p2.findTransfer',
  policy: 'p2.checkPolicy',
  approvePlan: 'approvePlan',
});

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
  const planId = snapshot.plan?.planId;
  return {
    getNetwork: async () => clone(snapshot.network),
    getSupply: async () => clone(snapshot.supply),
    getPlan: async () => clone(snapshot.plan),
    getPolicy: async () => clone(snapshot.policy),
    async approvePlan(id) {
      if (!planId || id !== planId) {
        return { approved: false, error: `${id ?? 'That plan'} is not the current plan (mock mode knows only ${planId ?? 'no plan'}).` };
      }
      return {
        approved: true,
        planId,
        answer: `Approved ${planId} (mock mode).`,
        legs: clone(snapshot.plan.legs ?? []),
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
    getNetwork: () => call(RESOLVER_KEYS.network, {}),
    getSupply: () => call(RESOLVER_KEYS.supply, {}),
    getPlan: () => call(RESOLVER_KEYS.plan, {}),
    getPolicy: () => call(RESOLVER_KEYS.policy, {}),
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
