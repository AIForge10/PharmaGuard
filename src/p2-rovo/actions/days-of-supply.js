// Owner: P2 · Rovo agents
// Rovo action `days-of-supply`: days of supply for one hospital, or the whole network when no hospital is given.
// Read-only (actionVerb GET). Also exposed as an MCP tool through rovo:mcp.
import { daysOfSupplyFor, findHospital, networkSupply } from '../spike/supply-view.js';
import { loadNetwork } from '../network/network-source.js';
import { isUnsupportedState, resolveRegion, unknownRegion } from '../network/regions.js';
import { SYNTHETIC_NOTICE } from '../safety.js';

export async function daysOfSupply(payload = {}, context, { loadNet = loadNetwork } = {}) {
  const query = payload.hospital;
  // A hospital name, ID or city also picks its region, so "Trinity General" or "Dallas" works without saying Texas.
  const region = resolveRegion(payload.region || (query ? resolveRegion(query) : null));
  if (!region) return unknownRegion(payload.region);
  const net = await loadNet({ region });
  const networkSource = net.summary;
  if (!query) {
    return { region, hospitals: networkSupply(net), networkSource, notice: SYNTHETIC_NOTICE };
  }
  const hospital = findHospital(query, net);
  if (!hospital) {
    if (isUnsupportedState(query)) return unknownRegion(query);
    return { error: `No hospital matches "${query}".`, hospitals: networkSupply(net).map((h) => h.hospitalName), networkSource };
  }
  return { region, ...daysOfSupplyFor(hospital, net), networkSource, notice: SYNTHETIC_NOTICE };
}
