// Owner: P2 · Rovo agents
// Rovo action `check-policy`: runs the Policy Verifier. With a donor and a recipient it answers "may this move
// happen?" with citations (and which vehicle it must use); with no input it lists every blocked move, vehicle rule,
// donor limit and allowed option in the network.
// Read-only (actionVerb GET).
import { networkInput, findHospital, routeDescription } from '../spike/supply-view.js';
import { plannableRoutes, vehicleLabel, verifyPolicies } from '../verifier/policy-verifier.js';
import { SYNTHETIC_NOTICE } from '../safety.js';
import { loadPolicies } from '../verifier/policy-source.js';
import { loadNetwork } from '../network/network-source.js';
import { isUnsupportedState, regionInfo, regionOfHospitalRef as regionOfHospitalQuery, resolveRegion, unknownRegion } from '../network/regions.js';

const brief = ({ ruleId, citation, quote, reason, vehicle, vehicleLabel: label, instead, insteadLabel }) => ({
  ruleId,
  citation,
  reason,
  quote,
  ...(vehicle ? { vehicle, vehicleLabel: label ?? vehicleLabel(vehicle) } : {}),
  ...(instead ? { instead, insteadLabel: insteadLabel ?? vehicleLabel(instead) } : {}),
});

export async function checkPolicy(payload = {}, context, { load = loadPolicies, loadNet = loadNetwork } = {}) {
  // A named hospital or city picks its region when no region is given ("Can Pecan Creek send to Trinity General?").
  const region = resolveRegion(payload.region || resolveRegion(payload.from || payload.to || ''));
  if (!region) return unknownRegion(payload.region);
  const net = await loadNet({ region });
  const input = networkInput(net);
  const networkSource = net.summary;
  const policies = await load();
  const v = verifyPolicies({ ...input, pages: policies.pages });
  const policySources = { summary: policies.summary, policies: policies.sources };
  // Policy pages PharmaGuard could not use, or rules it could not read, lead every answer.
  const alerts = [...(policies.warnings ?? []), ...v.problems];
  const warn = (text) => (alerts.length ? `Warning: ${alerts.join(' ')} ${text}` : text);
  const { from, to } = payload;

  if (!from && !to) {
    const routes = v.blockedMoves.map(routeDescription(input.hospitals, context));
    const vans = v.vehicleChanges.map(routeDescription(input.hospitals, context));
    return {
      region,
      answer: warn(
        (routes.length ? `${routes.length} move(s) blocked by policy: ${routes.join('; ')}.` : 'No move in the network is blocked by policy.') +
          (vans.length ? ` ${vans.length} route(s) must use a ${vehicleLabel('tc-van')} instead of the courier: ${vans.join('; ')}.` : ''),
      ),
      policySources,
      networkSource,
      blockedMoves: v.blockedMoves,
      vehicleChanges: v.vehicleChanges,
      donorLimits: v.donorLimits.map(({ hospitalId, hospitalName, maxDonateUnits, floorUnits, citation }) => ({
        hospitalId,
        hospitalName,
        maxDonateUnits,
        floorUnits,
        citation,
      })),
      parameters: v.parameters,
      allowances: v.allowances,
      guardrails: v.guardrails.map(brief),
      requirements: v.requirements.map(brief),
      notChecked: v.notChecked.map(brief),
      problems: v.problems,
      policiesRead: v.policiesRead,
      notice: SYNTHETIC_NOTICE,
    };
  }

  if (!from || !to) {
    return { error: 'Give both a donor (from) and a recipient (to), or neither for a network-wide check.' };
  }
  const [fromRegion, toRegion] = [regionOfHospitalQuery(from), regionOfHospitalQuery(to)];
  if (fromRegion && toRegion && fromRegion !== toRegion) {
    const [a, b] = [regionInfo(fromRegion), regionInfo(toRegion)];
    return {
      allowed: false,
      answer: `${from} (${a.state}) → ${to} (${b.state}) is not a transfer route: PharmaGuard moves stock only between hospitals in the same region, a few hours' drive apart. The synthetic network defines these regions in PG-CC Appendix A.`,
      policySources,
      networkSource,
      notice: SYNTHETIC_NOTICE,
    };
  }
  const donor = findHospital(from, net);
  const recipient = findHospital(to, net);
  if (!donor || !recipient) {
    const missing = donor ? to : from;
    if (isUnsupportedState(missing)) return unknownRegion(missing);
    return { error: `No hospital matches "${missing}".`, hospitals: input.hospitals.map((h) => h.hospitalName) };
  }

  const route = plannableRoutes(input.routes, v).find((r) => r.from === donor.id && r.to === recipient.id);
  const changed = v.vehicleChanges.find((c) => c.from === donor.id && c.to === recipient.id);
  if (!route) {
    return {
      allowed: false,
      answer: `There is no route from ${donor.name} to ${recipient.name} in the network data (PG-CC Appendix A).`,
      notice: SYNTHETIC_NOTICE,
    };
  }

  const blockedBy = v.blockedMoves.filter((m) => m.from === donor.id && m.to === recipient.id).map(brief);
  const limit = v.donorLimits.find((d) => d.hospitalId === donor.id);
  const reasons = [...blockedBy.map((b) => `${b.reason} (${b.citation})`)];
  if (limit && limit.maxDonateUnits === 0) {
    reasons.push(`${donor.name} has nothing above its safety stock to give (${limit.citation}).`);
  }
  const allowed = reasons.length === 0;

  return {
    region,
    allowed,
    answer: warn(
      allowed
        ? changed
          ? `${donor.name} → ${recipient.name} is allowed only by ${vehicleLabel(route.vehicle)}: the route's ${vehicleLabel(changed.instead)} takes ${route.transitHours} h, and room-temperature products may use the courier only up to ${v.parameters.courierMaxTransitHours?.value} h (${changed.citation}). Up to ${limit?.maxDonateUnits ?? '?'} units (${limit?.citation ?? 'no donor limit found'}). A pharmacist must approve it.`
          : `${donor.name} → ${recipient.name} is allowed: ${route.transitHours} h by ${vehicleLabel(route.vehicle)}, up to ${limit?.maxDonateUnits ?? '?'} units (${limit?.citation ?? 'no donor limit found'}). A pharmacist must approve it.`
        : `${donor.name} → ${recipient.name} is not allowed. ${reasons.join(' ')}`,
    ),
    route: { ...route, vehicleLabel: vehicleLabel(route.vehicle) }, // with the vehicle policy requires
    vehicleRequired: changed ?? null,
    blockedBy,
    donorLimit: limit ? { maxDonateUnits: limit.maxDonateUnits, floorUnits: limit.floorUnits, citation: limit.citation } : null,
    requirements: v.requirements.map(brief),
    policySources,
    networkSource,
    notice: SYNTHETIC_NOTICE,
  };
}
