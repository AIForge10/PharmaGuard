// Area: Rovo agents
// Approval flow, shared by Rovo's confirmation card (actions/approve-plan.js) and the map's Approve button
// (approvePlanForResolver in actions/approve-plan.js, handed to map). Steps:
//   1. recompute the current plan; refuse if its ID differs from the one the pharmacist reviewed
//   2. re-check every leg against the Policy Verifier (never approve a blocked move or a donor below its floor)
//   3. check the user may approve (approver-check.js); if not, save nothing, so the plan stays open for someone who may
//   3b. ask records what is already on the drug's shortage incident (writers.checkEarlierPlans): refuse while an earlier plan
//       is partly carried out or this plan's tasks are already open; an earlier plan with no transfer done yet is
//       superseded (approval.supersedes) and records closes its tasks before writing the new ones. One incident never
//       carries two live plans, so confirming every open task can't move stock twice.
//   4. save the approval once (FAIL_IF_EXISTS): who approved, when, through which channel, with citations
//   5. hand the approval to the records module's record writers; their result is stored with the approval. Approvals of the superseded
//      plans saved in this installation are marked status 'superseded'.
// Approving an already approved plan never changes who approved it or when. If its records were not written (a writer
// failed, the site wasn't seeded yet, the function timed out), it checks this user too, then runs step 5 again with the saved
// approval. A Jira-only approval can also fill in a missing brief after Confluence becomes available.
// `store` is injected ({ get, set }) so tests run without Forge; production uses approval/kvs-store.js.
import { networkInput } from '../spike/supply-view.js';
import { loadNetwork } from '../network/network-source.js';
import { DEFAULT_REGION, REGIONS } from '../network/regions.js';
import { proposeTransfers } from '../../p3-data-solver/solver/transfer-solver.js';
import { plannableRoutes, routeKey, verifyPolicies } from '../verifier/policy-verifier.js';
import { SYNTHETIC_NOTICE } from '../safety.js';
import { approvalKey } from '../../shared/storage-keys.js';
import { planIdFor } from './plan-id.js';
import { PENDING_WRITERS } from './record-writers.js';
import { loadPolicies } from '../verifier/policy-source.js';
import { formatLocalTime } from './local-time.js';

// A record write still marked 'writing' after this long was cut off (Forge stops these functions well before a minute).
const WRITE_LEASE_MS = 60_000;

async function writeRecords({ key, approval, store, writers, previousRecords }) {
  try {
    approval.records = await writers.recordApprovedPlan(approval);
  } catch (err) {
    approval.records = previousRecords
      ? { ...previousRecords, message: `Jira records are saved, but writing the Confluence brief failed: ${err.message}` }
      : { status: 'failed', message: `Approval saved, but writing the records failed: ${err.message}` };
  }
  await store.set(key, approval, { keyPolicy: 'OVERRIDE' });
  if (approval.records?.superseded) await markSuperseded({ store, approval });
}

/** Marks this installation's approvals of the plans the new approval replaced. Best effort: Jira is the record. */
async function markSuperseded({ store, approval }) {
  await Promise.all(
    (approval.supersedes?.planIds ?? []).map(async (planId) => {
      try {
        const old = await store.get(approvalKey(planId));
        if (!old || old.status === 'superseded') return;
        await store.set(
          approvalKey(planId),
          { ...old, status: 'superseded', supersededBy: approval.planId, supersededAt: approval.approvedAt },
          { keyPolicy: 'OVERRIDE' }
        );
      } catch {
        // the old plan's Jira tasks are closed either way
      }
    })
  );
}

/** A region's network and its current plan, or { error } when the policy rules can't be used. */
function currentPlan(network, policies) {
  const input = networkInput(network);
  const verification = verifyPolicies({ ...input, pages: policies.pages });
  if (verification.problems.length) {
    return { error: `Refusing to approve: the policy rules have problems that must be fixed first. ${verification.problems.join(' ')}` };
  }
  const plan = proposeTransfers({ ...input, routes: plannableRoutes(input.routes, verification), verification });
  if (plan.error) return { error: plan.error };
  return { network, input, verification, plan, id: planIdFor(input.drug.id, plan.legs), region: network.region ?? DEFAULT_REGION };
}

/**
 * The region and current plan whose ID is `planId`, or null when no region's current plan has it (stock or policy
 * changed since). Read-only. Used by repair-brief.js to rebuild a brief for a plan this installation never saved.
 */
export async function currentPlanWithId(planId, { load = loadPolicies, loadNet = loadNetwork } = {}) {
  const policies = await load();
  for (const r of [DEFAULT_REGION, ...REGIONS.map((x) => x.id).filter((id) => id !== DEFAULT_REGION)]) {
    const candidate = currentPlan(await loadNet({ region: r }), policies);
    if (!candidate.error && candidate.id === planId) return { ...candidate, policies };
  }
  return null;
}

/**
 * What is already on the drug's shortage incident (records), for this region's hospitals only: a plan in another region moves
 * other stock, so it is never superseded or blocking. Writers without the check (tests, PENDING_WRITERS) find nothing.
 */
async function earlierPlans(writers, drugId, planId, hospitalIds) {
  if (typeof writers.checkEarlierPlans !== 'function') return { blocked: null, supersede: null };
  try {
    return await writers.checkEarlierPlans({ drugId, planId, hospitalIds });
  } catch (err) {
    return { error: err.message };
  }
}

/** Why this user may not approve, or null when they may. */
async function approverProblem(checkApprover, accountId) {
  try {
    await checkApprover(accountId);
    return null;
  } catch (err) {
    return err.message;
  }
}

async function alreadyApproved({ key, approval, store, writers, approverCheck, now, timeZone }) {
  const at = (iso) => formatLocalTime(iso, timeZone);
  if (approval.status === 'superseded') {
    return {
      approved: false,
      superseded: true,
      error: `${approval.planId} was approved on ${at(approval.approvedAt)}, then superseded by ${approval.supersededBy} on ${at(approval.supersededAt)}; its transfer tasks were closed. Ask for a new plan with find-transfer.`,
      approval,
      notice: SYNTHETIC_NOTICE,
    };
  }
  const { status, startedAt } = approval.records ?? {};
  const retryAt = now();
  const inProgress = status === 'writing' && Date.parse(retryAt) - Date.parse(startedAt) < WRITE_LEASE_MS;
  let note = '';
  if (inProgress) {
    note = 'Its records are still being written; check again in a minute.';
  } else if (status !== 'written' || approval.records.brief === null) {
    const missingBrief = status === 'written';
    const problem = await approverCheck;
    if (problem) {
      note = missingBrief
        ? `Its Confluence brief is missing, and you can't retry it: ${problem}`
        : `Its records are not written yet, and you can't retry them: ${problem}`;
    } else {
      const previousRecords = missingBrief ? approval.records : undefined;
      approval.records = { status: 'writing', startedAt: retryAt };
      await store.set(key, approval, { keyPolicy: 'OVERRIDE' }); // so another click waits instead of writing too
      await writeRecords({ key, approval, store, writers, previousRecords });
      note = approval.records.message ?? '';
    }
  }
  const networkSource = approval.networkSource ?? 'The network source was not recorded for this approval.';
  return {
    approved: true,
    alreadyApproved: true,
    networkSource,
    answer: `${approval.planId} was already approved on ${at(approval.approvedAt)}. ${note ? note + ' ' : ''}${networkSource}`,
    records: approval.records,
    approval,
    notice: SYNTHETIC_NOTICE,
  };
}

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

export async function approvePlan({
  planId,
  approverAccountId,
  channel,
  store,
  writers = PENDING_WRITERS,
  checkApprover = async () => {}, // production passes approver-check.js
  timeZoneOf = async () => null, // the user's time zone for the times in answers and records (local-time.js)
  load = loadPolicies,
  loadNet = loadNetwork,
  region = null, // a transfer region (regions.js); when not given, the region whose current plan has this ID
  now = () => new Date().toISOString(),
}) {
  if (!planId) return { approved: false, error: 'Which plan? Give the plan ID that find-transfer returned (for example TP-1a2b3c4d).' };
  if (!approverAccountId) return { approved: false, error: 'Approval needs a signed-in user; PharmaGuard could not tell who is approving.' };

  // These reads don't depend on each other, so they run together: a Rovo action should finish in about 10 s (issue #64).
  // The approver check only reads too; its answer is used below exactly where it was before.
  const key = approvalKey(planId);
  const approverCheck = approverProblem(checkApprover, approverAccountId);
  const zone = timeZoneOf(approverAccountId).catch(() => null);
  const [network, policies, existing, timeZone] = await Promise.all([loadNet({ region: region ?? DEFAULT_REGION }), load(), store.get(key), zone]);
  let current = currentPlan(network, policies);
  if (current.error) return { approved: false, error: current.error };

  if (existing) return alreadyApproved({ key, approval: existing, store, writers, approverCheck, now, timeZone });

  // Each region has its own hospitals, so its plan has its own ID: approving TP-… finds the region it was proposed for.
  if (!region && planId !== current.id) {
    for (const other of REGIONS.filter((r) => r.id !== DEFAULT_REGION)) {
      const candidate = currentPlan(await loadNet({ region: other.id }), policies);
      if (candidate.id === planId) {
        current = candidate;
        break;
      }
    }
  }
  const { input, verification, plan, id: currentId } = current;

  if (planId !== currentId) {
    return { approved: false, error: `${planId} is not the current plan: stock or policy changed since it was proposed. Ask for a new plan with find-transfer and review it before approving.` };
  }
  if (plan.legs.length === 0) return { approved: false, error: 'The current plan has no transfers, so there is nothing to approve.' };
  const violations = policyViolations(plan.legs, verification);
  if (violations.length) return { approved: false, error: `Refusing to approve: ${violations.join(' ')}` };

  // The earlier-plan check reads Jira only; it runs while the approver check finishes.
  const hospitalIds = input.hospitals.map((h) => h.hospitalId ?? h.id);
  const [problem, earlier] = await Promise.all([approverCheck, earlierPlans(writers, input.drug.id, planId, hospitalIds)]);
  if (problem) return { approved: false, error: `Nothing was approved. ${problem}` };
  if (earlier.error) {
    return { approved: false, error: `Nothing was approved: PharmaGuard could not check whether an earlier plan is still open on the shortage incident (${earlier.error}). Try again.` };
  }
  if (earlier.blocked) {
    const replay = earlier.blocked.startsWith(`${planId} is already approved`);
    const note = replay
      ? ' Jira confirms the prior approval. This check only reads Jira tasks, so it cannot verify a Confluence brief. Receiving pharmacists confirm transfers on the tasks.'
      : '';
    return { approved: false, error: `Nothing was approved. ${earlier.blocked}${note}`, notice: SYNTHETIC_NOTICE };
  }

  if (earlier.supersede?.tasks?.length && policies.warnings?.length) {
    return { approved: false, error: `An approved plan is in progress. Resolve the policy warning before replacing it. ${policies.warnings.join(' ')}` };
  }

  const rule = verification.requirements.find((r) => r.ruleId === 'TR-5.1');
  const approvedAt = now();
  const approval = {
    planId,
    status: 'approved',
    drugId: input.drug.id,
    drugName: input.drug.name,
    region: current.region,
    legs: plan.legs,
    outcome: plan.outcome,
    approvedBy: approverAccountId,
    approvedAt,
    timeZone, // the approver's, so the Jira and Confluence records show the time they approved in their own zone
    channel,
    approvalRule: rule ? { citation: rule.citation, quote: rule.quote } : null,
    blockedMovesAvoided: verification.blockedMoves
      .filter((m) => plan.legs.some((l) => l.to === m.to))
      .map(({ from, to, vehicle, vehicleLabel, citation, reason }) => ({ from, to, vehicle, vehicleLabel, citation, reason })),
    vehicleRules: verification.vehicleChanges
      .filter((c) => plan.legs.some((l) => l.to === c.to))
      .map(({ from, to, instead, insteadLabel, vehicle, vehicleLabel, citation, reason }) => ({
        from,
        to,
        instead,
        insteadLabel,
        vehicle,
        vehicleLabel,
        citation,
        reason,
      })),
    planner: plan.planner,
    networkSource: current.network.summary,
    policySources: policies.sources.map(({ policyId, from, source }) => ({ policyId, from, source })),
    supersedes: earlier.supersede ?? null,
    records: { status: 'writing', startedAt: approvedAt },
  };

  try {
    await store.set(key, approval, { keyPolicy: 'FAIL_IF_EXISTS' });
  } catch (err) {
    const raced = await store.get(key);
    if (raced) return alreadyApproved({ key, approval: raced, store, writers, approverCheck, now, timeZone });
    throw err;
  }

  await writeRecords({ key, approval, store, writers });

  const legs = plan.legs.map((l) => `${l.units} units ${l.fromName} → ${l.toName}`).join('; ');
  return {
    approved: true,
    answer: `Approved ${planId} on ${formatLocalTime(approvedAt, timeZone)}: ${legs}. Approval recorded under ${rule?.citation ?? 'PG-TR §5.1'}; the receiving pharmacists confirm on the Jira tasks. ${current.network.summary} ${approval.records.message ?? ''}`.trim(),
    planId,
    approvedAt: approval.approvedAt,
    networkSource: approval.networkSource,
    legs: plan.legs,
    records: approval.records,
    notice: SYNTHETIC_NOTICE,
  };
}

