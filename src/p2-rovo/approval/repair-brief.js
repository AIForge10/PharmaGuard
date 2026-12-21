// A repair must never fall through to new approval or replay the Jira writers.
import { approvalKey } from '../../shared/storage-keys.js';
import { resolveSite } from '../../p4-records/seed/seed-network.js';
import { requireApproverAccess } from '../../p4-records/permissions.js';
import { findPlanTasks } from '../../p4-records/jira/earlier-plans.js';
import { writeIncidentBrief } from '../../p4-records/confluence/incident-brief.js';
import { issueUrl, siteBaseUrl } from '../../p4-records/site.js';
import { approvalFromJira } from './approval-on-jira.js';
import { currentPlanWithId } from './approve-plan.js';
import { userTimeZone } from './local-time.js';

/**
 * The approval to write a brief for when this installation saved none (#82: the other installation approved it, or
 * this installation's storage was reset). Rebuilt from the current plan with the same ID, so the same legs, and only
 * when the plan's open Jira tasks match those legs one for one. Returns { approval, tasks } in leg order. Read-only.
 */
async function approvalFromCurrentPlan({ client, kv, planId, accountId, planFor }) {
  const current = await planFor(planId);
  if (!current) throw new Error('The saved approval no longer matches the current plan. Refresh the map.');
  const { input, plan, verification, policies, network, region } = current;
  const found = await findPlanTasks({ client, kv, planId, drugId: input.drug.id });
  if (!found || found.tasks.some((t) => t.done) || found.tasks.length !== plan.legs.length) {
    throw new Error('The saved approval no longer matches active Jira tasks.');
  }
  const base = await siteBaseUrl(client);
  const fromJira = approvalFromJira({ planId, found, base, legs: plan.legs });
  const tasks = plan.legs.map((l) => fromJira.records.tasks.find((t) => t.fromName === l.fromName && t.toName === l.toName));
  if (tasks.some((t) => !t) || new Set(tasks.map((t) => t.key)).size !== tasks.length) {
    throw new Error('The saved approval no longer matches active Jira tasks.');
  }
  const rule = verification.requirements.find((r) => r.ruleId === 'TR-5.1');
  const approval = {
    planId,
    status: 'approved',
    drugId: input.drug.id,
    drugName: input.drug.name,
    region,
    legs: plan.legs,
    outcome: plan.outcome,
    approvedBy: null, // Jira's tasks don't say who approved; the brief says "a pharmacist"
    approvedAt: fromJira.approvedAt,
    timeZone: await userTimeZone(client, accountId).catch(() => null),
    channel: null,
    approvalRule: rule ? { citation: rule.citation, quote: rule.quote } : null,
    blockedMovesAvoided: verification.blockedMoves
      .filter((m) => plan.legs.some((l) => l.to === m.to))
      .map(({ from, to, vehicle, vehicleLabel, citation, reason }) => ({ from, to, vehicle, vehicleLabel, citation, reason })),
    vehicleRules: verification.vehicleChanges
      .filter((c) => plan.legs.some((l) => l.to === c.to))
      .map(({ from, to, instead, insteadLabel, vehicle, vehicleLabel, citation, reason }) => ({ from, to, instead, insteadLabel, vehicle, vehicleLabel, citation, reason })),
    planner: plan.planner,
    networkSource: network.summary,
    policySources: policies.sources.map(({ policyId, from, source }) => ({ policyId, from, source })),
    supersedes: null,
  };
  const incident = { key: found.incidentKey, url: issueUrl(base, found.incidentKey) };
  return { approval, incident, tasks, base };
}

export async function repairBrief({ client, kv, accountId, planId, planFor = (id) => currentPlanWithId(id) }) {
  try {
    if (!accountId || !/^TP-[0-9a-f]{8}$/.test(planId)) throw new Error('Sign in and select an approved plan.');
    const key = approvalKey(planId);
    const approval = await kv.get(key);
    const records = approval?.records;
    const seed = await resolveSite({ client, kv });
    await requireApproverAccess({ client, accountId, project: seed.project });
    if (!seed.space) throw new Error('The Confluence policy space is unavailable.');

    if (!approval) {
      // Nothing saved here: rebuild from the current plan and Jira. Writes the Confluence page only, never Jira or
      // this installation's storage; find-transfer then finds the brief by its exact title (approval-on-jira.js).
      const rebuilt = await approvalFromCurrentPlan({ client, kv, planId, accountId, planFor });
      const brief = await writeIncidentBrief({ client, seed, base: rebuilt.base, approval: rebuilt.approval, incident: rebuilt.incident, tasks: rebuilt.tasks });
      return {
        approved: true,
        alreadyApproved: true,
        planId,
        records: { status: 'written', incident: rebuilt.incident, tasks: rebuilt.tasks, brief, message: 'Confluence incident brief available for ' + planId + '.' },
      };
    }

    if (approval.status !== 'approved' || records?.status !== 'written' || !records.tasks?.length) {
      throw new Error('This approval is still being recorded or was replaced. Refresh the map.');
    }
    const found = await findPlanTasks({ client, kv, planId, drugId: approval.drugId });
    if (!found || found.incidentKey !== records.incident.key || !found.tasks.some((t) => !t.done) ||
        found.tasks.length !== records.tasks.length || !records.tasks.every((t) => found.tasks.some((f) => f.key === t.key))) {
      throw new Error('The saved approval no longer matches active Jira tasks.');
    }
    const brief = records.brief ?? await writeIncidentBrief({
      client, seed, base: await siteBaseUrl(client), approval, incident: records.incident, tasks: records.tasks,
    });
    const updated = { ...records, brief, message: 'Confluence incident brief available for ' + planId + '.' };
    if (!records.brief) {
      // Recheck status after the Confluence call, so a concurrent replacement is respected.
      const latest = await kv.get(key);
      if (latest?.status !== 'approved' || latest.approvedAt !== approval.approvedAt) throw new Error('Approval changed. Refresh the map.');
      await kv.set(key, { ...latest, records: updated });
    }
    return { approved: true, alreadyApproved: true, planId, records: updated };
  } catch (error) {
    return { approved: false, error: error.message };
  }
}
