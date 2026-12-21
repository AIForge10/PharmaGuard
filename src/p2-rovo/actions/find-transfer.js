// Owner: P2 · Rovo agents
// Rovo action `find-transfer`: proposes a transfer plan that keeps every hospital at safety stock, inside the policy
// rules (the Verifier runs first; the planner never uses a blocked move). Read-only (actionVerb GET): it proposes,
// it never records anything. Approval and records come from approve-plan. Also an MCP tool.
// It reads the plan's saved approval (approval:<planId>), so the map and Rovo say "approved" as soon as the page opens
// or the question is asked, not only after someone clicks Approve again. Who approved is never returned.
// With no saved approval here it asks Jira: a plan approved from the other installation (Jira or Confluence) has its
// transfer tasks on the shortage incident, so both PharmaGuard agents on a site give the same answer (#82).
import { networkInput, findHospital, routeDescription } from '../spike/supply-view.js';
import { proposeTransfers } from '../../p3-data-solver/solver/transfer-solver.js';
import { plannableRoutes, vehicleLabel, verifyPolicies } from '../verifier/policy-verifier.js';
import { SYNTHETIC_NOTICE } from '../safety.js';
import { planIdFor } from '../approval/plan-id.js';
import { loadPolicies } from '../verifier/policy-source.js';
import { loadNetwork } from '../network/network-source.js';
import { isUnsupportedState, regionInfo, resolveRegion, unknownRegion } from '../network/regions.js';
import { kvsStore } from '../approval/kvs-store.js';
import { approvalKey } from '../../shared/storage-keys.js';
import { compareToDoNothing, worseDaySentence } from '../verifier/do-nothing-check.js';
import { HORIZON_DAYS } from '../../p3-data-solver/solver/transfer-solver.js';
import { forgeClient } from '../../p4-records/forge-client.js';
import { formatLocalTime, userTimeZone } from '../approval/local-time.js';
import { approvalOnJira, earlierPlanOnJira } from '../approval/approval-on-jira.js';

const CHANNEL = { map: 'the PharmaGuard map', rovo: 'Rovo' };

/** The saved approval of `planId`, or { unknown } when storage can't be read (the plan is then shown as proposed). */
async function savedApproval(getApproval, planId) {
  try {
    return { record: (await getApproval(planId)) ?? null };
  } catch (err) {
    return { record: null, unknown: err.message };
  }
}

const nameIn = (legs, id, side) => (legs ?? []).find((l) => l[side] === id)?.[`${side}Name`] ?? id;

/** What the map and Rovo may show about an approval: when, through which channel, and the records. No account ID. */
function publicApproval(a) {
  const r = a.records ?? {};
  return {
    planId: a.planId,
    status: a.status,
    approvedAt: a.approvedAt,
    timeZone: a.timeZone ?? null, // the approver's, so times read in their zone
    channel: a.channel,
    supersededBy: a.supersededBy,
    supersededAt: a.supersededAt,
    records: {
      status: r.status ?? 'unknown',
      incident: r.incident ? { key: r.incident.key, url: r.incident.url } : null,
      tasks: (r.tasks ?? []).map(({ key, url, from, to, fromName, toName }) => ({
        key, url, from, to,
        fromName: fromName ?? nameIn(a.legs, from, 'from'), // tasks saved before names were recorded
        toName: toName ?? nameIn(a.legs, to, 'to'),
      })),
      brief: r.brief ? { id: r.brief.id, url: r.brief.url } : null,
      message: r.message,
    },
  };
}

/** The approval from Jira when this installation saved none, or null (also when Jira can't be read). */
async function jiraApproval(fromJira, args) {
  try {
    return (await fromJira(args)) ?? null;
  } catch (err) {
    console.warn(`find-transfer: could not read ${args.planId}'s tasks from Jira: ${err.message}`);
    return null;
  }
}

/** What approving this plan does to an earlier plan on the incident, or null (also when Jira can't be read). */
async function jiraEarlierPlan(earlierFromJira, args) {
  try {
    return (await earlierFromJira(args)) ?? null;
  } catch (err) {
    console.warn(`find-transfer: could not check earlier plans on the shortage incident: ${err.message}`);
    return null;
  }
}

function approvedSentence(a) {
  // Approved from the other installation, the channel isn't known (Jira has the tasks, not how they were approved).
  const via = a.channel ? ` via ${CHANNEL[a.channel] ?? a.channel}` : '';
  const parts = [a.approvedAtLocal, via.trim()].filter(Boolean).join(' ');
  const when = parts ? ` (${parts})` : '';
  const r = a.records;
  if (r.status === 'written') {
    const tasks = r.tasks.map((t) => t.key).join(', ');
    const briefNote = r.brief ? '' : ' ' + (r.message || 'No Confluence brief link is available for this plan.');
    return `already approved${when}. The receiving pharmacists confirm on the Jira tasks ${tasks}${r.incident ? ` (incident ${r.incident.key})` : ''}; approval is not the same as stock moving.${briefNote}`;
  }
  if (r.status === 'writing') return `already approved${when}; its Jira records are still being written.`;
  return `already approved${when}, but its Jira records are not written yet${r.message ? ` (${r.message})` : ''}. Approving it again finishes them.`;
}

export async function findTransfer(
  payload = {},
  context,
  {
    load = loadPolicies,
    loadNet = loadNetwork,
    getApproval = (planId) => kvsStore.get(approvalKey(planId)),
    timeZoneOf = (accountId) => userTimeZone(forgeClient(), accountId),
    fromJira = approvalOnJira,
    earlierFromJira = earlierPlanOnJira,
  } = {}
) {
  // A named hospital or city picks its region when no region is given ("Plan transfers for Trinity General").
  const region = resolveRegion(payload.region || resolveRegion(payload.hospital ?? ''));
  if (!region) return unknownRegion(payload.region);
  const net = await loadNet({ region });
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
  const plan = proposeTransfers({ ...input, routes: plannableRoutes(input.routes, verification), verification });
  if (plan.error) return { error: plan.error, problems: verification.problems };

  let legs = plan.legs.map((l) => ({ ...l, vehicleLabel: vehicleLabel(l.vehicle) }));
  let focus;
  if (payload.hospital) {
    focus = findHospital(payload.hospital, net);
    if (!focus) {
      if (isUnsupportedState(payload.hospital)) return unknownRegion(payload.hospital);
      return { error: `No hospital matches "${payload.hospital}".`, hospitals: input.hospitals.map((h) => h.hospitalName) };
    }
    legs = legs.filter((l) => l.to === focus.id || l.from === focus.id);
  }

  const recipients = new Set(plan.legs.map((l) => l.to));
  const blockedNearby = verification.blockedMoves
    .filter((m) => (focus ? m.to === focus.id : recipients.has(m.to)))
    .map(({ from, to, vehicle, vehicleLabel: label, ruleId, citation, reason, quote }) => ({
      from,
      to,
      vehicle,
      vehicleLabel: label ?? vehicleLabel(vehicle),
      ruleId,
      citation,
      reason,
      quote,
    }));
  // Routes policy lets through only with a different vehicle, for the same hospitals (said, so nobody books the courier).
  const vehicleRules = verification.vehicleChanges
    .filter((c) => (focus ? c.to === focus.id || c.from === focus.id : recipients.has(c.to)))
    .map(({ from, to, instead, insteadLabel, vehicle, vehicleLabel: label, ruleId, citation, reason, quote }) => ({
      from,
      to,
      instead,
      insteadLabel: insteadLabel ?? vehicleLabel(instead),
      vehicle,
      vehicleLabel: label ?? vehicleLabel(vehicle),
      ruleId,
      citation,
      reason,
      quote,
    }));
  const approval = verification.requirements.find((r) => r.ruleId === 'TR-5.1');
  const planId = plan.legs.length ? planIdFor(input.drug.id, plan.legs) : null;
  // The whole plan against doing nothing, over the do-nothing timeline (the Verifier's re-check of the solver).
  const timeline = compareToDoNothing({ hospitals: input.hospitals, legs: plan.legs, horizonDays: HORIZON_DAYS });
  const saved = planId ? await savedApproval(getApproval, planId) : { record: null };
  const verifyWritten = saved.record?.status === 'approved' && saved.record.records?.status === 'written';
  const needApprovalFromJira = Boolean(planId && (!saved.record || verifyWritten) && !saved.unknown);
  const savedStatus = saved.record?.status;
  const skipEarlier = savedStatus === 'approved' || savedStatus === 'superseded';
  const [fromJiraRecord, earlierFromJiraResult] = await Promise.all([
    needApprovalFromJira ? jiraApproval(fromJira, { planId, drugId: input.drug.id, drugName: input.drug.name, legs: plan.legs }) : null,
    planId && !skipEarlier ? jiraEarlierPlan(earlierFromJira, { planId, drugId: input.drug.id, legs: plan.legs }) : null,
  ]);
  // Preserve the local approver metadata and brief unless Jira contradicts it.
  if (!saved.record || fromJiraRecord?.status === 'superseded') saved.record = fromJiraRecord;
  const shown = saved.record?.status === 'approved' || saved.record?.status === 'superseded' ? publicApproval(saved.record) : null;
  const reader = context?.accountId ?? context?.principal?.accountId;
  if (shown?.approvedAt && reader) shown.timeZone = (await timeZoneOf(reader)) ?? shown.timeZone;
  if (shown?.approvedAt) shown.approvedAtLocal = formatLocalTime(shown.approvedAt, shown.timeZone);
  const status = shown?.status ?? 'proposed';
  // An approved or superseded plan is not waiting for approval, so no earlier-plan warning applies.
  let earlierPlan = status === 'proposed' ? earlierFromJiraResult : null;
  if (earlierPlan?.action === 'replaces' && policies.warnings?.length) {
    earlierPlan = {
      ...earlierPlan,
      action: 'blocked',
      message: `An approved plan is in progress (${earlierPlan.planIds.join(', ') || earlierPlan.openTasks.join(', ')}). Resolve the policy warning before replacing it. ${policies.warnings.join(' ')}`,
    };
  }

  const summary = legs.map((l) => `${l.units} units (${l.cases} cases) ${l.fromName} → ${l.toName}, ${l.transitHours} h by ${vehicleLabel(l.vehicle)}`);
  const scope = focus ? ' (whole-network plan; showing ' + focus.name + ')' : '';
  const blockedText =
    (blockedNearby.length ? ` Not used because policy blocks it: ${blockedNearby.map(routeDescription(input.hospitals, context)).join('; ')}.` : '') +
    (vehicleRules.length ? ` Policy requires a ${vehicleLabel('tc-van')} on ${vehicleRules.map(routeDescription(input.hospitals, context)).join('; ')}, not the courier.` : '');
  let head;
  if (status === 'approved') head = `Plan ${planId}${scope}: ${summary.join('; ')}.${blockedText} It is ${approvedSentence(shown)}`;
  else if (status === 'superseded') head = `Plan ${planId}${scope}: ${summary.join('; ')}.${blockedText} It was approved earlier and then superseded by ${shown.supersededBy}, so it can't be approved again.`;
  else {
    const notYet = saved.unknown ? ' (PharmaGuard could not check whether it is already approved)' : ', not yet approved';
    const earlierText = earlierPlan ? ` ${earlierPlan.message}` : '';
    head = `Proposed plan ${planId}${scope}${notYet}: ${summary.join('; ')}.${blockedText} A pharmacist must approve before anything moves${approval ? ` (${approval.citation})` : ''}.${worseDaySentence(timeline)}${earlierText}`;
  }
  const answer = legs.length
    ? head
    : focus
      ? `No transfer to or from ${focus.name} is needed or possible in the current plan.`
      : 'No hospital is below safety stock, so no transfer is needed.';

  return {
    answer: [answer, ...(policies.warnings ?? []).filter((warning) => !answer.includes(warning))].join(' '),
    status, // 'proposed' | 'approved' | 'superseded'
    planId,
    region: { id: region, state: regionInfo(region)?.state }, // the transfer region (regions.js); stock moves only within it
    approval: shown, // when, channel and records of the saved approval; null while the plan is only proposed
    earlierPlan, // what approving does to a plan already on the incident; null when none or already approved
    drug: input.drug.name,
    legs,
    outcome: plan.outcome,
    timeline, // out-of-stock count per day with the plan and doing nothing; worseOn lists any day the plan is worse
    shortfalls: plan.shortfalls,
    blockedMovesAvoided: blockedNearby,
    vehicleRules, // routes allowed only with another vehicle (PG-CC §3.2), with citations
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
