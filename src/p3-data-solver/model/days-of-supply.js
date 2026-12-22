// Area: data and solver
// Pure days-of-supply model: no I/O, no Forge APIs, trivially testable.
//
// Status thresholds (agreed Dec 18 with Rovo + records, replaces earlier data draft):
//   red    days < safetyStockDays            (below the safety floor: already at risk)
//   amber  safetyStockDays ≤ days < 2× it    (within one safety-stock window of failing)
//   green  days ≥ 2× safetyStockDays         (comfortable)
//
// The agent (Rovo), the JSM incident (records) and the map (map) all use this rule, so Riverside at
// 1.5 days with a safety floor of 3 days is red everywhere, not amber on one surface and red
// on another.

export function daysOfSupply(stockUnits, dailyUseUnits) {
  if (dailyUseUnits <= 0) throw new Error('dailyUseUnits must be > 0');
  if (stockUnits < 0) throw new Error('stockUnits must be ≥ 0');
  return stockUnits / dailyUseUnits;
}

export function statusFor(days, safetyStockDays) {
  if (days < safetyStockDays) return 'red';
  if (days < 2 * safetyStockDays) return 'amber';
  return 'green';
}

export function round1(n) {
  return Math.round(n * 10) / 10;
}

// Read a stock row for (hospitalId, drugId) from either the records module's seed shape
// (`inventory.stock[]` filtered by drugId) or the data module's earlier draft shape
// (`inventory.rows[]`, pre-filtered). Returns null when not found.
function stockRow(inventory, hospitalId) {
  if (Array.isArray(inventory?.stock)) {
    const drugId = inventory.drugId;
    return inventory.stock.find((s) => s.hospitalId === hospitalId && (!drugId || s.drugId === drugId)) ?? null;
  }
  if (Array.isArray(inventory?.rows)) {
    return inventory.rows.find((r) => r.hospitalId === hospitalId) ?? null;
  }
  return null;
}

// Hospital id/name accessor: the records module's seed uses `id`/`name`; our earlier draft used `hospitalId`/`hospitalName`.
const hospId   = (h) => h?.id ?? h?.hospitalId;
const hospName = (h, fallback) => h?.name ?? h?.hospitalName ?? fallback;

// Produce the per-hospital rows that match days-of-supply.schema.json.
// Accepts both shapes:
//   Records seed:   { safetyStockDays, hospitals: [{ id, name, ...}] } + { drugId, stock: [{ hospitalId, drugId, stockUnits, dailyUseUnits }] }
//   Data draft:  { safetyStockDays, hospitals: [{ hospitalId, hospitalName }] } + { drugId, rows: [{ hospitalId, stockUnits, dailyUseUnits }] }
// drugId can also be passed explicitly; takes precedence over inventory.drugId when both are present.
export function perHospital({ network, inventory, drugId, asOf = new Date().toISOString() }) {
  const safetyStockDays = network.safetyStockDays;
  const resolvedDrugId = drugId ?? inventory?.drugId;
  const inv = resolvedDrugId ? { ...inventory, drugId: resolvedDrugId } : inventory;

  const rows = network.hospitals.map((h) => {
    const id = hospId(h);
    const srow = stockRow(inv, id);
    if (!srow) return null;
    const days = round1(daysOfSupply(srow.stockUnits, srow.dailyUseUnits));
    return {
      hospitalId: id,
      hospitalName: hospName(h, srow.hospitalName),
      stockUnits: srow.stockUnits,
      dailyUseUnits: srow.dailyUseUnits,
      days,
      status: statusFor(days, safetyStockDays),
      source: {
        kind: 'solver-input',
        id: `dos:${id}:${resolvedDrugId}`,
        formula: 'stockUnits / dailyUseUnits',
      },
    };
  }).filter(Boolean);

  return { drugId: resolvedDrugId, safetyStockDays, asOf, rows };
}
