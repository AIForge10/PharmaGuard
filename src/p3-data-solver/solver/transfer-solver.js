// Owner: P3 · data and solver
// Deterministic LP transfer solver using javascript-lp-solver (pure JS, no deps).
// Drop-in replacement for the P2 spike greedy planner (src/p2-rovo/spike/greedy-plan.js);
// returns the same shape: { legs, shortfalls, outcome, caseSize, safetyStockDays, planner, objective, inputsRef }.
//
// Model (plan §The transfer solver):
//   minimize   λ · Σ u_j   +   Σ c_ij · x_ij
//   s.t.       u_j ≥ S·b_j − (s_j + Σ_i x_ij − Σ_k x_jk)              (shortfall penalty per hospital j)
//              Σ_k x_ik ≤ max(0, s_i − S·b_i)                         (donor floor; never drop a donor below safety)
//              x_ij = 0 if the route is blocked or missing             (Verifier's blockedMoves + route graph)
//              x_ij, u_j ≥ 0
//
// Units are whole units (x_ij integer), rounded to full cases (PG-TR §2.4) by a second LP pass or post-round.
// We keep it continuous here and snap to whole cases at the end; the result is still deterministic.

import solver from 'javascript-lp-solver';
import { expandRoutes, routeKey } from '../../p2-rovo/verifier/policy-verifier.js';

export const PLANNER_LABEL = 'pharmaguard LP solver v1 (src/p3-data-solver/solver/transfer-solver.js)';
const DEFAULT_LAMBDA = 1000; // shortfall penalty ≫ transport cost, so avoiding stock-outs dominates

const round1 = (n) => Math.round(n * 10) / 10;
const varName = (from, to) => `x_${from}__${to}`;
const slack = (h) => `u_${h}`;

/**
 * @param {{
 *   hospitals: Array<{hospitalId: string, hospitalName: string, stockUnits: number, dailyUseUnits: number, source?: string}>,
 *   routes:    Array<{from: string, to: string, transitHours: number, vehicle: string, bothWays?: boolean}>,
 *   verification: any,   // shape: src/shared/contracts/blocked-move.schema.json
 *   lambda?: number,
 * }} input
 */
export function proposeTransfers({ hospitals, routes, verification, lambda = DEFAULT_LAMBDA }) {
  const safetyStockDays = verification.parameters?.safetyStockDays?.value;
  const caseSize = verification.parameters?.caseSize?.value ?? 1;
  if (safetyStockDays === undefined) {
    return { legs: [], shortfalls: [], outcome: [], caseSize, safetyStockDays, planner: PLANNER_LABEL,
      error: 'The policy pages give no safety stock (PG-TR §2.1), so no plan can be made.' };
  }

  const byId = new Map(hospitals.map((h) => [h.hospitalId, h]));
  const blocked = new Set(verification.blockedMoves.map((m) => routeKey(m.from, m.to)));
  const directed = expandRoutes(routes).filter((r) => !blocked.has(routeKey(r.from, r.to)));

  // Allowed moves respect the Verifier's donor limits too (zero out if donor has no spare)
  const spareCap = new Map(verification.donorLimits.map((d) => [d.hospitalId, d.maxDonateUnits]));
  const donors = new Set(directed.filter((r) => (spareCap.get(r.from) ?? 0) > 0).map((r) => r.from));
  const moves = directed.filter((r) => donors.has(r.from));

  // Build LP model (jsLPSolver format). Variables are in WHOLE CASES (integer), so coefficients
  // on shortfall/donor constraints are scaled by caseSize. That removes the "snap to cases afterwards"
  // rounding drift entirely and keeps donors above their floors exactly.
  const variables = {};
  const constraints = {};
  const ints = {};

  // One slack u_j per hospital (recipient). Slacks are in units (continuous).
  for (const h of hospitals) {
    constraints[`shortfall_${h.hospitalId}`] = { min: safetyStockDays * h.dailyUseUnits - h.stockUnits };
    variables[slack(h.hospitalId)] = {
      [`shortfall_${h.hospitalId}`]: 1,
      objective: lambda,
    };
  }
  // Donor cap constraints Σ_k x_ik ≤ cap_i  (cap in units; x in cases → coefficient = caseSize)
  for (const h of hospitals) {
    const cap = spareCap.get(h.hospitalId) ?? 0;
    constraints[`donor_${h.hospitalId}`] = { max: Math.max(0, cap) };
  }

  // Transfer variables x_ij (in whole cases, integer)
  for (const r of moves) {
    const v = varName(r.from, r.to);
    const perCaseTransport = (1 + 0.1 * r.transitHours) * caseSize;
    variables[v] = {
      // Flow adds to recipient's shortfall constraint (+caseSize units per case)
      [`shortfall_${r.to}`]: caseSize,
      // and subtracts from donor's shortfall constraint
      [`shortfall_${r.from}`]: -caseSize,
      // donor cap (counts units)
      [`donor_${r.from}`]: caseSize,
      objective: perCaseTransport,
    };
    ints[v] = 1;
  }

  const model = {
    optimize: 'objective',
    opType: 'min',
    constraints,
    variables,
    ints,
  };

  const result = solver.Solve(model);

  // Extract legs (variables are in cases)
  const legs = [];
  let transport = 0;
  for (const r of moves) {
    const v = varName(r.from, r.to);
    const cases = Math.round(result[v] ?? 0);
    if (cases <= 0) continue;
    const units = cases * caseSize;
    const donor = byId.get(r.from);
    const recip = byId.get(r.to);
    const cost = (1 + 0.1 * r.transitHours) * units;
    transport += cost;
    legs.push({
      from: r.from,
      fromName: donor?.hospitalName ?? r.from,
      to: r.to,
      toName: recip?.hospitalName ?? r.to,
      units,
      cases,
      transitHours: r.transitHours,
      vehicle: r.vehicle,
      cost: round1(cost),
    });
  }

  // Deterministic ordering: recipient DoS ascending, then from/to
  legs.sort((a, b) => a.to.localeCompare(b.to) || a.from.localeCompare(b.from));

  // Recompute post-round shortfalls per recipient
  const received = new Map();
  const given = new Map();
  for (const l of legs) {
    received.set(l.to,   (received.get(l.to)   ?? 0) + l.units);
    given.set(l.from,    (given.get(l.from)    ?? 0) + l.units);
  }
  const shortfalls = [];
  for (const h of hospitals) {
    const after = h.stockUnits + (received.get(h.hospitalId) ?? 0) - (given.get(h.hospitalId) ?? 0);
    const need  = safetyStockDays * h.dailyUseUnits - after;
    if (need > 0.0001) {
      shortfalls.push({ hospitalId: h.hospitalId, hospitalName: h.hospitalName, unitsShort: Math.ceil(need) });
    }
  }

  // Outcome rows (same recipients + anyone involved in a leg)
  const involved = new Set([
    ...legs.map((l) => l.from),
    ...legs.map((l) => l.to),
    ...hospitals.filter((h) => h.stockUnits < safetyStockDays * h.dailyUseUnits).map((h) => h.hospitalId),
  ]);
  const outcome = hospitals.filter((h) => involved.has(h.hospitalId)).map((h) => {
    const after = h.stockUnits + (received.get(h.hospitalId) ?? 0) - (given.get(h.hospitalId) ?? 0);
    return {
      hospitalId: h.hospitalId,
      hospitalName: h.hospitalName,
      daysOfSupplyDoNothing: round1(h.stockUnits / h.dailyUseUnits),
      daysOfSupplyWithPlan:  round1(after / h.dailyUseUnits),
    };
  });

  const objective = {
    total:      Number(result.result ?? 0),
    shortfall:  Number(result.result ?? 0) - transport, // approximate — LP's `result` is total
    transport:  round1(transport),
    lambda,
    feasible:   result.feasible !== false,
  };

  return {
    legs,
    shortfalls,
    outcome,
    caseSize,
    safetyStockDays,
    planner: PLANNER_LABEL,
    objective,
  };
}
