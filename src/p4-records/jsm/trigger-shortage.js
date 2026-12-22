// Area: Records and launch
// "Trigger shortage" (map button and the data module's Scout). Opens the shortage incident as the app, so it first checks that the
// person who clicked may browse and create issues in the shortage project (Marketplace security Q3). Fails closed.
import { ensureShortageIncident } from './shortage-incident.js';
import { requireTriggerAccess } from '../permissions.js';
import { resolveSite } from '../seed/seed-network.js';
import { SEED_INVENTORY } from '../seed/seed-data.generated.js';

const FDA_SOURCES = ['live', 'cached', 'archive'];
export const demoDrugId = () => SEED_INVENTORY.drugs.find((d) => d.demoShortage)?.id ?? SEED_INVENTORY.drugs[0].id;

/**
 * The data module's Scout passes the matched FDA record with source 'live' | 'cached' | 'archive'.
 * Anything else becomes a "Demo trigger" with no FDA status.
 */
export function shortageFromPayload(payload) {
  return FDA_SOURCES.includes(payload?.source)
    ? { ...payload, drugId: payload.drugId ?? demoDrugId() }
    : { drugId: payload?.drugId ?? demoDrugId(), source: 'demo' };
}

export async function triggerShortage({ client, kv, accountId, payload }) {
  const site = await resolveSite({ client, kv, includeSpace: false });
  await requireTriggerAccess({ client, accountId, project: site.project });
  return ensureShortageIncident({ client, kv, shortage: shortageFromPayload(payload), site });
}
