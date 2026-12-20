// Owner: P4 · Records and launch
// One Jira task per approved transfer leg, linked to the shortage incident (PG-TR §5.2). The receiving pharmacist
// confirms on the task (PG-TR §5.1) and records vehicle times (PG-CC §4.1); the donating pharmacist records lots and
// expiry dates (PG-TR §4.3).
import { expectOk, errorMessage } from '../http.js';
import { bullets, doc, em, heading, mention, para, strong, text } from '../adf.js';
import { LABELS, PICKUP_HOURS } from '../config.js';
import { issueUrl } from '../site.js';
import { settleAll } from '../settle-all.js';
import { formatLocalTime } from '../../p2-rovo/approval/local-time.js';

const VEHICLE = { 'tc-van': 'temperature-controlled van', 'standard-courier': 'standard courier (no temperature control)' };

export function taskSummary(leg) {
  return `Transfer ${leg.units} bags (${leg.cases} cases): ${leg.fromName} → ${leg.toName}`;
}

/** Pick-up deadline (PG-TR §3.3) and expected arrival, from the approval time. */
export function legTimes(approvedAt, leg) {
  const t0 = new Date(approvedAt).getTime();
  const pickupBy = new Date(t0 + PICKUP_HOURS * 3600e3);
  const arriveBy = new Date(pickupBy.getTime() + leg.transitHours * 3600e3);
  return { pickupBy: pickupBy.toISOString(), arriveBy: arriveBy.toISOString(), dueDate: arriveBy.toISOString().slice(0, 10) };
}

export function taskDescription(approval, leg, incidentKey) {
  const { pickupBy, arriveBy } = legTimes(approval.approvedAt, leg);
  const at = (iso) => formatLocalTime(iso, approval.timeZone);
  const approver = approval.approvedBy ? [mention(approval.approvedBy)] : [text('a pharmacist')];
  return doc(
    para(em('Created by PharmaGuard from an approved plan. Synthetic demo network.')),
    para(strong('Plan: '), text(`${approval.planId} · shortage incident ${incidentKey}`)),
    para(strong('Drug: '), text(approval.drugName)),
    para(strong('Move: '), text(`${leg.units} bags (${leg.cases} cases of 12) from ${leg.fromName} (${leg.from}) to ${leg.toName} (${leg.to})`)),
    para(strong('Route: '), text(`${leg.transitHours} h by ${VEHICLE[leg.vehicle] ?? leg.vehicle}`)),
    para(strong('Pick up by: '), text(`${at(pickupBy)} (PG-TR §3.3) · expected arrival ${at(arriveBy)}`)),
    para(strong('Approved: '), ...approver, text(` via ${approval.channel === 'map' ? 'the PharmaGuard map' : 'Rovo'} at ${at(approval.approvedAt)}`)),
    heading(4, 'Donating pharmacist'),
    bullets([
      'Send only unopened product in its original packaging (PG-TR §4.1).',
      'Do not send product that expires within 30 days (PG-TR §4.2).',
      'Record the lot number and expiry date of every case on this task (PG-TR §4.3).',
    ]),
    heading(4, 'Receiving pharmacist'),
    bullets([
      'Confirm receipt on this task. This is the receiving approval required by PG-TR §5.1.',
      'Record vehicle, departure and arrival times (PG-CC §4.1). Quarantine and note any temperature excursion (PG-CC §3.5).',
    ]),
    para(text(approval.approvalRule ? `${approval.approvalRule.citation}: ${approval.approvalRule.quote}` : 'Pharmacist approval required before stock moves (PG-TR §5.1).'))
  );
}

/**
 * Creates the missing tasks for an approval, all at the same time. Link them with linkTransferTasks.
 * `done` holds tasks saved on an earlier attempt (same index as the leg). A saved task is never created again.
 * `save(tasks)` runs right after each create, before any linking, so a crash can never lead to a second task.
 * Returns the tasks array (one per leg); `save` gets that same array.
 */
export async function createTransferTasks({ client, approval, incident, seed, base, done = [], save = async () => {} }) {
  const tasks = [...done];
  await settleAll(
    approval.legs.map(async (leg, i) => {
      if (tasks[i]) return;
      const fields = {
        project: { key: seed.project.key },
        issuetype: { id: seed.issueTypes.task.id },
        summary: taskSummary(leg),
        description: taskDescription(approval, leg, incident.key),
        duedate: legTimes(approval.approvedAt, leg).dueDate,
        labels: [LABELS.app, LABELS.transfer, `plan-${approval.planId.toLowerCase()}`],
      };
      let res = await client.jira(client.route`/rest/api/3/issue`, { method: 'POST', body: { fields } });
      if (!res.ok && res.status === 400 && (res.data?.errors?.duedate || res.data?.errors?.labels)) {
        delete fields.duedate; // not on every project's create screen
        delete fields.labels;
        res = await client.jira(client.route`/rest/api/3/issue`, { method: 'POST', body: { fields } });
      }
      const issue = expectOk(res, `Create the transfer task ${leg.from} → ${leg.to}`);
      tasks[i] = {
        key: issue.key,
        id: String(issue.id),
        url: issueUrl(base, issue.key),
        from: leg.from,
        to: leg.to,
        fromName: leg.fromName,
        toName: leg.toName,
        units: leg.units,
        linked: false,
      };
      await save(tasks);
    })
  );
  return tasks;
}

/**
 * Links every saved task that isn't linked yet to the incident, all at the same time, and saves after each link.
 * A failed link is recorded on the task (never thrown) and retried on the next run. Changes `tasks` in place.
 */
export async function linkTransferTasks({ client, tasks, incident, save = async () => {} }) {
  await settleAll(
    tasks.map(async (task, i) => {
      if (task.linked) return;
      tasks[i] = await linkToIncident({ client, task, incident });
      await save(tasks);
    })
  );
  return tasks;
}

/** Links a saved task to the incident. Never throws: a failed link is recorded and retried on the next run. */
async function linkToIncident({ client, task, incident }) {
  try {
    const res = await client.jira(client.route`/rest/api/3/issueLink`, {
      method: 'POST',
      body: { type: { name: 'Relates' }, inwardIssue: { key: task.key }, outwardIssue: { key: incident.key } },
    });
    if (res.ok) {
      const { linkError, ...rest } = task;
      return { ...rest, linked: true };
    }
    return { ...task, linked: false, linkError: errorMessage(res) };
  } catch (err) {
    return { ...task, linked: false, linkError: err.message };
  }
}

// A task's hospital name; tasks saved before names were recorded take it from the approved legs.
const hospitalName = (approval, task, side) =>
  task[`${side}Name`] ?? approval.legs?.find((l) => l[side] === task[side])?.[`${side}Name`] ?? task[side];

/** Comment on the incident listing the approved plan and its tasks. */
export async function commentOnIncident({ client, approval, incident, tasks, superseded = null }) {
  const replaced = superseded?.planIds?.length
    ? [para(text(`Supersedes ${superseded.planIds.join(', ')}` + (superseded.closed.length ? `: closed ${superseded.closed.join(', ')}, so stock moves only once.` : '.')))]
    : [];
  const body = doc(
    para(strong(`Plan ${approval.planId} approved`), text(' by '), ...(approval.approvedBy ? [mention(approval.approvedBy)] : [text('a pharmacist')]), text(` at ${formatLocalTime(approval.approvedAt, approval.timeZone)}.`)),
    bullets(
      tasks.map((t) => {
        const vehicle = approval.legs?.find((l) => l.from === t.from && l.to === t.to)?.vehicle;
        const by = vehicle ? ` by ${VEHICLE[vehicle] ?? vehicle}` : '';
        return `${t.key}: ${t.units} bags ${hospitalName(approval, t, 'from')} → ${hospitalName(approval, t, 'to')}${by}`;
      }),
    ),
    ...replaced,
    para(text('Receiving pharmacists confirm on each task. Approval is not the same as stock moving.'))
  );
  return expectOk(await client.jira(client.route`/rest/api/3/issue/${incident.key}/comment`, { method: 'POST', body: { body } }), 'Comment on the incident');
}
