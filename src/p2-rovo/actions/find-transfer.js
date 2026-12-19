// Owner: P2 · Rovo agents
// Rovo action `find-transfer`: proposes a transfer plan that keeps every hospital at safety stock, inside the policy
// rules (the Verifier runs first; the planner never uses a blocked move). Read-only (actionVerb GET): it proposes,
// it never records anything. Approval and records come from approve-plan. Planned as an MCP tool too.
import { networkInput, findHospital } from '../spike/supply-view.js';
import { proposeTransfers } from '../../p3-data-solver/solver/transfer-solver.js';
import { vehicleLabel, verifyPolicies } from '../verifier/policy-verifier.js';
import { SYNTHETIC_NOTICE } from '../safety.js';
import { planIdFor } from '../approval/plan-id.js';
import { loadPolicies } from '../verifier/policy-source.js';
import { loadNetwork } from '../network/network-source.js';

export async function findTransfer(payload = {}, context, { load = loadPolicies, loadNet = loadNetwork } = {}) {
  const net = await loadNet();
  const input = networkInput(net);
  const policies = await load();
  const verification = verifyPolicies({ ...input, pages: policies.pages });
  // Fail closed: never propose a plan while a policy rule could not be read.
  if (verification.problems.length) {
    return {
      error: `No plan: the policy rules have problems that must be fixed first. ${verification.problems.join(' ')}`,
      problems: verification.problems,
      policySources: { summary: policies.summary, policies: policies.sources },
    };
  }
  const plan = proposeTransfers({ ...input, verification });
  if (plan.error) return { error: plan.error, problems: verification.problems };

  let { legs } = plan;
  let focus;
  if (payload.hospital) {
    focus = findHospital(payload.hospital, net);
    if (!focus) return { error: `No hospital matches "${payload.hospital}".`, hospitals: input.hospitals.map((h) => h.hospitalName) };
    legs = legs.filter((l) => l.to === focus.id || l.from === focus.id);
  }

  const recipients = new Set(plan.legs.map((l) => l.to));
  const blockedNearby = verification.blockedMoves
    .filter((m) => (focus ? m.to === focus.id : recipients.has(m.to)))
    .map(({ from, to, ruleId, citation, reason, quote }) => ({ from, to, ruleId, citation, reason, quote }));
  const approval = verification.requirements.find((r) => r.ruleId === 'TR-5.1');
  const planId = plan.legs.length ? planIdFor(input.drug.id, plan.legs) : null;

  const summary = legs.map((l) => `${l.units} units (${l.cases} cases) ${l.fromName} → ${l.toName}, ${l.transitHours} h by ${vehicleLabel(l.vehicle)}`);
  const answer = legs.length
    ? `Proposed plan ${planId}${focus ? ' (whole-network plan; showing ' + focus.name + ')' : ''}, not yet approved: ${summary.join('; ')}.${blockedNearby.length ? ` Not used because policy blocks it: ${blockedNearby.map((b) => `${b.from} → ${b.to} (${b.citation})`).join('; ')}.` : ''} A pharmacist must approve before anything moves${approval ? ` (${approval.citation})` : ''}.`
    : focus
      ? `No transfer to or from ${focus.name} is needed or possible in the current plan.`
      : 'No hospital is below safety stock, so no transfer is needed.';

  return {
    answer,
    status: 'proposed',
    planId,
    drug: input.drug.name,
    legs,
    outcome: plan.outcome,
    shortfalls: plan.shortfalls,
    blockedMovesAvoided: blockedNearby,
    rules: {
      safetyStockDays: verification.parameters.safetyStockDays?.citation,
      caseSize: verification.parameters.caseSize?.citation,
      donorFloor: verification.donorLimits[0]?.citation,
    },
    approvalRequired: approval ? { text: approval.text, citation: approval.citation } : null,
    policySources: { summary: policies.summary, policies: policies.sources },
    networkSource: net.summary,
    source: `PharmaGuard LP solver; days of supply from ${net.source}`,
    notice: SYNTHETIC_NOTICE,
  };
}
