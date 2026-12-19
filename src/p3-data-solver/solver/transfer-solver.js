// Owner: P3 · data and solver
// Deterministic LP transfer solver using javascript-lp-solver (pure JS, no deps).
// Drop-in replacement for the P2 spike greedy planner (src/p2-rovo/spike/greedy-plan.js);
// returns the same shape: { legs, shortfalls, outcome, caseSize, safetyStockDays, planner, objective, inputsRef }.
//
// Model (plan §The transfer solver), with a_j = s_j + Σ_i x_ij − Σ_k x_jk the stock hospital j ends with:
//   minimize   λ · Σ u_j   +   λ_keep · Σ w_j   +   λ_green · Σ v_j   +   Σ c_ij · x_ij
//   s.t.       u_j ≥ S·b_j − a_j                    (below safety stock, PG-TR §2.1: always fixed first)
//              w_j ≥ min(s_j, K·b_j) − a_j          (a donor pushed below a week of supply, or below what it has)
//              v_j ≥ 2S·b_j − a_j                   (below twice safety stock, the map's green line)
//              Σ_k x_ik ≤ max(0, s_i − S·b_i)       (donor floor; never drop a donor below safety, PG-TR §2.2)
//              x_ij = 0 if the route is blocked or missing             (Verifier's blockedMoves + route graph)
//              x_ij, u_j, w_j, v_j ≥ 0
// λ (1000) ≫ λ_keep (200) > λ_green (100) ≫ transport (about 1.1–1.4 per unit), so in order:
//   1. every hospital reaches safety stock if the network can do it (a donor may then go down to its own floor);
//   2. a donor keeps a week of supply (K = 7 days, the do-nothing timeline's range) unless step 1 needs it. Without
//      this, the cheapest route won: plan TP-4a34a76c took 132 bags from Eastbrook (6.5 days) and none from
//      Hillcrest (14 days), and Eastbrook then ran out on day 3.2, sooner than if we did nothing;
//   3. recipients are raised to 2 × safety stock with stock donors can spare beyond that week, so the plan buys time
//      instead of leaving them exactly at the safety line (they ran out on day 3.0–3.1);
//   4. the cheapest routes among plans that are equal on 1–3.
// Result: with the plan, no hospital runs out sooner than it would doing nothing, at any day within K
// (tests/p3-data-solver/transfer-solver.test.mjs; P2's Verifier re-checks every plan, compareToDoNothing).
//
// Units are whole units (x_ij integer), rounded to full cases (PG-TR §2.4) by a second LP pass or post-round.
// We keep it continuous here and snap to whole cases at the end; the result is still deterministic.

import solver from 'javascript-lp-solver';
import { expandRoutes, routeKey } from '../../p2-rovo/verifier/policy-verifier.js';

export const PLANNER_LABEL = 'pharmaguard LP solver v1 (src/p3-data-solver/solver/transfer-solver.js)';
const DEFAULT_LAMBDA = 1000; // shortfall penalty ≫ transport cost, so avoiding stock-outs dominates
const LAMBDA_KEEP = 200; // per unit a donor ends below a week of supply (or below its own stock, if it had less)
const LAMBDA_GREEN = 100; // per unit a hospital ends below twice safety stock
export const KEEP_DAYS = 7; // a donor keeps a week of supply when it can: the do-nothing timeline looks 7 days ahead

const round1 = (n) => Math.round(n * 10) / 10;
const varName = (from, to) => `x_${from}__${to}`;
const slack = (h) => `u_${h}`;
const keepSlack = (h) => `w_${h}`;
const greenSlack = (h) => `v_${h}`;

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

  // Three slacks per hospital, in units (continuous): below safety stock (u), a donor below a week (w), below 2 × safety
  // stock (v). Each constraint reads: slack + stock received − stock given ≥ level − stock on hand.
  const levels = (h) => [
    { name: `shortfall_${h.hospitalId}`, slackVar: slack(h.hospitalId), min: safetyStockDays * h.dailyUseUnits - h.stockUnits, weight: lambda },
    { name: `keep_${h.hospitalId}`, slackVar: keepSlack(h.hospitalId), min: Math.min(0, KEEP_DAYS * h.dailyUseUnits - h.stockUnits), weight: LAMBDA_KEEP },
    { name: `green_${h.hospitalId}`, slackVar: greenSlack(h.hospitalId), min: 2 * safetyStockDays * h.dailyUseUnits - h.stockUnits, weight: LAMBDA_GREEN },
  ];
  for (const h of hospitals) {
    for (const l of levels(h)) {
      constraints[l.name] = { min: l.min };
      variables[l.slackVar] = { [l.name]: 1, objective: l.weight };
    }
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
      // Flow adds to the recipient's level constraints (+caseSize units per case)
      [`shortfall_${r.to}`]: caseSize,
      [`keep_${r.to}`]: caseSize,
      [`green_${r.to}`]: caseSize,
      // and subtracts from the donor's
      [`shortfall_${r.from}`]: -caseSize,
      [`keep_${r.from}`]: -caseSize,
      [`green_${r.from}`]: -caseSize,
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

  // Each penalty from the solver's own slack values (units below the level × its weight), so the X-ray can show them.
  const penalty = (slackOf, weight) => round1(hospitals.reduce((sum, h) => sum + (result[slackOf(h.hospitalId)] ?? 0), 0) * weight);
  const objective = {
    total:      Number(result.result ?? 0),
    shortfall:  penalty(slack, lambda), // below safety stock
    keepWeek:   penalty(keepSlack, LAMBDA_KEEP), // donors below a week of supply
    belowGreen: penalty(greenSlack, LAMBDA_GREEN), // below twice safety stock
    transport:  round1(transport),
    lambda,
    lambdaKeep: LAMBDA_KEEP,
    lambdaGreen: LAMBDA_GREEN,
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
