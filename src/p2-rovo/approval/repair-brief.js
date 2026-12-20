// A repair must never fall through to new approval or replay the Jira writers.
import { approvalKey } from '../../shared/storage-keys.js';
import { resolveSite } from '../../p4-records/seed/seed-network.js';
import { requireApproverAccess } from '../../p4-records/permissions.js';
import { findPlanTasks } from '../../p4-records/jira/earlier-plans.js';
import { writeIncidentBrief } from '../../p4-records/confluence/incident-brief.js';
import { siteBaseUrl } from '../../p4-records/site.js';

export async function repairBrief({ client, kv, accountId, planId }) {
  try {
    if (!accountId || !/^TP-[0-9a-f]{8}$/.test(planId)) throw new Error('Sign in and select an approved plan.');
    const key = approvalKey(planId);
    const approval = await kv.get(key);
    const records = approval?.records;
    if (approval?.status !== 'approved' || records?.status !== 'written' || !records.tasks?.length) {
      throw new Error('Use the installation that recorded this approval.');
    }
    const seed = await resolveSite({ client, kv });
    await requireApproverAccess({ client, accountId, project: seed.project });
    if (!seed.space) throw new Error('The Confluence policy space is unavailable.');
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
