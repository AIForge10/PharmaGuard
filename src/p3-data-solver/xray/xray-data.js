// Owner: P3 · data and solver
// X-ray trace: given any number the user clicks on the map, return the inputs and sources that produced it.
// Keeps the lookup cheap and purely in-memory on the plan/DoS objects P3 already computes.
//
// Context can be either live objects (`plan`, `dos`, `verification`) or a frozen solver-inputs
// snapshot (`solverInputs`, built by src/p3-data-solver/xray/solver-inputs.js). The panel will
// typically fetch the snapshot from `p3:solver-inputs:<planId>` and pass it as `solverInputs`.

function unpack(ctx) {
  if (!ctx?.solverInputs) return ctx;
  const si = ctx.solverInputs;
  return {
    ...ctx,
    plan: ctx.plan ?? {
      planner: si.planner,
      caseSize: si.caseSize,
      safetyStockDays: si.safetyStockDays,
      legs: si.plan?.legs,
      objective: si.plan?.objective,
    },
    verification: ctx.verification ?? {
      parameters: si.parameters,
      donorLimits: si.donorLimits,
      blockedMoves: si.blockedMoves,
    },
    dos: ctx.dos ?? (si.hospitals ? {
      drugId: si.drugId,
      rows: si.hospitals.map((h) => ({
        hospitalId: h.hospitalId,
        days: h.daysOfSupply,
        stockUnits: h.stockUnits,
        dailyUseUnits: h.dailyUseUnits,
        source: { kind: 'solver-input', id: `dos:${h.hospitalId}:${si.drugId}`, formula: 'stockUnits / dailyUseUnits' },
      })),
    } : undefined),
  };
}

/**
 * @param {{
 *   kind: 'days-of-supply' | 'transfer-leg' | 'blocked-move' | 'objective',
 *   hospitalId?: string,
 *   drugId?: string,
 *   from?: string, to?: string,
 * }} ref
 * @param {{
 *   plan?: any,          // transfer-plan.schema.json
 *   dos?:  any,          // days-of-supply.schema.json
 *   verification?: any,  // blocked-move.schema.json
 *   shortage?: any,      // shortage.schema.json
 *   solverInputs?: any,  // solver-inputs.schema.json (preferred when the plan is from storage)
 * }} rawCtx
 */
export function traceNumber(ref, rawCtx) {
  const ctx = unpack(rawCtx);
  switch (ref.kind) {
    case 'days-of-supply': {
      const row = ctx.dos?.rows?.find((r) => r.hospitalId === ref.hospitalId);
      if (!row) return { found: false, ref };
      return {
        found: true,
        value: row.days,
        formula: row.source.formula,
        inputs: { stockUnits: row.stockUnits, dailyUseUnits: row.dailyUseUnits },
        source: row.source,
        drugId: ctx.dos.drugId,
      };
    }
    case 'transfer-leg': {
      const leg = ctx.plan?.legs?.find((l) => l.from === ref.from && l.to === ref.to);
      if (!leg) return { found: false, ref };
      return {
        found: true,
        value: leg.units,
        inputs: {
          caseSize: ctx.plan.caseSize,
          safetyStockDays: ctx.plan.safetyStockDays,
          transitHours: leg.transitHours,
          vehicle: leg.vehicle,
        },
        policyRules: ctx.verification
          ? {
              caseSize:        ctx.verification.parameters?.caseSize?.citation,
              safetyStockDays: ctx.verification.parameters?.safetyStockDays?.citation,
              donorFloor:      ctx.verification.donorLimits?.find((d) => d.hospitalId === leg.from)?.citation,
            }
          : null,
        source: { kind: 'solver-output', id: `leg:${leg.from}->${leg.to}` },
        planner: ctx.plan.planner,
      };
    }
    case 'blocked-move': {
      const move = ctx.verification?.blockedMoves?.find((m) => m.from === ref.from && m.to === ref.to);
      if (!move) return { found: false, ref };
      return {
        found: true,
        value: 0,
        reason: move.reason,
        citation: move.citation,
        quote: move.quote,
        source: { kind: 'policy', page: move.policyId, section: move.section, url: move.source },
      };
    }
    case 'objective': {
      if (!ctx.plan?.objective) return { found: false, ref };
      return {
        found: true,
        value: ctx.plan.objective.total,
        inputs: { ...ctx.plan.objective },
        source: { kind: 'solver-output', id: 'objective' },
        planner: ctx.plan.planner,
      };
    }
    default:
      return { found: false, ref };
  }
}
