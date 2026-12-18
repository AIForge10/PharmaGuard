// Owner: P4 · Records and launch
// The Ops Coordinator's writers: P2's approve-plan calls recordApprovedPlan(approval) once, after the approval is saved
// (src/p2-rovo/approval/README.md). It writes, in order, and saves progress after each record so a retry never
// duplicates anything:
//   0. checks the approver may create, link and comment on issues in the shortage project
//   1. the JSM shortage incident for the drug (reuses the open one)
//   2. one Jira task per leg, linked to the incident
//   3. a comment on the incident listing the plan and tasks
//   4. the Confluence incident brief
// Returns { status: 'written', incident: { key, url }, tasks: [{ key, url, from, to }], brief: { id, url } | null, message }.
// brief is null when PharmaGuard can't reach Confluence on the site.
import { P4_KEYS } from '../shared/storage-keys.js';
import { ensureShortageIncident } from './jsm/shortage-incident.js';
import { commentOnIncident, createTransferTasks } from './jira/transfer-tasks.js';
import { writeIncidentBrief } from './confluence/incident-brief.js';
import { resolveSite } from './seed/seed-network.js';
import { issueUrl, siteBaseUrl } from './site.js';
import { requireApproverAccess } from './permissions.js';

export function makeRecordApprovedPlan({ client, kv }) {
  return async function recordApprovedPlan(approval) {
    if (!approval?.planId || !Array.isArray(approval.legs) || approval.legs.length === 0) {
      throw new Error('recordApprovedPlan needs an approval with a planId and at least one leg.');
    }
    // This installation's seed state, or what the seed created on the site (the other installation has its own storage).
    const seed = await resolveSite({ client, kv });
    // Writes below run as the app, so check the approver's own Jira access first (fails closed).
    await requireApproverAccess({ client, accountId: approval.approvedBy, project: seed.project });

    const key = P4_KEYS.records(approval.planId);
    const progress = (await kv.get(key)) ?? { planId: approval.planId, tasks: [] };
    const save = () => kv.set(key, progress);
    const base = await siteBaseUrl(client);

    if (!progress.incident) {
      const inc = await ensureShortageIncident({
        client,
        kv,
        shortage: { drugId: approval.drugId, source: 'approval' },
        site: seed,
      });
      progress.incident = { key: inc.key, id: inc.id };
      await save();
    }
    const incident = { ...progress.incident, url: issueUrl(base, progress.incident.key) };

    progress.tasks = await createTransferTasks({
      client,
      approval,
      incident,
      seed,
      base,
      done: progress.tasks,
      save: async (tasks) => {
        progress.tasks = tasks;
        await save();
      },
    });

    if (!progress.commented) {
      await commentOnIncident({ client, approval, incident, tasks: progress.tasks });
      progress.commented = true;
      await save();
    }

    // No Confluence for PharmaGuard on this site (e.g. a Jira-only Marketplace install): skip the brief, say so.
    if (!progress.brief && seed.space) {
      progress.brief = await writeIncidentBrief({ client, seed, base, approval, incident, tasks: progress.tasks });
      await save();
    }

    const unlinked = progress.tasks.filter((t) => !t.linked).map((t) => t.key);
    const taskKeys = progress.tasks.map((t) => t.key).join(', ');
    return {
      status: 'written',
      incident: { key: incident.key, url: incident.url },
      tasks: progress.tasks.map(({ key: k, url, from, to }) => ({ key: k, url, from, to })),
      brief: progress.brief ? { id: progress.brief.id, url: progress.brief.url } : null,
      message:
        `Recorded on incident ${incident.key}: transfer tasks ${taskKeys}` +
        (progress.brief
          ? ' and a Confluence incident brief.'
          : '. No Confluence incident brief: the Confluence policy space is unavailable to PharmaGuard.') +
        (unlinked.length ? ` Could not link ${unlinked.join(', ')} to the incident; link them by hand.` : ''),
    };
  };
}
