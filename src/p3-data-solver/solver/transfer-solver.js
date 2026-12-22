// Area: data and solver
// Deterministic LP transfer solver using javascript-lp-solver (pure JS, no deps).
// Drop-in replacement for the Rovo spike greedy planner (src/p2-rovo/spike/greedy-plan.js);
// returns the same shape: { legs, shortfalls, outcome, caseSize, safetyStockDays, planner, objective, inputsRef }.
//
// Model, with s_j the stock hospital j has, b_j its daily use, a_j = s_j + Σ_i x_ij − Σ_k x_jk the stock it ends with,
// H = 7 days (the do-nothing timeline's range) and S = safety stock days (PG-TR §2.1):
//   minimize   λ · Σ u_j  +  Σ_j W_j · Σ_{L=1..H} y_jL  +  W_d · Σ_j Σ_{L=H+1..3H} z_jL  +  Σ c_ij · x_ij
//              (W_j = W_keep for a hospital that gives, W for one that receives)
//   s.t.       u_j  ≥ S·b_j − a_j                   below safety stock (always fixed first)
//              y_jL ≥ L·b_j − a_j        L = 1..H   one band per day short of lasting the whole H days
//              z_jL ≥ min(s_j, L·b_j) − a_j  L > H  one band per day a donor gives up above H days
//              Σ_k x_ik ≤ max(0, s_i − S·b_i)      donor floor; never below its own safety stock (PG-TR §2.2)
//              x_ij = 0 if the route is blocked or missing, or breaks the roles below
//              x_ij whole cases, u, y, z ≥ 0
// Roles: a hospital that runs out within H days receives, one that lasts H days or more gives, and none does both, so
// stock never passes through a third hospital. Only if no hospital lasts H days, or those that do can't bring every
// hospital to safety stock, do hospitals above safety stock give to those below it.
// What the weights do, in order (λ ≫ W_keep ≫ W ≫ W_d ≫ transport):
//   1. every hospital reaches safety stock if the network can do it;
//   2. a donor keeps 7 days of supply; it goes below that only to bring another hospital up to safety stock (1). So the
//      plan leaves no more hospitals out of stock than doing nothing on any day of the timeline, unless safety stock
//      needed a donor's week (the Rovo agent's Verifier then says on which day, compareToDoNothing);
//   3. every other hospital lasts the whole 7 days if donors can spare it. Each day short is a band, so the hospital
//      with the fewest days is raised first (it is short in the most bands);
//   4. the donor with the most spare stock gives first: a unit taken from a donor at d days costs one band for every
//      day between d and 3H, so a donor with 14 days gives before one with 12.9, and a donor stays near the top
//      instead of being drained to its 3-day floor (donors end with 8–9 days on the seed);
//   5. the cheapest routes among plans that are equal on 1–4.
// History: TP-6a6acb7d (Hillcrest → Northside 120, Lakeview → Riverside 96) used the right donors but stopped at
// safety stock, so both recipients ran out on day 3; TP-4a34a76c drained Eastbrook; TP-575a6d66 took 408 bags from
// Lakeview and only 228 from Hillcrest. On the seed this model gives Hillcrest → Northside 444, Lakeview → Riverside
// 276, Hillcrest → Riverside 60 (temperature-controlled van, PG-CC §3.2) and Lakeview → Eastbrook 24 (plan TP-59b1babc):
// every hospital lasts 7 days or more, and no hospital runs out on the timeline.
//
// Variables are whole cases (PG-TR §2.4), so there is no rounding afterwards; the result is deterministic.

import solver from 'javascript-lp-solver';
import { expandRoutes, routeKey } from '../../p2-rovo/verifier/policy-verifier.js';

export const PLANNER_LABEL = 'pharmaguard LP solver v1 (src/p3-data-solver/solver/transfer-solver.js)';
const DEFAULT_LAMBDA = 10_000_000; // per unit below safety stock
const W_KEEP = 100_000; // per unit per day a donor is pushed below HORIZON_DAYS (only safety stock outweighs it)
const W_HORIZON = 10_000; // per unit per day a recipient is short of lasting HORIZON_DAYS
const W_DONOR = 10; // per unit per day a donor gives up above HORIZON_DAYS (up to DONOR_TOP_DAYS)
export const HORIZON_DAYS = 7; // plan for the whole week the do-nothing timeline shows
const DONOR_TOP_DAYS = 3 * HORIZON_DAYS; // a donor with more days than this gives at transport cost only

const round1 = (n) => Math.round(n * 10) / 10;
const varName = (from, to) => `x_${from}__${to}`;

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
  const directed = expandRoutes(routes).filter((r) => !blocked.has(routeKey(r.from, r.to)) && byId.has(r.from) && byId.has(r.to));
  const spareCap = new Map(verification.donorLimits.map((d) => [d.hospitalId, d.maxDonateUnits]));
  const canGive = (id) => (spareCap.get(id) ?? 0) > 0;
  const days = (id) => byId.get(id).stockUnits / byId.get(id).dailyUseUnits;

  // Roles (see the header): within the week first; below safety stock only if that is the only way to reach it.
  const byWeek = directed.filter((r) => canGive(r.from) && days(r.from) >= HORIZON_DAYS && days(r.to) < HORIZON_DAYS);
  const bySafety = directed.filter((r) => canGive(r.from) && days(r.from) >= safetyStockDays && days(r.to) < safetyStockDays);
  let result = solve(byWeek);
  if (result.unitsShort > 0 && bySafety.length > 0) {
    const fallback = solve(bySafety);
    if (fallback.unitsShort < result.unitsShort) result = fallback;
  }
  const { values, moves } = result;

  function solve(moves) {
    // Variables are in WHOLE CASES (integer), so every coefficient on a stock level is caseSize units.
    const variables = {};
    const constraints = {};
    const ints = {};
    const level = (name, slackVar, min, weight) => {
      constraints[name] = { min };
      variables[slackVar] = { [name]: 1, objective: weight };
    };
    const givers = new Set(moves.map((r) => r.from));
    const levelsOf = (h) => {
      const short = givers.has(h.hospitalId) ? W_KEEP : W_HORIZON;
      const out = [[`safety_${h.hospitalId}`, `u_${h.hospitalId}`, safetyStockDays * h.dailyUseUnits, lambda]];
      for (let L = 1; L <= DONOR_TOP_DAYS; L += 1) {
        const target = L <= HORIZON_DAYS ? L * h.dailyUseUnits : Math.min(h.stockUnits, L * h.dailyUseUnits);
        out.push([`day${L}_${h.hospitalId}`, `${L <= HORIZON_DAYS ? 'y' : 'z'}${L}_${h.hospitalId}`, target, L <= HORIZON_DAYS ? short : W_DONOR]);
      }
      return out;
    };
    for (const h of hospitals) {
      for (const [name, slackVar, target, weight] of levelsOf(h)) level(name, slackVar, target - h.stockUnits, weight);
      constraints[`donor_${h.hospitalId}`] = { max: Math.max(0, spareCap.get(h.hospitalId) ?? 0) };
    }
    for (const r of moves) {
      const v = varName(r.from, r.to);
      variables[v] = { [`donor_${r.from}`]: caseSize, objective: (1 + 0.1 * r.transitHours) * caseSize };
      for (const [name] of levelsOf(byId.get(r.to))) variables[v][name] = caseSize;
      for (const [name] of levelsOf(byId.get(r.from))) variables[v][name] = -caseSize;
      ints[v] = 1;
    }
    const values = solver.Solve({ optimize: 'objective', opType: 'min', constraints, variables, ints });
    const unitsShort = hospitals.reduce((sum, h) => sum + (values[`u_${h.hospitalId}`] ?? 0), 0);
    let shortOfWeek = 0;
    for (const h of hospitals) {
      for (const [name, slackVar] of levelsOf(h)) if (slackVar.startsWith('y')) shortOfWeek += (values[slackVar] ?? 0) * variables[slackVar].objective;
    }
    return { values, moves, unitsShort, shortOfWeek };
  }

  // Extract legs (variables are in cases)
  const legs = [];
  let transport = 0;
  for (const r of moves) {
    const v = varName(r.from, r.to);
    const cases = Math.round(values[v] ?? 0);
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

  // Each part of the objective from the solver's own slack values, so the X-ray can show them.
  const sumOf = (prefix, from, to) =>
    hospitals.reduce((sum, h) => {
      let t = 0;
      for (let L = from; L <= to; L += 1) t += values[`${prefix}${L}_${h.hospitalId}`] ?? 0;
      return sum + t;
    }, 0);
  const objective = {
    total:         Number(values.result ?? 0),
    shortfall:     round1(hospitals.reduce((sum, h) => sum + (values[`u_${h.hospitalId}`] ?? 0), 0) * lambda), // below safety stock
    shortOfWeek:   round1(result.shortOfWeek), // days short of lasting the whole horizon (donors weigh W_KEEP)
    donorDrawdown: round1(sumOf('z', HORIZON_DAYS + 1, DONOR_TOP_DAYS) * W_DONOR), // days donors give up above it
    transport:     round1(transport),
    lambda,
    weightPerDayShort: W_HORIZON,
    weightPerDonorDayBelowWeek: W_KEEP,
    weightPerDonorDay: W_DONOR,
    horizonDays:   HORIZON_DAYS,
    feasible:      values.feasible !== false,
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
