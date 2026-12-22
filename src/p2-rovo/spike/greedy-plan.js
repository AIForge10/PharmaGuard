// Area: Rovo agents
// SPIKE-ONLY transfer planner so `find-transfer` works end to end before the data module's LP solver exists.
// Replace with the data module's solver (src/p3-data-solver/solver/transfer-solver.js) once it lands: it takes the same Verifier
// output (blockedMoves, donorLimits, parameters) and returns the same plan shape.
//
// Method, deterministic and policy-bound:
//   recipients: every hospital below safety stock, fewest days of supply first, ties to higher daily use (PG-TR §2.3)
//   each recipient is topped up to safety stock, rounded up to whole cases (PG-TR §2.4)
//   donors: only routes the Verifier did not block, never more than the donor's limit (PG-TR §2.2),
//           the donor with the most to spare first, then the shortest transit
import { expandRoutes, routeKey } from '../verifier/policy-verifier.js';

const round1 = (n) => Math.round(n * 10) / 10;
export const SPIKE_PLANNER = 'spike greedy planner (src/p2-rovo/spike/greedy-plan.js); data LP solver replaces it';

export function proposeTransfers({ hospitals, routes, verification }) {
  const safetyStockDays = verification.parameters.safetyStockDays?.value;
  const caseSize = verification.parameters.caseSize?.value ?? 1;
  if (safetyStockDays === undefined) {
    return { legs: [], shortfalls: [], error: 'The policy pages give no safety stock (PG-TR §2.1), so no plan can be made.' };
  }

  const byId = new Map(hospitals.map((h) => [h.hospitalId, h]));
  const blocked = new Set(verification.blockedMoves.map((m) => routeKey(m.from, m.to)));
  const spare = new Map(verification.donorLimits.map((d) => [d.hospitalId, d.maxDonateUnits]));
  const received = new Map();
  const given = new Map();
  const directed = expandRoutes(routes);
  const days = (h) => h.stockUnits / h.dailyUseUnits;

  const recipients = hospitals
    .filter((h) => h.stockUnits < safetyStockDays * h.dailyUseUnits)
    .sort((a, b) => days(a) - days(b) || b.dailyUseUnits - a.dailyUseUnits);

  const legs = [];
  const shortfalls = [];
  for (const r of recipients) {
    const gap = safetyStockDays * r.dailyUseUnits - r.stockUnits;
    let need = Math.ceil(gap / caseSize) * caseSize;
    const options = directed
      .filter((x) => x.to === r.hospitalId && !blocked.has(routeKey(x.from, x.to)))
      .sort((a, b) => (spare.get(b.from) ?? 0) - (spare.get(a.from) ?? 0) || a.transitHours - b.transitHours);
    for (const o of options) {
      const units = Math.min(need, spare.get(o.from) ?? 0);
      if (units <= 0) continue;
      const donor = byId.get(o.from);
      legs.push({
        from: o.from,
        fromName: donor.hospitalName,
        to: r.hospitalId,
        toName: r.hospitalName,
        units,
        cases: units / caseSize,
        transitHours: o.transitHours,
        vehicle: o.vehicle,
      });
      spare.set(o.from, spare.get(o.from) - units);
      given.set(o.from, (given.get(o.from) ?? 0) + units);
      received.set(r.hospitalId, (received.get(r.hospitalId) ?? 0) + units);
      need -= units;
      if (need <= 0) break;
    }
    if (need > 0) shortfalls.push({ hospitalId: r.hospitalId, hospitalName: r.hospitalName, unitsShort: need });
  }

  const outcome = hospitals
    .filter((h) => received.has(h.hospitalId) || given.has(h.hospitalId) || recipients.includes(h))
    .map((h) => {
      const after = h.stockUnits + (received.get(h.hospitalId) ?? 0) - (given.get(h.hospitalId) ?? 0);
      return {
        hospitalId: h.hospitalId,
        hospitalName: h.hospitalName,
        daysOfSupplyDoNothing: round1(days(h)),
        daysOfSupplyWithPlan: round1(after / h.dailyUseUnits),
      };
    });

  return { legs, shortfalls, outcome, caseSize, safetyStockDays, planner: SPIKE_PLANNER };
}
