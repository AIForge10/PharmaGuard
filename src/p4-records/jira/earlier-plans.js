// Area: Records and launch (written with Rovo for the approval check)
// One shortage incident must never carry two live plans: confirming both sets of transfer tasks would move stock twice.
// Before a new plan is approved, the Rovo agent's approve-plan asks findEarlierPlans() what is already on the drug's open incident:
//   - an earlier plan whose tasks are all still open        → superseded: the new approval closes its tasks
//   - an earlier plan with some tasks done and some open    → blocks the approval (stock has partly moved under it)
//   - an earlier plan whose tasks are all done              → finished, nothing to do
//   - tasks of the plan being approved (approved from the other installation), open or done → blocks the approval:
//     it is already recorded, so approving it again would write a second set of tasks and move stock twice (#77)
// Jira is the source of truth, not Forge storage, so this works across the Jira and Confluence installations and for
// tasks written before this check existed. Each task is read with GET /issue (not search), so a status a pharmacist
// just changed is seen at once.
import { P4_KEYS } from '../../shared/storage-keys.js';
import { bullets, doc, mention, para, strong, text } from '../adf.js';
import { LABELS } from '../config.js';
import { NOT_SEEDED, resolveProject } from '../seed/seed-network.js';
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

/** Hospital IDs a transfer task moves stock between, from its "Move: … from Name (H4) to Name (H1)" line. */
export function hospitalsOfTask(fields) {
  const move = JSON.stringify(fields?.description ?? '').match(/ from [^"]*?\(([A-Z]{1,3}\d+)\) to [^"]*?\(([A-Z]{1,3}\d+)\)/);
  return move ? [move[1], move[2]] : [];
}

// A task belongs to the plan's region when both its hospitals do. Tasks whose hospitals can't be read stay in scope,
// so a plan is never approved over open work PharmaGuard can't place.
const inRegion = (hospitalIds) => (task) =>
  !hospitalIds?.length || !task.hospitals.length || task.hospitals.every((id) => hospitalIds.includes(id));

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
      const r = await client.jira(client.route`/rest/api/3/issue/${key}?fields=status,labels,summary,description,created`);
      if (r.status === 404) return null; // deleted: it can't move stock
      const issue = expectOk(r, `Read ${key}`);
      if (!isTransferTask(issue.fields)) return null;
      return {
        key,
        id: String(issue.id),
        planId: planOfTask(issue.fields),
        hospitals: hospitalsOfTask(issue.fields),
        done: issue.fields?.status?.statusCategory?.key === 'done',
        summary: issue.fields?.summary ?? '',
        created: issue.fields?.created ?? null,
      };
    })
  );
  return { open: true, tasks: tasks.filter(Boolean) };
}

/**
 * What already sits on the drug's open shortage incident, before `planId` is approved.
 * Shared by findEarlierPlans (the approval gate) and findEarlierPlan (the map's warning).
 */
async function analyzeEarlierPlans({ client, kv, drugId, planId, hospitalIds = null }) {
  const project = await resolveProject({ client, kv });
  if (!project?.id) return null;
  const incident = await savedIncident({ client, kv, project, drugId });
  if (!incident) return null;
  const linked = await linkedTransferTasks(client, incident.key);
  if (!linked.open) return null;
  // One incident per drug carries every region's plans; only the same region's plans can supersede or block.
  const tasks = linked.tasks.filter(inRegion(hospitalIds));

  const byPlan = new Map();
  for (const t of tasks) {
    const id = t.planId ?? 'an earlier plan';
    if (!byPlan.has(id)) byPlan.set(id, []);
    byPlan.get(id).push(t);
  }

  const same = byPlan.get(planId) ?? [];
  const sameOpen = same.filter((t) => !t.done);
  if (sameOpen.length) {
    const message = `${planId} is already approved on ${incident.key}: its transfer tasks ${keysOf(sameOpen)} are open. Nothing new was approved.`;
    return {
      legacy: { incidentKey: incident.key, blocked: message, supersede: null },
      warning: {
        action: 'blocked',
        planIds: PLAN_ID.test(planId) ? [planId] : [],
        openTasks: sameOpen.map((t) => t.key),
        doneTasks: same.filter((t) => t.done).map((t) => t.key),
        message,
      },
    };
  }
  if (same.length) {
    const message =
      `${planId} is already approved and carried out on ${incident.key}: its transfer tasks ${keysOf(same)} are all done. ` +
      `Approving it again would move the same stock twice. If more stock is needed, ask for a new plan with find-transfer.`;
    return {
      legacy: { incidentKey: incident.key, blocked: message, supersede: null },
      warning: {
        action: 'blocked',
        planIds: PLAN_ID.test(planId) ? [planId] : [],
        openTasks: [],
        doneTasks: same.map((t) => t.key),
        message,
      },
    };
  }

  const superseded = [];
  for (const [id, list] of byPlan) {
    if (id === planId) continue;
    const done = list.filter((t) => t.done);
    const left = list.filter((t) => !t.done);
    if (!left.length) continue; // finished plan
    if (done.length) {
      const message =
        `${id} on ${incident.key} is partly carried out: ${keysOf(done)} ${done.length === 1 ? 'is' : 'are'} done but ${keysOf(left)} ${left.length === 1 ? 'is' : 'are'} still open. ` +
        `Stock has already moved under that plan, so approving a new one now could move it twice. ` +
        `Finish or close ${keysOf(left)} in Jira, then ask for a new plan.`;
      return {
        legacy: { incidentKey: incident.key, blocked: message, supersede: null },
        warning: {
          action: 'blocked',
          planIds: PLAN_ID.test(id) ? [id] : [],
          openTasks: left.map((t) => t.key),
          doneTasks: done.map((t) => t.key),
          message,
        },
      };
    }
    superseded.push({ id, tasks: left });
  }
  if (!superseded.length) return { legacy: { incidentKey: incident.key, blocked: null, supersede: null }, warning: null };

  const planIds = superseded.map((s) => s.id).filter((id) => PLAN_ID.test(id));
  const openTasks = superseded.flatMap((s) => s.tasks.map((t) => t.key));
  const named = planIds.length ? planIds.join(', ') : 'an earlier plan';
  const replaced = planIds.length > 1 ? `earlier plans ${named}` : `earlier plan ${named}`;
  const whose = planIds.length > 1 ? 'their' : 'its';
  const message = `Approving this plan replaces ${replaced} on ${incident.key}: ${whose} open transfer tasks ${openTasks.join(', ')} will be closed first so stock moves only once.`;
  return {
    legacy: {
      incidentKey: incident.key,
      blocked: null,
      supersede: {
        planIds,
        tasks: superseded.flatMap((s) => s.tasks.map(({ key, id, planId: p }) => ({ key, id, planId: p }))),
      },
    },
    warning: { action: 'replaces', planIds, openTasks, doneTasks: [], message },
  };
}

/**
 * What already sits on the drug's open shortage incident, before `planId` is approved.
 * @returns {{ incidentKey: string|null, blocked: string|null, supersede: { planIds: string[], tasks: {key,id,planId}[] } | null }}
 * Throws when Jira can't answer: the caller refuses the approval (never approve without knowing).
 */
export async function findEarlierPlans(args) {
  const analysis = await analyzeEarlierPlans(args);
  return analysis ? analysis.legacy : { incidentKey: null, blocked: null, supersede: null };
}

/**
 * A display/staff warning about what approving `planId` does to a plan already on the drug's open shortage incident:
 *   action 'replaces' -> approving supersedes `planIds` (all their tasks are open; they will be closed first)
 *   action 'blocked'  -> approving will be refused: a plan is partly carried out or already has tasks open/done
 * @returns {{ action: 'replaces'|'blocked', planIds: string[], openTasks: string[], doneTasks: string[], message: string } | null}
 *   null when there is no earlier plan to report. Throws when Jira can't answer (an unseeded site has none).
 */
export async function findEarlierPlan(args) {
  let analysis;
  try {
    analysis = await analyzeEarlierPlans(args);
  } catch (err) {
    if (err.message === NOT_SEEDED) return null;
    throw err;
  }
  return analysis?.warning ?? null;
}

const keysOf = (tasks) => tasks.map((t) => t.key).join(', ');

/**
 * The transfer tasks of `planId` on the drug's open shortage incident, as Jira has them. This is how one installation
 * sees an approval made from the other (Jira and Confluence each have their own Forge storage, but the same Jira), so
 * both PharmaGuard agents on a site say the same thing about a plan (#82).
 * @returns {{ incidentKey: string, tasks: {key,summary,created,done}[] } | null} null when the site isn't seeded,
 *   no incident is open, or the plan has no tasks on it. Throws when Jira can't answer.
 */
export async function findPlanTasks({ client, kv, drugId, planId }) {
  let project;
  try {
    project = await resolveProject({ client, kv });
  } catch (err) {
    if (err.message === NOT_SEEDED) return null;
    throw err;
  }
  if (!project?.id) return null;
  const incident = await savedIncident({ client, kv, project, drugId });
  if (!incident) return null;
  const { open, tasks } = await linkedTransferTasks(client, incident.key);
  const same = open ? tasks.filter((t) => t.planId === planId) : [];
  if (!same.length) return null;
  return { incidentKey: incident.key, tasks: same.map(({ key, summary, created, done }) => ({ key, summary, created, done })) };
}

const resolutionName = (value) => (typeof value === 'string' ? value : value?.name ?? null);
const normResolution = (s) => String(s ?? '').toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

/**
 * The resolution to send with a move to done, so a closed task never lands in Done without one. Uses Jira's
 * transition.fields.resolution metadata (from GET transitions?expand=transitions.fields): its default value, a value
 * matching the transition or status name, a cancelled-style value, the first allowed value, or the status name.
 */
export function pickResolution(transition) {
  const field = transition?.fields?.resolution;
  const allowed = Array.isArray(field?.allowedValues) ? field.allowedValues.filter((v) => resolutionName(v)) : [];
  const asResolution = (value) => {
    if (!value) return null;
    const name = resolutionName(value);
    if (name) return { name };
    return value.id !== undefined ? { id: String(value.id) } : null;
  };
  if (field?.defaultValue) {
    const byDefault = allowed.find(
      (v) => (field.defaultValue.id !== undefined && String(v.id) === String(field.defaultValue.id)) || v.name === field.defaultValue.name
    );
    const picked = asResolution(byDefault ?? field.defaultValue);
    if (picked) return picked;
  }
  const names = [transition?.name, transition?.to?.name].filter(Boolean);
  for (const candidate of names) {
    const exact =
      allowed.find((v) => resolutionName(v) === candidate) ??
      allowed.find((v) => normResolution(resolutionName(v)) === normResolution(candidate));
    if (exact) return { name: resolutionName(exact) };
  }
  for (const candidate of names) {
    const norm = normResolution(candidate);
    const loose = allowed.find((v) => {
      const a = normResolution(resolutionName(v));
      return a && norm && ` ${norm} `.includes(` ${a} `);
    });
    if (loose) return { name: resolutionName(loose) };
  }
  const cancel = allowed.find((v) => CANCEL_NAMES.test(resolutionName(v)));
  if (cancel) return { name: resolutionName(cancel) };
  if (allowed.length) return { name: resolutionName(allowed[0]) };
  const fallback = transition?.to?.name || transition?.name;
  return fallback ? { name: fallback } : null;
}

/** A transition into a "done" status, preferring one that reads as cancelled (Won't Do, Cancel, Declined), and its resolution. */
async function closingTransition(client, key) {
  const res = await client.jira(client.route`/rest/api/3/issue/${key}/transitions?expand=transitions.fields`);
  const list = expectOk(res, `Read transitions of ${key}`).transitions ?? [];
  const done = list.filter((t) => t.to?.statusCategory?.key === 'done');
  const transition = done.find((t) => CANCEL_NAMES.test(`${t.name} ${t.to?.name ?? ''}`)) ?? done[0] ?? null;
  return transition ? { transition, resolution: pickResolution(transition) } : null;
}

// JSM shows a comment to customers unless it carries this property, and service projects often have an automation rule
// that reopens a done request when it gets a public comment (#83). The superseded note is for staff only anyway.
export const INTERNAL_COMMENT = [{ key: 'sd.public.comment', value: { internal: true } }];
// How long to wait before checking that closed tasks stayed closed: automation rules run a second or so after the event.
export const SETTLE_MS = 2000;
const defaultSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const isDone = async (client, key) =>
  expectOk(await client.jira(client.route`/rest/api/3/issue/${key}?fields=status`), `Read ${key}`).fields?.status?.statusCategory?.key === 'done';

async function transitionToDone(client, key) {
  const next = await closingTransition(client, key);
  if (!next) return 'its workflow has no transition to a done status';
  const body = { transition: { id: next.transition.id } };
  if (next.resolution) body.fields = { resolution: next.resolution };
  const res = await client.jira(client.route`/rest/api/3/issue/${key}/transitions`, { method: 'POST', body });
  return res.ok ? null : errorMessage(res);
}

/**
 * Closes one superseded task: an internal comment saying why and what replaces it, then a transition into a done status.
 * Never throws: returns { key, closed: true, already? }, { key, transitioned: true } (to be checked) or
 * { key, closed: false, error } so one task can't stop the others.
 */
async function closeTask({ client, task, approval, incidentKey }) {
  try {
    if (await isDone(client, task.key)) return { key: task.key, closed: true, already: true };
    const by = approval.approvedBy ? [mention(approval.approvedBy)] : [text('a pharmacist')];
    const body = doc(
      para(strong(`Superseded by plan ${approval.planId}`), text(' (approved by '), ...by, text(` at ${formatLocalTime(approval.approvedAt, approval.timeZone)}).`)),
      bullets([
        `Do not move stock for this task. Plan ${task.planId ?? 'shown on this task'} was replaced before any of its transfers were done.`,
        `The new plan's transfer tasks are linked to ${incidentKey}.`,
      ])
    );
    const comment = await client.jira(client.route`/rest/api/3/issue/${task.key}/comment`, { method: 'POST', body: { body, properties: INTERNAL_COMMENT } });
    expectOk(comment, `Comment on ${task.key}`);
    const error = await transitionToDone(client, task.key);
    return error ? { key: task.key, closed: false, error } : { key: task.key, transitioned: true };
  } catch (err) {
    return { key: task.key, closed: false, error: err.message };
  }
}

/**
 * A closed task must stay closed: Jira reports "closed" only once it re-reads the task as done. A task an automation
 * rule reopened is closed once more (no new comment, so a comment rule doesn't fire again) and checked again.
 */
async function confirmClosed({ client, key, sleep, settleMs }) {
  try {
    if (await isDone(client, key)) return { key, closed: true };
    const error = await transitionToDone(client, key);
    if (error) return { key, closed: false, error: `it was reopened right after closing and could not be closed again (${error})` };
    await sleep(settleMs);
    if (await isDone(client, key)) return { key, closed: true, reclosed: true };
    return { key, closed: false, error: 'it was reopened right after closing, probably by a Jira automation rule in the project' };
  } catch (err) {
    return { key, closed: false, error: err.message };
  }
}

/**
 * Closes the tasks of the plans `approval.supersedes` names, all at the same time, then checks that they stayed closed.
 * Safe to re-run: a task already in a done status is left alone. Returns { planIds, closed: [keys], notClosed: [{ key, error }] }.
 */
export async function supersedeEarlierPlans({ client, approval, incidentKey, sleep = defaultSleep, settleMs = SETTLE_MS }) {
  const { planIds = [], tasks = [] } = approval.supersedes ?? {};
  let results = await Promise.all(tasks.map((task) => closeTask({ client, task, approval, incidentKey })));
  if (results.some((r) => r.transitioned)) {
    await sleep(settleMs);
    results = await Promise.all(results.map((r) => (r.transitioned ? confirmClosed({ client, key: r.key, sleep, settleMs }) : r)));
  }
  return {
    planIds,
    closed: results.filter((r) => r.closed).map((r) => r.key),
    notClosed: results.filter((r) => !r.closed).map(({ key, error }) => ({ key, error })),
  };
}
