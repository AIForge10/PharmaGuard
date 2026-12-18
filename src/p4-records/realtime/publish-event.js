// Owner: P4 · Records and launch
// Publishes each agent event to the open map over Forge Realtime and appends it to the shared event log.
//
//   publishAgentEvent({ actor, kind, subject, drugId?, planId?, detail?, source? })
//     -> { ok, event, logged, published, errors }   (never throws)
//
// The feed is best effort: a Realtime or storage failure must never break the action that produced the event (a Rovo
// answer, an approval, a Jira write). So publishing waits at most PUBLISH_TIMEOUT_MS, swallows every error, and reports
// what happened instead.
//
// Channel: a *global* channel, because events come from Rovo actions and MCP tools, which have no page context
// (publish() only works from functions the frontend invokes). Anyone with access to the app who knows the channel
// name can subscribe, so events carry only synthetic network data, plan IDs and Jira keys: never an accountId, an
// email address or policy text beyond what the agent already shows the user.
import { makeEventLog, forgeEventStore } from '../../shared/event-log.js';

export const AGENT_EVENTS_CHANNEL = 'pharmaguard-agent-events';
export const PUBLISH_TIMEOUT_MS = 2000;
export const SUBJECT_MAX = 280;

const ACTORS = ['scout', 'verifier', 'optimizer', 'coordinator', 'pharmacist', 'system'];
const KINDS = ['shortage.detected', 'shortage.refreshed', 'policy.checked', 'plan.proposed', 'plan.approved', 'records.written', 'stock.updated', 'info'];

const clip = (text, max = SUBJECT_MAX) => {
  const s = String(text ?? '').replace(/\s+/g, ' ').trim();
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
};

/** Fills in id and time and checks actor and kind against agent-event.schema.json. Throws on an invalid event. */
export function normalizeEvent(partial, { now = () => new Date().toISOString(), newId = () => crypto.randomUUID() } = {}) {
  if (!ACTORS.includes(partial?.actor)) throw new Error(`Unknown agent event actor: ${partial?.actor}`);
  if (!KINDS.includes(partial?.kind)) throw new Error(`Unknown agent event kind: ${partial?.kind}`);
  const event = {
    id: partial.id ?? newId(),
    at: partial.at ?? now(),
    actor: partial.actor,
    kind: partial.kind,
  };
  if (partial.drugId) event.drugId = String(partial.drugId);
  if (partial.planId) event.planId = String(partial.planId);
  if (partial.subject) event.subject = clip(partial.subject);
  if (partial.detail && typeof partial.detail === 'object') event.detail = partial.detail;
  if (partial.source) event.source = String(partial.source);
  return event;
}

async function forgePublishGlobal(channel, payload) {
  const { publishGlobal } = await import('@forge/realtime');
  return publishGlobal(channel, payload);
}

/** Test seam: inject publishGlobal, the event log, the clock and ids. Production uses publishAgentEvent below. */
export function makePublisher({
  publishGlobal = forgePublishGlobal,
  log = makeEventLog(forgeEventStore),
  now,
  newId,
  timeoutMs = PUBLISH_TIMEOUT_MS,
} = {}) {
  return async function publish(partial) {
    let event;
    try {
      event = normalizeEvent(partial, { now, newId });
    } catch (err) {
      return { ok: false, event: null, logged: false, published: false, errors: [err.message] };
    }

    const errors = [];
    const attempt = async (label, fn) => {
      try {
        return await fn();
      } catch (err) {
        errors.push(`${label}: ${err?.message ?? String(err)}`);
        return undefined;
      }
    };
    let timer;
    const timeout = new Promise((resolve) => {
      timer = setTimeout(() => resolve('timeout'), timeoutMs);
    });
    const work = Promise.all([
      attempt('event log', async () => {
        await log.append(event);
        return true;
      }),
      attempt('realtime', async () => {
        const r = await publishGlobal(AGENT_EVENTS_CHANNEL, JSON.stringify(event));
        // eventId is null both on failure and when no page is subscribed; only errors count as a failure.
        if (r?.errors?.length) throw new Error(r.errors.map((e) => e?.message ?? String(e)).join('; '));
        return true;
      }),
    ]);
    const outcome = await Promise.race([work, timeout]);
    clearTimeout(timer);
    if (outcome === 'timeout') {
      return { ok: false, event, logged: false, published: false, errors: [...errors, `timed out after ${timeoutMs} ms`] };
    }
    const [logged = false, published = false] = outcome;
    return { ok: logged && published, event, logged, published, errors };
  };
}

export const publishAgentEvent = makePublisher();

/** Recent events for the live feed when the map opens (resolver function p4.agentEvents). */
export function makeRecentEvents({ log = makeEventLog(forgeEventStore) } = {}) {
  return (limit) => log.recent(limit);
}
