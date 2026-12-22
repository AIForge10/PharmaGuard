// Area: Records and launch
// Forge-facing records entry points, re-exported from src/index.js.
//   recordApprovedPlan        the Rovo agent's approve-plan writers (swap PENDING_WRITERS for P4_WRITERS)
//   P4_RESOLVER_FUNCTIONS     resolver functions for the map (map registers them on the global page's resolver)
//   p4.agentEvents            recent live-feed events for the map (src/p4-records/realtime/)
//   p4DevWebtrigger           DEV ONLY: run the seed / open an incident without the map. Never in the merged manifest.
import { P4_KEYS } from '../shared/storage-keys.js';
import { forgeClient, kvStore } from './forge-client.js';
import { runSeed, getSeedState, resetSeedState } from './seed/seed-network.js';
import { makeRecordApprovedPlan } from './record-approved-plan.js';
import { findEarlierPlans } from './jira/earlier-plans.js';
import { triggerShortage as runTrigger } from './jsm/trigger-shortage.js';
import { AGENT_EVENTS, withAgentEvent } from './realtime/agent-events.js';
import { AGENT_EVENTS_CHANNEL, makeRecentEvents } from './realtime/publish-event.js';

const accountIdOf = (context) => context?.accountId ?? context?.principal?.accountId;
const fail = (err) => ({ ok: false, error: err?.message ?? String(err) });

export const recordApprovedPlan = (approval) => makeRecordApprovedPlan({ client: forgeClient({ allowUser: true }), kv: kvStore })(approval);

/** Before a new approval is saved: is an earlier plan still live on the drug's incident? (jira/earlier-plans.js) */
export const checkEarlierPlans = ({ drugId, planId, hospitalIds }) =>
  findEarlierPlans({ client: forgeClient({ allowUser: true }), kv: kvStore, drugId, planId, hospitalIds });

/** For src/p2-rovo/approval/record-writers.js: `export { P4_WRITERS as PENDING_WRITERS }` or pass as `writers`. */
export const P4_WRITERS = { recordApprovedPlan, checkEarlierPlans };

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
 * "Trigger shortage" button. The data module's Scout passes the matched FDA record with source 'live' | 'cached' | 'archive'.
 * Without one, it opens the demo drug's incident labelled "Demo trigger". The clicker needs BROWSE_PROJECTS and
 * CREATE_ISSUES in the shortage project (checked in jsm/trigger-shortage.js).
 */
export async function triggerShortage({ payload, context }) {
  try {
    const incident = await runTrigger({ client: forgeClient({ allowUser: true }), kv: kvStore, accountId: accountIdOf(context), payload });
    return { ok: true, incident };
  } catch (err) {
    return fail(err);
  }
}

const recentEvents = makeRecentEvents();

/** Live feed: the last events (newest first) and the Realtime channel to subscribe to for new ones. */
export async function agentEvents({ payload }) {
  try {
    return { ok: true, channel: AGENT_EVENTS_CHANNEL, events: await recentEvents(payload?.limit ?? 20) };
  } catch (err) {
    return { ...fail(err), channel: AGENT_EVENTS_CHANNEL, events: [] };
  }
}

export const P4_RESOLVER_FUNCTIONS = {
  'p4.seedDemo': withAgentEvent(seedDemo, AGENT_EVENTS.seedDemo),
  'p4.seedStatus': seedStatus,
  'p4.network': seededNetwork,
  'p4.triggerShortage': withAgentEvent(triggerShortage, AGENT_EVENTS.triggerShortage),
  'p4.agentEvents': agentEvents, // live feed: recent events + the Realtime channel name
};

// ---- DEV ONLY ----------------------------------------------------------------
// GET <webtrigger url>?action=seed&lead=<your accountId>   run the seed (call again until done=true)
// GET <webtrigger url>?action=status                       seed progress and ids
// GET <webtrigger url>?action=incident&lead=<accountId>   open (or return) the demo shortage incident as that user
// GET <webtrigger url>?action=reset                        forget seed pointers (deletes nothing on the site)
// GET <webtrigger url>?action=events&limit=5               the live feed's recent events, newest first (#39 check)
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
        result = await runTrigger({ client, kv: kvStore, accountId: q('lead'), payload: { drugId: q('drug') } });
        break;
      case 'reset':
        result = await resetSeedState(kvStore);
        break;
      case 'events':
        result = await agentEvents({ payload: { limit: Number(q('limit')) || 20 } });
        break;
      default:
        result = await getSeedState(kvStore);
    }
  } catch (err) {
    result = fail(err);
  }
  return { statusCode: 200, headers: { 'Content-Type': ['application/json'] }, body: JSON.stringify(result, null, 2) };
}
