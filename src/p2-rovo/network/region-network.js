// Area: Rovo agents
// The map's network for a sample region (resolver key p2.regionNetwork), in the shape the records module's p4.network returns:
// { ok, region, network, inventory }. Arizona stays on p4.network: it is the network this site's seed stored.
import { regionInfo, regionSeed, resolveRegion } from './regions.js';

export function regionNetworkForMap(payload = {}) {
  const region = resolveRegion(payload.region);
  const seed = region && regionSeed(region);
  if (!seed) return { ok: false, error: `No transfer region matches "${payload.region}".` };
  return { ok: true, region, state: regionInfo(region).state, network: seed.network, inventory: seed.inventory };
}
