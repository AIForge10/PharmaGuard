// Owner: P2 · Rovo agents
// Rovo action `who-runs-out-next`: ranks hospitals by days of supply, lowest first, with evidence.
// Read-only (actionVerb GET). Must stay well under ~10 s, so it never calls outside services.
import { networkSupply } from '../spike/supply-view.js';
import { loadNetwork } from '../network/network-source.js';
import { resolveRegion, unknownRegion } from '../network/regions.js';
import { SYNTHETIC_NOTICE } from '../safety.js';

export async function whoRunsOutNext(payload = {}, context, { loadNet = loadNetwork } = {}) {
  const region = resolveRegion(payload.region);
  if (!region) return unknownRegion(payload.region);
  const net = await loadNet({ region });
  const ranked = networkSupply(net);
  const belowSafety = ranked.filter((h) => h.status === 'red');
  return {
    region,
    answer: belowSafety.length
      ? `${belowSafety[0].hospitalName} runs out first: ${belowSafety[0].daysOfSupply} days of supply, below the ${belowSafety[0].safetyStockDays}-day safety stock.`
      : 'No hospital is below safety stock.',
    hospitalsBelowSafetyStock: belowSafety.length,
    ranking: ranked,
    networkSource: net.summary,
    notice: SYNTHETIC_NOTICE,
  };
}
