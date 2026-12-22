// Area: Records and launch
// The Ops Coordinator's writers: the Rovo agent's approve-plan calls recordApprovedPlan(approval) once, after the approval is saved
// (src/p2-rovo/approval/README.md). It saves progress after each record so a retry never duplicates anything:
//   0. checks the approver may create, link and comment on issues in the shortage project
//   1. the JSM shortage incident for the drug (reuses the open one)
//   2. if the approval supersedes an earlier plan (approval.supersedes, from findEarlierPlans), closes that plan's open
//      tasks with an internal comment and checks they stayed closed, so stock never moves under two plans
//      (jira/earlier-plans.js)
//   3. one Jira task per leg (created at the same time)
//   4. at the same time: links each task to the incident, a comment on the incident listing the plan and tasks, the
//      Confluence incident brief, and a "superseded" banner on the earlier plan's brief
// Rovo actions should finish in about 10 s, so steps that don't depend on each other run together (issue #64). Each
// step's time goes to the log as one "[pharmaguard-records]" line.
// Returns { status: 'written', incident: { key, url }, tasks: [{ key, url, from, to, fromName, toName }],
//           brief: { id, url } | null, superseded: { planIds, closed, notClosed } | null, message }.
// brief is null when PharmaGuard can't reach Confluence on the site.
import { P4_KEYS } from '../shared/storage-keys.js';
import { ensureShortageIncident } from './jsm/shortage-incident.js';
import { commentOnIncident, createTransferTasks, linkTransferTasks } from './jira/transfer-tasks.js';
import { markBriefSuperseded, writeIncidentBrief } from './confluence/incident-brief.js';
import { supersedeEarlierPlans } from './jira/earlier-plans.js';
import { resolveSite } from './seed/seed-network.js';
import { issueUrl, siteBaseUrl } from './site.js';
import { requireApproverAccess } from './permissions.js';
import { settleAll } from './settle-all.js';

export const RECORDS_LOG_PREFIX = '[pharmaguard-records]';

/** Saves run one at a time, in call order, each writing `progress` as it is then. The last save holds everything. */
function saveQueue(write) {
  let last = Promise.resolve();
  return () => {
    last = last.catch(() => {}).then(write);
    return last;
  };
}

export function makeRecordApprovedPlan({ client, kv, now = Date.now, log = console, sleep }) {
  return async function recordApprovedPlan(approval) {
    if (!approval?.planId || !Array.isArray(approval.legs) || approval.legs.length === 0) {
      throw new Error('recordApprovedPlan needs an approval with a planId and at least one leg.');
    }
    const timings = [];
    let mark = now();
    const lap = (name) => {
      const t = now();
      timings.push(`${name} ${t - mark} ms`);
      mark = t;
    };
    try {
      return await write(approval, lap);
    } finally {
      try {
        log.log(`${RECORDS_LOG_PREFIX} ${approval.planId}: ${timings.join(', ') || 'stopped before the first step'}`);
      } catch {
        // logging never changes the result
      }
    }
  };

  async function write(approval, lap) {
    const key = P4_KEYS.records(approval.planId);
    // These reads don't depend on each other. The seed state is this installation's, or what the seed created on the
    // site (the other installation has its own storage).
    const [seed, saved, base] = await settleAll([resolveSite({ client, kv }), kv.get(key), siteBaseUrl(client)]);
    // Writes below run as the app, so check the approver's own Jira access first (fails closed).
    await requireApproverAccess({ client, accountId: approval.approvedBy, project: seed.project });
    lap('site and access');

    const progress = saved ?? { planId: approval.planId, tasks: [] };
    const save = saveQueue(() => kv.set(key, progress));

    if (!progress.incident) {
      const inc = await ensureShortageIncident({
        client,
        kv,
        shortage: { drugId: approval.drugId, source: 'approval' },
        site: seed,
        base,
      });
      progress.incident = { key: inc.key, id: inc.id };
      await save();
    }
    const incident = { ...progress.incident, url: issueUrl(base, progress.incident.key) };
    lap('incident');

    // Before the new tasks exist, so the old plan's tasks are closed first.
    if (approval.supersedes?.tasks?.length && !progress.superseded) {
      progress.superseded = await supersedeEarlierPlans({ client, approval, incidentKey: incident.key, sleep });
      await save();
      lap(`closed ${progress.superseded.closed.length} superseded task(s)`);
    }

    progress.tasks = await createTransferTasks({
      client,
      approval,
      incident,
      seed,
      base,
      done: progress.tasks,
      save: (tasks) => {
        progress.tasks = tasks;
        return save();
      },
    });
    lap(`${approval.legs.length} task(s)`);

    // The comment and the brief list the tasks, so they wait for them, but not for the links.
    const steps = [linkTransferTasks({ client, tasks: progress.tasks, incident, save })];
    if (!progress.commented) {
      steps.push(
        commentOnIncident({ client, approval, incident, tasks: progress.tasks, superseded: progress.superseded }).then(() => {
          progress.commented = true;
          return save();
        })
      );
    }
    // No Confluence for PharmaGuard on this site (e.g. a Jira-only Marketplace install): skip the brief, say so.
    if (!progress.brief && seed.space) {
      steps.push(
        writeIncidentBrief({ client, seed, base, approval, incident, tasks: progress.tasks }).then((brief) => {
          progress.brief = brief;
          return save();
        })
      );
    }
    // The earlier plan's brief gets a "superseded" banner. Best effort: the closed tasks are what stop stock moving.
    if (progress.superseded?.planIds?.length && seed.space && !progress.oldBriefsMarked) {
      steps.push(
        Promise.all(progress.superseded.planIds.map((planId) => markBriefSuperseded({ client, seed, approval, incident, planId })))
          .then(() => {
            progress.oldBriefsMarked = true;
            return save();
          })
          .catch(() => {})
      );
    }
    await settleAll(steps);
    lap('links, comment and brief');

    const unlinked = progress.tasks.filter((t) => !t.linked).map((t) => t.key);
    const taskKeys = progress.tasks.map((t) => t.key).join(', ');
    // Tasks saved before names were recorded fall back to the matching approved leg, so the map shows names
    // straight after Approve instead of hospital IDs until its next reload.
    const legName = (task, side) => task[`${side}Name`] ?? approval.legs?.find((l) => l[side] === task[side])?.[`${side}Name`];
    const tasks = progress.tasks.map((task) => ({
      key: task.key,
      url: task.url,
      from: task.from,
      to: task.to,
      fromName: legName(task, 'from'),
      toName: legName(task, 'to'),
    }));
    const sup = progress.superseded ?? null;
    return {
      status: 'written',
      incident: { key: incident.key, url: incident.url },
      tasks,
      brief: progress.brief ? { id: progress.brief.id, url: progress.brief.url } : null,
      superseded: sup,
      message:
        `Recorded on incident ${incident.key}: transfer tasks ${taskKeys}` +
        (progress.brief
          ? ' and a Confluence incident brief.'
          : '. No Confluence incident brief: the Confluence policy space is unavailable to PharmaGuard.') +
        (sup ? supersededMessage(sup) : '') +
        (unlinked.length ? ` Could not link ${unlinked.join(', ')} to the incident; link them by hand.` : ''),
    };
  }
}

function supersededMessage({ planIds, closed, notClosed }) {
  const plans = planIds.length ? planIds.join(', ') : 'the earlier plan';
  let m = closed.length ? ` Superseded ${plans}: closed its transfer tasks ${closed.join(', ')}.` : ` Superseded ${plans}.`;
  if (notClosed.length) {
    m += ` Could not close ${notClosed.map((t) => t.key).join(', ')} (${notClosed[0].error}); close ${notClosed.length === 1 ? 'it' : 'them'} by hand so no stock moves under the old plan.`;
  }
  return m;
}
