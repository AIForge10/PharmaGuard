// Owner: P3 · data and solver
// Supplier check, ported from Backfill's winner rule (backfill/events.py line ~115):
// a company is a "winner" for a drug on a date iff EVERY listed presentation for that company
// is available AND not on allocation AND has a nonempty presentation string.
// Pure function, deterministic, no I/O.

/** @typedef {{company: string, presentation: string, availability: string, onAllocation?: boolean}} SupplierRow */

/**
 * @param {{ drugId: string, asOf?: string, suppliers: SupplierRow[] }} input
 * @returns {{
 *   drugId: string,
 *   asOf: string | null,
 *   winners: {company: string, presentations: string[]}[],
 *   losers:  {company: string, reason: string, presentations: string[]}[],
 *   source: string
 * }}
 */
export function supplierCheck({ drugId, asOf = null, suppliers }) {
  const byCompany = new Map();
  for (const row of suppliers) {
    const company = (row.company ?? '').trim();
    if (!company) continue;
    if (!byCompany.has(company)) byCompany.set(company, []);
    byCompany.get(company).push(row);
  }

  const winners = [];
  const losers = [];

  for (const [company, rows] of byCompany) {
    const presentations = rows.map((r) => r.presentation).filter(Boolean);

    if (rows.length === 0) {
      losers.push({ company, reason: 'no_presentations_listed', presentations: [] });
      continue;
    }

    const emptyPresentation = rows.some((r) => !r.presentation || !r.presentation.trim());
    if (emptyPresentation) {
      losers.push({ company, reason: 'empty_presentation_listed', presentations });
      continue;
    }

    const allAvailable = rows.every((r) => r.availability === 'available');
    if (!allAvailable) {
      losers.push({ company, reason: 'not_all_presentations_available', presentations });
      continue;
    }

    const anyAllocation = rows.some((r) => r.onAllocation === true);
    if (anyAllocation) {
      losers.push({ company, reason: 'on_allocation', presentations });
      continue;
    }

    winners.push({ company, presentations });
  }

  return {
    drugId,
    asOf,
    winners,
    losers,
    source: 'supplier rule ported from Backfill (backfill/events.py); see NOTICE (Apache 2.0)',
  };
}
