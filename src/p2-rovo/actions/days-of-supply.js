// Owner: P2 · Rovo agents
// Rovo action `days-of-supply`: days of supply for one hospital, or the whole network when no hospital is given.
// Read-only (actionVerb GET). Planned to be exposed as an MCP tool through rovo:mcp after the Dec 16 gate.
import { daysOfSupplyFor, findHospital, networkSupply } from '../spike/supply-view.js';
import { SYNTHETIC_NOTICE } from '../safety.js';

export async function daysOfSupply(payload = {}) {
  const query = payload.hospital;
  if (!query) {
    return { hospitals: networkSupply(), notice: SYNTHETIC_NOTICE };
  }
  const hospital = findHospital(query);
  if (!hospital) {
    return { error: `No hospital matches "${query}".`, hospitals: networkSupply().map((h) => h.hospitalName) };
  }
  return { ...daysOfSupplyFor(hospital), notice: SYNTHETIC_NOTICE };
}
