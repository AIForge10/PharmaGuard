// Owner: P4 · Records and launch
// "Trigger shortage" (map button and P3's Scout). Opens the shortage incident as the app, so it first checks that the
// person who clicked may browse and create issues in the shortage project (Marketplace security Q3). Fails closed.
import { ensureShortageIncident } from './shortage-incident.js';
import { requireTriggerAccess } from '../permissions.js';
import { getSeedState } from '../seed/seed-network.js';
import { SEED_INVENTORY } from '../seed/seed-data.generated.js';

const FDA_SOURCES = ['live', 'cached', 'archive'];
export const demoDrugId = () => SEED_INVENTORY.drugs.find((d) => d.demoShortage)?.id ?? SEED_INVENTORY.drugs[0].id;

/**
 * P3's Scout passes the matched FDA record with source 'live' | 'cached' | 'archive'.
 * Anything else becomes a "Demo trigger" with no FDA status.
 */
export function shortageFromPayload(payload) {
  return FDA_SOURCES.includes(payload?.source)
    ? { ...payload, drugId: payload.drugId ?? demoDrugId() }
    : { drugId: payload?.drugId ?? demoDrugId(), source: 'demo' };
}

export async function triggerShortage({ client, kv, accountId, payload }) {
  const seed = await getSeedState(kv);
  if (!seed.project) throw new Error('Seed the demo hospital network first: there is no shortage project on this site yet.');
  await requireTriggerAccess({ client, accountId, project: seed.project });
  return ensureShortageIncident({ client, kv, shortage: shortageFromPayload(payload) });
}
