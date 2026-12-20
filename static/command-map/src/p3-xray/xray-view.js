// Owner: P3 · Data and solver
// What the X-ray (evidence box) shows for the number the user clicked: the value, the inputs behind it and the
// policy sections that set them. Pure: reads the map store's `selected`, `supply`, `plan`, `policy`, `day` and `mode`.
// Returns { title, value, rows: [{ label, text, citation?, quote? }], source } or null when nothing is selected.

const days = (d) => (typeof d === 'number' && Number.isFinite(d) ? `${d.toFixed(1)} d` : '—');
const units = (n) => (typeof n === 'number' ? `${n} units` : '—');
const route = (id) => String(id ?? '').split('->');

function hospitalName(state, id) {
  const row = state.supply?.hospitals?.find((h) => h.hospitalId === id);
  if (row?.hospitalName) return row.hospitalName;
  const leg = state.plan?.legs?.find((l) => l.from === id || l.to === id);
  if (leg) return leg.from === id ? leg.fromName : leg.toName;
  return state.network?.network?.hospitals?.find((h) => h.id === id)?.name ?? id;
}

const param = (state, name) => state.policy?.parameters?.[name] ?? null;
const donorLimit = (state, id) => state.policy?.donorLimits?.find((d) => d.hospitalId === id) ?? null;
const vehicleRuleFor = (state, from, to) =>
  [...(state.plan?.vehicleRules ?? []), ...(state.policy?.vehicleChanges ?? [])].find((r) => r.from === from && r.to === to) ?? null;
const blockedMoveFor = (state, from, to) =>
  [...(state.policy?.blockedMoves ?? []), ...(state.plan?.blockedMovesAvoided ?? [])].find((m) => m.from === from && m.to === to) ?? null;

function safetyStockRow(state) {
  const p = param(state, 'safetyStockDays');
  return p ? { label: 'Safety stock', text: days(p.value), citation: p.citation, quote: p.quote } : null;
}

function donorRow(state, id, label = 'Donor limit') {
  const d = donorLimit(state, id);
  if (!d) return null;
  return {
    label,
    text: `can give up to ${units(d.maxDonateUnits)} and keep ${units(d.floorUnits)}`,
    citation: d.citation,
    quote: d.quote,
  };
}

function policyRow(label, rule, text) {
  return { label, text: text ?? rule.reason, citation: rule.citation, quote: rule.quote };
}

function daysOfSupplyView(selected, state) {
  const id = selected.id;
  const row = state.supply?.hospitals?.find((h) => h.hospitalId === id);
  const outcome = state.plan?.outcome?.find((o) => o.hospitalId === id);
  const rows = [];
  if (row) {
    rows.push({
      label: 'Today',
      text: `${units(row.stockUnits)} on hand ÷ ${row.dailyUseUnits} used per day = ${days(row.daysOfSupply)}`,
    });
    if (typeof selected.value === 'number' && Math.abs(selected.value - row.daysOfSupply) > 0.05) {
      const how = state.mode === 'plan' ? 'with the plan' : 'if nothing is done';
      rows.push({ label: 'Shown', text: `day ${state.day ?? 0} ${how}` });
    }
  }
  const safety = safetyStockRow(state);
  if (safety) rows.push(safety);
  if (outcome) {
    rows.push({
      label: 'Plan outcome',
      text: `${days(outcome.daysOfSupplyDoNothing)} without the plan, ${days(outcome.daysOfSupplyWithPlan)} with it`,
    });
  }
  const donor = donorRow(state, id);
  if (donor) rows.push(donor);
  return {
    title: `Days of supply · ${hospitalName(state, id)}`,
    value: days(selected.value),
    rows,
    source: row?.source ?? selected.source ?? null,
  };
}

function transferLegView(selected, state) {
  const [from, to] = route(selected.id);
  const leg = state.plan?.legs?.find((l) => l.from === from && l.to === to);
  const rows = [];
  if (leg) {
    rows.push({ label: 'Move', text: `${units(leg.units)} (${leg.cases} cases), ${leg.transitHours} h by ${leg.vehicleLabel ?? leg.vehicle}` });
  }
  const caseSize = param(state, 'caseSize');
  if (caseSize) rows.push({ label: 'Whole cases', text: `${caseSize.value} units per case`, citation: caseSize.citation, quote: caseSize.quote });
  const safety = safetyStockRow(state);
  if (safety) rows.push(safety);
  const donor = donorRow(state, from, `Donor limit (${hospitalName(state, from)})`);
  if (donor) rows.push(donor);
  const vehicle = vehicleRuleFor(state, from, to);
  if (vehicle) rows.push(policyRow('Vehicle', vehicle));
  return {
    title: `Transfer · ${hospitalName(state, from)} → ${hospitalName(state, to)}`,
    value: units(leg?.units ?? selected.value),
    rows,
    source: state.plan?.source ?? null,
  };
}

function vehicleRuleView(selected, state) {
  const [from, to] = route(selected.id);
  const rule = vehicleRuleFor(state, from, to);
  return {
    title: `Vehicle rule · ${hospitalName(state, from)} → ${hospitalName(state, to)}`,
    value: rule ? `${rule.vehicleLabel ?? rule.vehicle} instead of ${rule.insteadLabel ?? rule.instead}` : String(selected.value ?? '—'),
    rows: rule ? [policyRow('Why', rule)] : [],
    source: rule?.source ?? selected.source ?? null,
  };
}

function blockedMoveView(selected, state) {
  const [from, to] = route(selected.id);
  const move = blockedMoveFor(state, from, to);
  return {
    title: `Blocked move · ${hospitalName(state, from)} → ${hospitalName(state, to)}`,
    value: 'Not allowed',
    rows: move ? [policyRow('Why', move)] : [],
    source: move?.source ?? selected.source ?? null,
  };
}

const VIEWS = {
  daysOfSupply: daysOfSupplyView,
  transferLeg: transferLegView,
  vehicleRule: vehicleRuleView,
  blockedMove: blockedMoveView,
};

export function xrayView(selected, state = {}) {
  if (!selected) return null;
  const view = VIEWS[selected.kind];
  if (view) return view(selected, state);
  return { title: `${selected.kind} · ${selected.id}`, value: String(selected.value ?? '—'), rows: [], source: selected.source ?? null };
}
