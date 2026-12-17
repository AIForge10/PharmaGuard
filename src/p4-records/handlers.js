// Owner: P4 · Records and launch
// Forge-facing P4 entry points, re-exported from src/index.js.
//   recordApprovedPlan        P2's approve-plan writers (swap PENDING_WRITERS for P4_WRITERS)
//   P4_RESOLVER_FUNCTIONS     resolver functions for the map (P1 registers them on the global page's resolver)
//   p4DevWebtrigger           DEV ONLY: run the seed / open an incident without the map. Never in the merged manifest.
import { P4_KEYS } from '../shared/storage-keys.js';
import { forgeClient, kvStore } from './forge-client.js';
import { runSeed, getSeedState, resetSeedState } from './seed/seed-network.js';
import { ensureShortageIncident } from './jsm/shortage-incident.js';
import { makeRecordApprovedPlan } from './record-approved-plan.js';
import { SEED_INVENTORY } from './seed/seed-data.generated.js';

const accountIdOf = (context) => context?.accountId ?? context?.principal?.accountId;
const demoDrugId = () => SEED_INVENTORY.drugs.find((d) => d.demoShortage)?.id ?? SEED_INVENTORY.drugs[0].id;
const fail = (err) => ({ ok: false, error: err?.message ?? String(err) });

export const recordApprovedPlan = (approval) => makeRecordApprovedPlan({ client: forgeClient({ allowUser: true }), kv: kvStore })(approval);

/** For src/p2-rovo/approval/record-writers.js: `export { P4_WRITERS as PENDING_WRITERS }` or pass as `writers`. */
export const P4_WRITERS = { recordApprovedPlan };

export async function seedDemo({ context }) {
  try {
    return { ok: true, ...(await runSeed({ client: forgeClient({ allowUser: true }), kv: kvStore, accountId: accountIdOf(context) })) };
  } catch (err) {
    return fail(err);
  }
}

export async function seedStatus() {
  try {
    return { ok: true, state: await getSeedState(kvStore) };
  } catch (err) {
    return fail(err);
  }
}

export async function seededNetwork() {
  try {
    return { ok: true, ...((await kvStore.get(P4_KEYS.network)) ?? {}) };
  } catch (err) {
    return fail(err);
  }
}

/**
 * "Trigger shortage" button. P3's Scout passes the matched FDA record with source 'live' | 'cached' | 'archive'.
 * Without one, it opens the demo drug's incident labelled "Demo trigger" and shows no FDA status.
 */
export async function triggerShortage({ payload }) {
  try {
    const fromFda = ['live', 'cached', 'archive'].includes(payload?.source);
    const shortage = fromFda
      ? { ...payload, drugId: payload.drugId ?? demoDrugId() }
      : { drugId: payload?.drugId ?? demoDrugId(), source: 'demo' };
    return { ok: true, incident: await ensureShortageIncident({ client: forgeClient({ allowUser: true }), kv: kvStore, shortage }) };
  } catch (err) {
    return fail(err);
  }
}

export const P4_RESOLVER_FUNCTIONS = {
  'p4.seedDemo': seedDemo,
  'p4.seedStatus': seedStatus,
  'p4.network': seededNetwork,
  'p4.triggerShortage': triggerShortage,
};

// ---- DEV ONLY ----------------------------------------------------------------
// GET <webtrigger url>?action=seed&lead=<your accountId>   run the seed (call again until done=true)
// GET <webtrigger url>?action=status                       seed progress and ids
// GET <webtrigger url>?action=incident                     open (or return) the demo shortage incident
// GET <webtrigger url>?action=reset                        forget seed pointers (deletes nothing on the site)
export async function p4DevWebtrigger(request) {
  const q = (name) => request?.queryParameters?.[name]?.[0];
  const client = forgeClient({ allowUser: false });
  let result;
  try {
    switch (q('action') ?? 'status') {
      case 'seed':
        result = await runSeed({ client, kv: kvStore, accountId: q('lead') });
        break;
      case 'incident':
        result = await ensureShortageIncident({ client, kv: kvStore, shortage: { drugId: q('drug') ?? demoDrugId(), source: 'demo' } });
        break;
      case 'reset':
        result = await resetSeedState(kvStore);
        break;
      default:
        result = await getSeedState(kvStore);
    }
  } catch (err) {
    result = fail(err);
  }
  return { statusCode: 200, headers: { 'Content-Type': ['application/json'] }, body: JSON.stringify(result, null, 2) };
}
