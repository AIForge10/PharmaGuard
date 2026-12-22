// Area: data and solver · X-ray
// Build the "solver inputs" snapshot that the Rovo agent's find-transfer stores under `p3:solver-inputs:<planId>`.
// The X-ray panel reads this later to show, for any number in the plan, exactly which inputs the solver
// used and which policy section drove them. Pure, deterministic, no I/O.
//
// Suggested call site (in src/p2-rovo/actions/find-transfer.js, right after the plan is produced):
//
//   import { kvs } from '@forge/kvs';
//   import { buildSolverInputs } from '../../p3-data-solver/xray/solver-inputs.js';
//   import { P3_KEYS } from '../../shared/storage-keys.js';
//   ...
//   if (planId) {
//     const inputs = buildSolverInputs({ planId, plan, verification, input, net });
//     await kvs.set(P3_KEYS.solverInputs(planId), inputs);
//   }
//
// Shape is validated by src/shared/contracts/solver-inputs.schema.json.

/**
 * @param {{
 *   planId: string,
 *   plan: any,          // transfer-plan.schema.json
 *   verification: any,  // blocked-move.schema.json
 *   input: { drug: any, hospitals: any[], routes: any[] },
 *   net?:  { summary?: string, source?: string },
 *   now?: () => Date,
 * }} args
 */
export function buildSolverInputs({ planId, plan, verification, input, net = {}, now = () => new Date() }) {
  if (!planId) throw new Error('buildSolverInputs: planId is required');
  if (!plan)   throw new Error('buildSolverInputs: plan is required');

  const safetyStockDays = verification?.parameters?.safetyStockDays?.value ?? plan.safetyStockDays;
  const caseSize        = verification?.parameters?.caseSize?.value       ?? plan.caseSize;

  const hospitals = (input?.hospitals ?? []).map((h) => ({
    hospitalId:    h.hospitalId ?? h.id,
    hospitalName:  h.hospitalName ?? h.name,
    stockUnits:    h.stockUnits,
    dailyUseUnits: h.dailyUseUnits,
    daysOfSupply:  h.dailyUseUnits > 0 ? h.stockUnits / h.dailyUseUnits : null,
  }));

  const donorLimits = (verification?.donorLimits ?? []).map((d) => ({
    hospitalId:     d.hospitalId,
    hospitalName:   d.hospitalName,
    stockUnits:     d.stockUnits,
    floorUnits:     d.floorUnits,
    maxDonateUnits: d.maxDonateUnits,
    citation:       d.citation,
    quote:          d.quote,
    source:         d.source,
  }));

  const blockedMoves = (verification?.blockedMoves ?? []).map((m) => ({
    from:        m.from,
    to:          m.to,
    reason:      m.reason,
    ruleId:      m.ruleId,
    citation:    m.citation,
    quote:       m.quote,
    source:      m.source,
    transitHours: m.transitHours,
    vehicle:      m.vehicle,
  }));

  const parameters = Object.fromEntries(
    Object.entries(verification?.parameters ?? {}).map(([name, p]) => [
      name,
      p && typeof p === 'object'
        ? { value: p.value, citation: p.citation, quote: p.quote, source: p.source }
        : { value: p },
    ]),
  );

  return {
    version: 1,
    planId,
    drugId: plan.drugId ?? input?.drug?.id,
    drugName: input?.drug?.name,
    savedAt: now().toISOString(),
    planner: plan.planner,
    parameters,
    safetyStockDays,
    caseSize,
    hospitals,
    routes: (input?.routes ?? []).map((r) => ({
      from:         r.from,
      to:           r.to,
      transitHours: r.transitHours,
      vehicle:      r.vehicle,
      bothWays:     r.bothWays,
    })),
    donorLimits,
    blockedMoves,
    plan: {
      legs:       plan.legs,
      shortfalls: plan.shortfalls,
      outcome:    plan.outcome,
      objective:  plan.objective,
    },
    policySources: {
      // summary string from the Verifier's page loader, if available via input
      summary: input?.policySources?.summary,
    },
    networkSource: net?.summary ?? net?.source,
  };
}
