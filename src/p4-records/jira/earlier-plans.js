// Owner: P4 · Records and launch (written with P2 for the approval check)
// One shortage incident must never carry two live plans: confirming both sets of transfer tasks would move stock twice.
// Before a new plan is approved, P2's approve-plan asks findEarlierPlans() what is already on the drug's open incident:
//   - an earlier plan whose tasks are all still open        → superseded: the new approval closes its tasks
//   - an earlier plan with some tasks done and some open    → blocks the approval (stock has partly moved under it)
//   - an earlier plan whose tasks are all done              → finished, nothing to do
//   - open tasks of the plan being approved (approved from the other installation) → blocks the approval
// Jira is the source of truth, not Forge storage, so this works across the Jira and Confluence installations and for
// tasks written before this check existed. Each task is read with GET /issue (not search), so a status a pharmacist
// just changed is seen at once.
import { P4_KEYS } from '../../shared/storage-keys.js';
import { bullets, doc, mention, para, strong, text } from '../adf.js';
import { LABELS } from '../config.js';
import { resolveProject } from '../seed/seed-network.js';
import { errorMessage, expectOk } from '../http.js';
import { formatLocalTime } from '../../p2-rovo/approval/local-time.js';

const PLAN_ID = /TP-[0-9a-f]{8}/;
const PLAN_LABEL = 'plan-tp-';
// Transitions with these names say "not done, cancelled", so they are preferred over a plain "Done".
const CANCEL_NAMES = /won.?t|cancel|declin|reject|obsolete|supersed/i;

/** The drug's incident as saved by ensureShortageIncident (shared project property first, then this installation). */
async function savedIncident({ client, kv, project, drugId }) {
  const res = await client.jira(client.route`/rest/api/3/project/${project.id}/properties/${`pharmaguard.incident.${drugId}`}`);
  if (res.ok && res.data?.value?.key) return res.data.value;
  if (!res.ok && res.status !== 404) throw new Error(`Could not read the shortage incident for ${drugId} (${errorMessage(res)}).`);
  return (await kv.get(P4_KEYS.incident(drugId))) ?? null;
}

/** Plan ID of a transfer task: its plan label, or the "Plan: TP-…" line of its description (labels can be hidden). */
export function planOfTask(fields) {
  const label = (fields?.labels ?? []).find((l) => l.startsWith(PLAN_LABEL));
  if (label) return `TP-${label.slice(PLAN_LABEL.length)}`;
  return JSON.stringify(fields?.description ?? '').match(PLAN_ID)?.[0] ?? null;
}

const isTransferTask = (fields) => (fields?.labels ?? []).includes(LABELS.transfer) || String(fields?.summary ?? '').startsWith('Transfer ');

/** Every transfer task linked to an issue, with its plan and whether it is done. */
async function linkedTransferTasks(client, incidentKey) {
  const res = await client.jira(client.route`/rest/api/3/issue/${incidentKey}?fields=status,issuelinks`);
  if (res.status === 404) return { open: false, tasks: [] };
  const incident = expectOk(res, `Read shortage incident ${incidentKey}`);
  if (incident.fields?.status?.statusCategory?.key === 'done') return { open: false, tasks: [] };
  const keys = [...new Set((incident.fields?.issuelinks ?? []).map((l) => (l.inwardIssue ?? l.outwardIssue)?.key).filter(Boolean))];
  const tasks = await Promise.all(
    keys.map(async (key) => {
      const r = await client.jira(client.route`/rest/api/3/issue/${key}?fields=status,labels,summary,description`);
      if (r.status === 404) return null; // deleted: it can't move stock
      const issue = expectOk(r, `Read ${key}`);
      if (!isTransferTask(issue.fields)) return null;
      return { key, id: String(issue.id), planId: planOfTask(issue.fields), done: issue.fields?.status?.statusCategory?.key === 'done' };
    })
  );
  return { open: true, tasks: tasks.filter(Boolean) };
}

/**
 * What already sits on the drug's open shortage incident, before `planId` is approved.
 * @returns {{ incidentKey: string|null, blocked: string|null, supersede: { planIds: string[], tasks: {key,id,planId}[] } | null }}
 * Throws when Jira can't answer: the caller refuses the approval (never approve without knowing).
 */
export async function findEarlierPlans({ client, kv, drugId, planId }) {
  const project = await resolveProject({ client, kv });
  if (!project?.id) return { incidentKey: null, blocked: null, supersede: null };
  const incident = await savedIncident({ client, kv, project, drugId });
  if (!incident) return { incidentKey: null, blocked: null, supersede: null };
  const { open, tasks } = await linkedTransferTasks(client, incident.key);
  if (!open) return { incidentKey: null, blocked: null, supersede: null };

  const byPlan = new Map();
  for (const t of tasks) {
    const id = t.planId ?? 'an earlier plan';
    if (!byPlan.has(id)) byPlan.set(id, []);
    byPlan.get(id).push(t);
  }

  const sameOpen = (byPlan.get(planId) ?? []).filter((t) => !t.done);
  if (sameOpen.length) {
    return {
      incidentKey: incident.key,
      blocked: `${planId} is already approved on ${incident.key}: its transfer tasks ${keysOf(sameOpen)} are open. Nothing new was approved.`,
      supersede: null,
    };
  }

  const superseded = [];
  for (const [id, list] of byPlan) {
    if (id === planId) continue;
    const done = list.filter((t) => t.done);
    const left = list.filter((t) => !t.done);
    if (!left.length) continue; // finished plan
    if (done.length) {
      return {
        incidentKey: incident.key,
        blocked:
          `${id} on ${incident.key} is partly carried out: ${keysOf(done)} ${done.length === 1 ? 'is' : 'are'} done but ${keysOf(left)} ${left.length === 1 ? 'is' : 'are'} still open. ` +
          `Stock has already moved under that plan, so approving a new one now could move it twice. ` +
          `Finish or close ${keysOf(left)} in Jira, then ask for a new plan.`,
        supersede: null,
      };
    }
    superseded.push({ id, tasks: left });
  }
  if (!superseded.length) return { incidentKey: incident.key, blocked: null, supersede: null };
  return {
    incidentKey: incident.key,
    blocked: null,
    supersede: {
      planIds: superseded.map((s) => s.id).filter((id) => PLAN_ID.test(id)),
      tasks: superseded.flatMap((s) => s.tasks.map(({ key, id, planId: p }) => ({ key, id, planId: p }))),
    },
  };
}

const keysOf = (tasks) => tasks.map((t) => t.key).join(', ');

/** A transition into a "done" status, preferring one that reads as cancelled (Won't Do, Cancel, Declined). */
async function closingTransition(client, key) {
  const res = await client.jira(client.route`/rest/api/3/issue/${key}/transitions`);
  const list = expectOk(res, `Read transitions of ${key}`).transitions ?? [];
  const done = list.filter((t) => t.to?.statusCategory?.key === 'done');
  return done.find((t) => CANCEL_NAMES.test(`${t.name} ${t.to?.name ?? ''}`)) ?? done[0] ?? null;
}

/**
 * Closes one superseded task: a comment saying why and what replaces it, then a transition into a done status.
 * Never throws: returns { key, closed: true } or { key, closed: false, error } so one task can't stop the others.
 */
async function closeTask({ client, task, approval, incidentKey }) {
  try {
    const status = expectOk(await client.jira(client.route`/rest/api/3/issue/${task.key}?fields=status`), `Read ${task.key}`);
    if (status.fields?.status?.statusCategory?.key === 'done') return { key: task.key, closed: true, already: true };
    const by = approval.approvedBy ? [mention(approval.approvedBy)] : [text('a pharmacist')];
    const body = doc(
      para(strong(`Superseded by plan ${approval.planId}`), text(' (approved by '), ...by, text(` at ${formatLocalTime(approval.approvedAt, approval.timeZone)}).`)),
      bullets([
        `Do not move stock for this task. Plan ${task.planId ?? 'shown on this task'} was replaced before any of its transfers were done.`,
        `The new plan's transfer tasks are linked to ${incidentKey}.`,
      ])
    );
    expectOk(await client.jira(client.route`/rest/api/3/issue/${task.key}/comment`, { method: 'POST', body: { body } }), `Comment on ${task.key}`);
    const transition = await closingTransition(client, task.key);
    if (!transition) return { key: task.key, closed: false, error: 'its workflow has no transition to a done status' };
    const res = await client.jira(client.route`/rest/api/3/issue/${task.key}/transitions`, { method: 'POST', body: { transition: { id: transition.id } } });
    if (!res.ok) return { key: task.key, closed: false, error: errorMessage(res) };
    return { key: task.key, closed: true };
  } catch (err) {
    return { key: task.key, closed: false, error: err.message };
  }
}

/**
 * Closes the tasks of the plans `approval.supersedes` names, all at the same time. Safe to re-run: a task already in a
 * done status is left alone. Returns { planIds, closed: [keys], notClosed: [{ key, error }] }.
 */
export async function supersedeEarlierPlans({ client, approval, incidentKey }) {
  const { planIds = [], tasks = [] } = approval.supersedes ?? {};
  const results = await Promise.all(tasks.map((task) => closeTask({ client, task, approval, incidentKey })));
  return {
    planIds,
    closed: results.filter((r) => r.closed).map((r) => r.key),
    notClosed: results.filter((r) => !r.closed).map(({ key, error }) => ({ key, error })),
  };
}
