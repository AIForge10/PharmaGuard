// Owner: P2 · Rovo agents
// Approval flow, shared by Rovo's confirmation card (actions/approve-plan.js) and the map's Approve button
// (approvePlanForResolver in actions/approve-plan.js, handed to P1). Steps:
//   1. recompute the current plan; refuse if its ID differs from the one the pharmacist reviewed
//   2. re-check every leg against the Policy Verifier (never approve a blocked move or a donor below its floor)
//   3. save the approval once (FAIL_IF_EXISTS): who approved, when, through which channel, with citations
//   4. hand the approval to P4's record writers; their result is stored with the approval
// `store` is injected ({ get, set }) so tests run without Forge; production uses approval/kvs-store.js.
import { networkInput } from '../spike/supply-view.js';
import { proposeTransfers } from '../spike/greedy-plan.js';
import { routeKey, verifyPolicies } from '../verifier/policy-verifier.js';
import { SYNTHETIC_NOTICE } from '../safety.js';
import { approvalKey } from '../../shared/storage-keys.js';
import { planIdFor } from './plan-id.js';
import { PENDING_WRITERS } from './record-writers.js';
import { loadPolicies } from '../verifier/policy-source.js';

function policyViolations(legs, verification) {
  const blocked = new Map(verification.blockedMoves.map((m) => [routeKey(m.from, m.to), m]));
  const limits = new Map(verification.donorLimits.map((d) => [d.hospitalId, d]));
  const given = new Map();
  const problems = [];
  for (const l of legs) {
    const b = blocked.get(routeKey(l.from, l.to));
    if (b) problems.push(`${l.from} → ${l.to} is blocked (${b.citation}).`);
    given.set(l.from, (given.get(l.from) ?? 0) + l.units);
  }
  for (const [donor, units] of given) {
    const limit = limits.get(donor);
    if (limit && units > limit.maxDonateUnits) problems.push(`${donor} would give ${units} units, above its limit of ${limit.maxDonateUnits} (${limit.citation}).`);
  }
  return problems;
}

export async function approvePlan({ planId, approverAccountId, channel, store, writers = PENDING_WRITERS, load = loadPolicies, now = () => new Date().toISOString() }) {
  if (!planId) return { approved: false, error: 'Which plan? Give the plan ID that find-transfer returned (for example TP-1a2b3c4d).' };
  if (!approverAccountId) return { approved: false, error: 'Approval needs a signed-in user; PharmaGuard could not tell who is approving.' };

  const input = networkInput();
  const policies = await load();
  const verification = verifyPolicies({ ...input, pages: policies.pages });
  const plan = proposeTransfers({ ...input, verification });
  if (plan.error) return { approved: false, error: plan.error };
  const currentId = planIdFor(input.drug.id, plan.legs);

  const key = approvalKey(planId);
  const existing = await store.get(key);
  if (existing) return { approved: true, alreadyApproved: true, answer: `${planId} was already approved on ${existing.approvedAt}.`, approval: existing, notice: SYNTHETIC_NOTICE };

  if (planId !== currentId) {
    return { approved: false, error: `${planId} is not the current plan: stock or policy changed since it was proposed. Ask for a new plan with find-transfer and review it before approving.` };
  }
  if (plan.legs.length === 0) return { approved: false, error: 'The current plan has no transfers, so there is nothing to approve.' };
  const violations = policyViolations(plan.legs, verification);
  if (violations.length) return { approved: false, error: `Refusing to approve: ${violations.join(' ')}` };

  const rule = verification.requirements.find((r) => r.ruleId === 'TR-5.1');
  const approval = {
    planId,
    status: 'approved',
    drugId: input.drug.id,
    drugName: input.drug.name,
    legs: plan.legs,
    outcome: plan.outcome,
    approvedBy: approverAccountId,
    approvedAt: now(),
    channel,
    approvalRule: rule ? { citation: rule.citation, quote: rule.quote } : null,
    blockedMovesAvoided: verification.blockedMoves
      .filter((m) => plan.legs.some((l) => l.to === m.to))
      .map(({ from, to, citation, reason }) => ({ from, to, citation, reason })),
    planner: plan.planner,
    policySources: policies.sources.map(({ policyId, from, source }) => ({ policyId, from, source })),
    records: { status: 'not-started' },
  };

  try {
    await store.set(key, approval, { keyPolicy: 'FAIL_IF_EXISTS' });
  } catch (err) {
    const raced = await store.get(key);
    if (raced) return { approved: true, alreadyApproved: true, answer: `${planId} was already approved on ${raced.approvedAt}.`, approval: raced, notice: SYNTHETIC_NOTICE };
    throw err;
  }

  try {
    approval.records = await writers.recordApprovedPlan(approval);
  } catch (err) {
    approval.records = { status: 'failed', message: `Approval saved, but writing the records failed: ${err.message}` };
  }
  await store.set(key, approval, { keyPolicy: 'OVERRIDE' });

  const legs = plan.legs.map((l) => `${l.units} units ${l.fromName} → ${l.toName}`).join('; ');
  return {
    approved: true,
    answer: `Approved ${planId}: ${legs}. Approval recorded under ${rule?.citation ?? 'PG-TR §5.1'}; the receiving pharmacists confirm on the Jira tasks. ${approval.records.message ?? ''}`.trim(),
    planId,
    approvedAt: approval.approvedAt,
    legs: plan.legs,
    records: approval.records,
    notice: SYNTHETIC_NOTICE,
  };
}

