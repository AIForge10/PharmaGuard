// Owner: P3 · data and solver
// Pure days-of-supply model: no I/O, no Forge APIs, trivially testable.
// Status thresholds (plan §Data, §The command map): green ≥ safetyStockDays, amber between 0 and safety, red = 0 (or stockUnits = 0).

export function daysOfSupply(stockUnits, dailyUseUnits) {
  if (dailyUseUnits <= 0) throw new Error('dailyUseUnits must be > 0');
  if (stockUnits < 0) throw new Error('stockUnits must be ≥ 0');
  return stockUnits / dailyUseUnits;
}

export function statusFor(days, safetyStockDays) {
  if (days <= 0) return 'red';
  if (days < safetyStockDays) return 'amber';
  return 'green';
}

export function round1(n) {
  return Math.round(n * 10) / 10;
}

// Produce the per-hospital rows that match days-of-supply.schema.json.
// Inputs: network ({ safetyStockDays, hospitals }), inventory ({ drugId, rows }).
// Each row carries a `source.id` that the X-ray can trace back.
export function perHospital({ network, inventory, asOf = new Date().toISOString() }) {
  const safetyStockDays = network.safetyStockDays;
  const invByHospital = new Map(inventory.rows.map((r) => [r.hospitalId, r]));

  const rows = network.hospitals.map((h) => {
    const inv = invByHospital.get(h.hospitalId);
    if (!inv) return null;
    const days = round1(daysOfSupply(inv.stockUnits, inv.dailyUseUnits));
    return {
      hospitalId: h.hospitalId,
      hospitalName: h.hospitalName ?? inv.hospitalName,
      stockUnits: inv.stockUnits,
      dailyUseUnits: inv.dailyUseUnits,
      days,
      status: statusFor(days, safetyStockDays),
      source: {
        kind: 'solver-input',
        id: `dos:${h.hospitalId}:${inventory.drugId}`,
        formula: 'stockUnits / dailyUseUnits',
      },
    };
  }).filter(Boolean);

  return { drugId: inventory.drugId, safetyStockDays, asOf, rows };
}
