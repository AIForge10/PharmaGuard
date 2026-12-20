// Owner: P2 · Rovo agents
// Policy & Evidence Verifier. Reads the hospital's policy pages and returns, for one drug:
//   blockedMoves   routes the solver must not use, each with the rule, page and section that blocks it
//   vehicleChanges routes allowed only with a different vehicle (PG-CC §3.2: a room-temperature drug on a courier trip
//                  over 2 h goes by temperature-controlled van instead), each with its citation; plannableRoutes()
//                  applies them before the solver runs
//   donorLimits    the most each hospital may give away (donor floor, whole cases)
//   parameters     numbers the solver uses (safety stock days, case size, handling hours, expiry window)
//   allowances     options the agent may mention (substitutions from PG-SUB), with citations
//   guardrails / requirements / notChecked   what the pharmacist must still see or do
// Deterministic: the pages decide which rules are on and the numbers in them; this code knows how to apply each
// rule ID. A rule ID it doesn't know is listed in notChecked, never silently skipped. No LLM does arithmetic here.
import { loadBundledPolicyPages } from './policy-source.js';

const NUM = '(-?\\d+(?:\\.\\d+)?)';
const round1 = (n) => Math.round(n * 10) / 10;

export const routeKey = (from, to) => `${from}->${to}`;

const VEHICLES = { 'tc-van': 'temperature-controlled van', 'standard-courier': 'standard courier' };
export const vehicleLabel = (v) => VEHICLES[v] ?? v;

// CC-3.2's effect on the page decides what happens to a long courier trip: "Use a temperature-controlled van instead"
// changes the vehicle; anything else (older pages say "Block the route") blocks it, so an old page is never weaker.
const switchesToVan = (entry) => /\bvan\b/i.test(entry?.rule?.effect ?? '');

/** The routes the solver may use: every direction, with the vehicle each one must use under vehicleChanges. */
export function plannableRoutes(routes, verification) {
  const changed = new Map((verification?.vehicleChanges ?? []).map((c) => [routeKey(c.from, c.to), c.vehicle]));
  return expandRoutes(routes).map((r) => (changed.has(routeKey(r.from, r.to)) ? { ...r, vehicle: changed.get(routeKey(r.from, r.to)) } : r));
}

// Network routes may be listed once for both directions (bothWays); the solver needs every direction.
export function expandRoutes(routes) {
  return routes.flatMap((r) => (r.bothWays ? [r, { ...r, from: r.to, to: r.from }] : [r])).map((r) => ({
    from: r.from,
    to: r.to,
    transitHours: r.transitHours,
    vehicle: r.vehicle,
  }));
}

const tokens = (s) =>
  String(s)
    .toLowerCase()
    .split(/[^a-z0-9.%]+/)
    .map((t) => t.replace(/\.$/, ''))
    .filter(Boolean);

// "Sodium chloride 0.9% 1000 mL" applies to "Sodium chloride 0.9% injection, 1000 mL bag": every word must appear.
function namesDrug(appliesTo, drug) {
  const words = new Set(tokens(drug.name));
  return tokens(appliesTo).every((t) => words.has(t));
}

function readNumber(text, pattern) {
  const m = String(text).match(new RegExp(pattern, 'i'));
  return m ? Number(m[1]) : undefined;
}

// Rules whose numbers PharmaGuard reads from the page. Shared with the loader, which refuses a Confluence page whose
// number can't be read (fail closed), and used below to fill in `parameters`.
export const PARAMETER_RULES = {
  'TR-2.1': { name: 'safetyStockDays', field: 'effect', pattern: `safetyStockDays\\s*=\\s*${NUM}` },
  'TR-2.4': { name: 'caseSize', field: 'condition', pattern: `multiple of\\s+${NUM}` },
  'TR-3.2': { name: 'handlingHours', field: 'condition', pattern: `\\+\\s*${NUM}` },
  'TR-4.2': { name: 'minExpiryDays', field: 'condition', pattern: `within\\s+${NUM}\\s+days` },
  'CC-3.2': { name: 'courierMaxTransitHours', field: 'condition', pattern: `transit\\s*>\\s*${NUM}\\s*h` },
  'CC-3.4': { name: 'weatherLimitsC', field: 'condition', pattern: `<\\s*${NUM}\\s*°C.*>\\s*${NUM}\\s*°C` },
};

// Why a policy page can't be trusted, compared with the bundled sample of the same policy (empty = fine).
// Missing rules or unreadable numbers would otherwise switch a safety rule off without anyone noticing.
export function policyPageIssues(page, baseline) {
  const issues = [];
  if (page.policyId !== baseline.policyId) issues.push(`is not policy ${baseline.policyId}`);
  const present = new Set(page.rules.map((r) => r.ruleId));
  const missing = baseline.rules.map((r) => r.ruleId).filter((id) => !present.has(id));
  if (missing.length) issues.push(`is missing rule ${missing.join(', ')}`);
  for (const rule of page.rules) {
    const spec = PARAMETER_RULES[rule.ruleId];
    if (spec && readNumber(rule[spec.field], spec.pattern) === undefined) {
      issues.push(`has no readable number in ${rule.ruleId} ("${rule[spec.field]}")`);
    }
  }
  return issues;
}

function evidence({ rule, page }) {
  return {
    ruleId: rule.ruleId,
    policyId: page.policyId,
    policyTitle: page.title,
    section: rule.section,
    citation: `${page.policyId} §${rule.section}`,
    quote: page.sections[rule.section] ?? rule.condition,
    source: page.source,
  };
}

export function verifyPolicies({ drug, hospitals, routes, forecastByRoute, pages = loadBundledPolicyPages() }) {
  const rules = new Map();
  for (const page of pages) for (const rule of page.rules) rules.set(rule.ruleId, { rule, page });

  const result = {
    drugId: drug.id,
    drugName: drug.name,
    parameters: {},
    blockedMoves: [],
    vehicleChanges: [],
    donorLimits: [],
    allowances: [],
    guardrails: [],
    requirements: [],
    notChecked: [],
    problems: [],
    rulesChecked: [],
    policiesRead: pages.map((p) => ({ policyId: p.policyId, title: p.title, source: p.source })),
  };

  const handled = new Set();
  const use = (ruleId) => {
    handled.add(ruleId);
    const entry = rules.get(ruleId);
    if (entry && !result.rulesChecked.includes(ruleId)) result.rulesChecked.push(ruleId);
    return entry;
  };
  const param = (ruleId) => {
    const entry = use(ruleId);
    if (!entry) return undefined;
    const { name, field, pattern } = PARAMETER_RULES[ruleId];
    const value = readNumber(entry.rule[field], pattern);
    if (value === undefined) {
      result.problems.push(`${ruleId}: could not read ${name} from "${entry.rule[field]}".`);
      return undefined;
    }
    result.parameters[name] = { value, ...evidence(entry) };
    return value;
  };

  // ---- Parameters (PG-TR) ----
  const safetyStockDays = param('TR-2.1');
  const handlingHours = param('TR-3.2');
  param('TR-4.2');
  const caseRule = rules.get('TR-2.4');
  const caseSize =
    caseRule && namesDrug(caseRule.rule.appliesTo, drug)
      ? param('TR-2.4')
      : (handled.add('TR-2.4'), undefined);
  const courierLimit = param('CC-3.2');

  // ---- Route rules ----
  const hospitalById = new Map(hospitals.map((h) => [h.hospitalId, h]));
  const hoursToStockout = (h) => (h.dailyUseUnits > 0 ? (h.stockUnits / h.dailyUseUnits) * 24 : Infinity);
  const directed = expandRoutes(routes);
  const block = (route, entry, reason) =>
    result.blockedMoves.push({
      from: route.from,
      to: route.to,
      drugId: drug.id,
      transitHours: route.transitHours,
      vehicle: route.vehicle,
      vehicleLabel: vehicleLabel(route.vehicle),
      reason,
      ...evidence(entry),
    });

  const everyRoute = (ruleId, applies, reason) => {
    const entry = use(ruleId);
    if (entry && applies) for (const r of directed) block(r, entry, reason);
  };
  everyRoute('CS-2.1', drug.controlled, 'Controlled substances never enter an automated transfer plan.');
  everyRoute('CC-2.3', drug.temperatureClass === 'frozen', 'Frozen products are not transferred between hospitals.');

  const cc33 = use('CC-3.3');
  const cc32 = rules.get('CC-3.2');
  const tr32 = rules.get('TR-3.2');
  const cc34 = use('CC-3.4');
  let weatherChecked = false;
  for (const r of directed) {
    const courier = r.vehicle === 'standard-courier';
    if (cc33 && drug.temperatureClass === 'refrigerated' && courier) {
      block(r, cc33, 'Refrigerated products never travel by standard courier.');
    }
    if (cc32 && courierLimit !== undefined && drug.temperatureClass === 'CRT' && courier && r.transitHours > courierLimit) {
      const why = `Standard courier for ${r.transitHours} h; room-temperature products may use the courier only up to ${courierLimit} h`;
      if (switchesToVan(cc32)) {
        result.vehicleChanges.push({
          from: r.from,
          to: r.to,
          drugId: drug.id,
          transitHours: r.transitHours,
          instead: r.vehicle,
          insteadLabel: vehicleLabel(r.vehicle),
          vehicle: 'tc-van',
          vehicleLabel: vehicleLabel('tc-van'),
          reason: `${why}, so this route uses a temperature-controlled van.`,
          ...evidence(cc32),
        });
      } else {
        block(r, cc32, `${why}.`);
      }
    }
    if (cc32 && courierLimit === undefined && drug.temperatureClass === 'CRT' && courier) {
      block(r, cc32, `The courier limit in ${cc32.rule.ruleId} could not be read, so courier routes stay blocked until the policy page is fixed.`);
    }
    const forecast = forecastByRoute?.[routeKey(r.from, r.to)];
    if (cc34 && forecast !== undefined) {
      weatherChecked = true;
      const m = cc34.rule.condition.match(new RegExp(PARAMETER_RULES['CC-3.4'].pattern, 'i'));
      if (!m && courier) {
        block(r, cc34, 'The weather limits in CC-3.4 could not be read, so courier routes with a forecast stay blocked.');
      } else if (m && courier && (forecast < Number(m[1]) || forecast > Number(m[2]))) {
        block(r, cc34, `Forecast ${forecast} °C on this route needs a temperature-controlled van.`);
      }
    }
    const recipient = hospitalById.get(r.to);
    if (tr32 && handlingHours !== undefined && recipient) {
      const deadline = hoursToStockout(recipient);
      if (r.transitHours + handlingHours > deadline) {
        block(r, tr32, `Arrives in ${r.transitHours + handlingHours} h (transit + handling), but ${recipient.hospitalName} runs out in ${round1(deadline)} h.`);
      }
    }
    if (tr32 && handlingHours === undefined) {
      block(r, tr32, 'The handling time in TR-3.2 could not be read, so arrival in time cannot be checked; the route stays blocked.');
    }
  }
  if (cc34 && !weatherChecked) {
    result.notChecked.push({ ...evidence(cc34), reason: 'No weather forecast data yet; the courier checks the forecast before departure.' });
  }

  // ---- Donor floor (TR-2.2), rounded down to whole cases (TR-2.4) ----
  const donorRule = use('TR-2.2');
  if (donorRule && safetyStockDays !== undefined) {
    for (const h of hospitals) {
      const floorUnits = Math.ceil(safetyStockDays * h.dailyUseUnits);
      const surplus = Math.max(0, h.stockUnits - floorUnits);
      const maxDonateUnits = caseSize ? Math.floor(surplus / caseSize) * caseSize : surplus;
      result.donorLimits.push({
        hospitalId: h.hospitalId,
        hospitalName: h.hospitalName,
        stockUnits: h.stockUnits,
        floorUnits,
        maxDonateUnits,
        ...(caseSize ? { caseSize } : {}),
        ...evidence(donorRule),
      });
    }
  } else if (donorRule) {
    result.problems.push('TR-2.2 needs the safety stock from TR-2.1, which was not found.');
  }

  // ---- What the pharmacist must do or see ----
  const require = (ruleId, text, applies = true) => {
    const entry = use(ruleId);
    if (entry && applies) result.requirements.push({ text, ...evidence(entry) });
  };
  require('TR-5.1', 'A pharmacist approves the plan before any Jira, JSM or Confluence record is written.');
  require('TR-4.2', `Exclude lots that expire within ${result.parameters.minExpiryDays?.value ?? '?'} days. PharmaGuard has no lot data; the donating pharmacist checks each case.`);
  require('CS-2.3', 'Arrange this controlled substance through the manual process; PharmaGuard writes no transfer task.', drug.controlled);

  const cs22 = use('CS-2.2');
  if (cs22 && drug.controlled) {
    result.allowances.push({ kind: 'reporting', text: 'Days of supply and stock-out risk may still be shown.', ...evidence(cs22) });
  }

  // ---- Substitutions (PG-SUB): only options written on the page, only for the drug they name ----
  for (const [ruleId, entry] of rules) {
    if (!/^SUB-\d+\.\d+$/.test(ruleId) || !/^allow/i.test(entry.rule.effect)) continue;
    use(ruleId);
    if (!namesDrug(entry.rule.appliesTo, drug)) continue;
    const row = entry.page.sectionRows[entry.rule.section] ?? {};
    result.allowances.push({
      kind: 'substitution',
      option: row['Approved option'] ?? entry.rule.effect,
      approvalNeeded: row['Approval needed'] ?? '',
      ...evidence(entry),
    });
  }
  for (const [ruleId, entry] of rules) {
    if (/^SUB-/.test(ruleId) && !handled.has(ruleId)) {
      use(ruleId);
      result.guardrails.push({ text: entry.rule.effect, condition: entry.rule.condition, ...evidence(entry) });
    }
  }

  // ---- Anything on the pages this code can't apply ----
  for (const [ruleId, entry] of rules) {
    if (!handled.has(ruleId)) {
      result.notChecked.push({ ...evidence(entry), reason: 'No automated check for this rule yet; shown to the pharmacist.' });
    }
  }
  return result;
}
