// Owner: P2 · Rovo agents
// Rovo action `days-of-supply`: days of supply for one hospital, or the whole network when no hospital is given.
// Read-only (actionVerb GET). Also exposed as an MCP tool through rovo:mcp.
import { daysOfSupplyFor, findHospital, networkSupply } from '../spike/supply-view.js';
import { loadNetwork } from '../network/network-source.js';
import { SYNTHETIC_NOTICE } from '../safety.js';

export async function daysOfSupply(payload = {}, context, { loadNet = loadNetwork } = {}) {
  const net = await loadNet();
  const networkSource = net.summary;
  const query = payload.hospital;
  if (!query) {
    return { hospitals: networkSupply(net), networkSource, notice: SYNTHETIC_NOTICE };
  }
  const hospital = findHospital(query, net);
  if (!hospital) {
    return { error: `No hospital matches "${query}".`, hospitals: networkSupply(net).map((h) => h.hospitalName), networkSource };
  }
  return { ...daysOfSupplyFor(hospital, net), networkSource, notice: SYNTHETIC_NOTICE };
}
