// Owner: P2 · Rovo agents (Policy Verifier)
// Re-checks a plan against doing nothing, over the do-nothing timeline (7 days ahead, like the map's slider): on which
// days would the plan leave more hospitals out of stock than doing nothing? A transfer moves stock, it can't make
// more, so a donor always runs out a little sooner; this check says whether that happens inside the timeline.
// find-transfer reports the answer (it never hides a worse day); the solver is built so the seeded network has none.
// Plain arithmetic from the same stock and daily use the solver used, no LLM.

const round1 = (n) => Math.round(n * 10) / 10;

/**
 * @param hospitals [{ hospitalId, hospitalName, stockUnits, dailyUseUnits }]
 * @param legs      [{ from, to, units }]
 * @returns {{ horizonDays, days: [{ day, outWithPlan, outDoingNothing }], worseOn: [{ day, outWithPlan, outDoingNothing, hospitals }],
 *            soonerWithPlan: [{ hospitalId, hospitalName, daysDoingNothing, daysWithPlan }] }}
 */
export function compareToDoNothing({ hospitals, legs, horizonDays = 7 }) {
  const net = new Map();
  for (const l of legs ?? []) {
    net.set(l.to, (net.get(l.to) ?? 0) + l.units);
    net.set(l.from, (net.get(l.from) ?? 0) - l.units);
  }
  const rows = hospitals
    .filter((h) => h.dailyUseUnits > 0)
    .map((h) => ({
      hospitalId: h.hospitalId,
      hospitalName: h.hospitalName ?? h.hospitalId,
      daysDoingNothing: h.stockUnits / h.dailyUseUnits,
      daysWithPlan: (h.stockUnits + (net.get(h.hospitalId) ?? 0)) / h.dailyUseUnits,
    }));
  const outAt = (day, key) => rows.filter((r) => r[key] <= day);
  const count = (day) => ({ day: round1(day), outWithPlan: outAt(day, 'daysWithPlan').length, outDoingNothing: outAt(day, 'daysDoingNothing').length });

  const days = [];
  for (let d = 0; d <= horizonDays; d += 1) days.push(count(d));
  // The count only changes when a hospital runs out, so checking each run-out moment inside the timeline is exact.
  const moments = [...new Set(rows.flatMap((r) => [r.daysWithPlan, r.daysDoingNothing]).filter((d) => d <= horizonDays))].sort((a, b) => a - b);
  const worseOn = moments
    .map((d) => ({ ...count(d), hospitals: outAt(d, 'daysWithPlan').filter((r) => r.daysDoingNothing > d).map((r) => r.hospitalName) }))
    .filter((c) => c.outWithPlan > c.outDoingNothing);
  const soonerWithPlan = rows
    .filter((r) => r.daysWithPlan < r.daysDoingNothing && r.daysWithPlan < horizonDays)
    .map((r) => ({ ...r, daysDoingNothing: round1(r.daysDoingNothing), daysWithPlan: round1(r.daysWithPlan) }));
  return { horizonDays, days, worseOn, soonerWithPlan };
}

/** One sentence for an answer when the plan is worse than doing nothing on some day; '' when it never is. */
export function worseDaySentence(check) {
  const first = check.worseOn[0];
  if (!first) return '';
  return (
    ` Note: from day ${first.day} the plan leaves ${first.outWithPlan} hospitals out of stock against ${first.outDoingNothing} if nothing is done ` +
    `(${first.hospitals.join(', ')} gives stock to keep others at safety stock).`
  );
}
