// Area: Records and launch
// Turns what each agent step returned into live-feed events (agent-event.schema.json), and wraps Forge handlers so they
// publish those events without any change to the handlers themselves.
//
//   withAgentEvent(handler, toEvents)   same arguments, same result; publishes toEvents(result, args) afterwards
//   AGENT_EVENTS.<step>(result)         the events for one step (pure, tested in tests/p4-records/live-feed.test.mjs)
//
// Who emits what:
//   Scout        who-runs-out-next, days-of-supply, fda-shortage-status,  info
//                open-shortage-incident, Trigger shortage                 shortage.detected
//   Verifier     check-policy                                            policy.checked
//   Optimizer    find-transfer                                           plan.proposed
//   Pharmacist   approve-plan (Rovo card or the map's Approve button)     plan.approved
//   Coordinator  the records the records module wrote for the approval                   records.written
//   System       seed finished                                           info
// The data module's scheduled openFDA refresh can add `shortage.refreshed` with one publishAgentEvent call.
import { publishAgentEvent, PUBLISH_TIMEOUT_MS } from './publish-event.js';

const ACTIONS = 'p2-rovo/actions';
const legSummary = (legs = []) => legs.map(({ from, to, units, cases }) => ({ from, to, units, cases }));
const totalUnits = (legs = []) => legs.reduce((n, l) => n + (Number(l.units) || 0), 0);
const failed = (actor, what, result, source) => [{ actor, kind: 'info', subject: `${what}: ${result.error}`, detail: { error: true }, source }];

export const AGENT_EVENTS = {
  whoRunsOutNext(r) {
    const source = `${ACTIONS}/who-runs-out-next`;
    if (r?.error) return failed('scout', 'Could not rank hospitals', r, source);
    const first = r?.ranking?.[0];
    return [
      {
        actor: 'scout',
        kind: 'info',
        subject: r?.answer,
        detail: {
          hospitalsBelowSafetyStock: r?.hospitalsBelowSafetyStock ?? 0,
          first: first ? { hospitalId: first.hospitalId, hospitalName: first.hospitalName, daysOfSupply: first.daysOfSupply, status: first.status } : null,
        },
        source,
      },
    ];
  },

  daysOfSupply(r) {
    const source = `${ACTIONS}/days-of-supply`;
    if (r?.error) return failed('scout', 'Could not read days of supply', r, source);
    const one = (h) => `${h.hospitalName}: ${h.daysOfSupply} days of supply (${h.status})`;
    const subject = Array.isArray(r?.hospitals)
      ? `Days of supply for ${r.hospitals.length} hospitals. Lowest: ${r.hospitals[0] ? one(r.hospitals[0]) : 'none'}.`
      : r?.hospitalName
        ? `${one(r)}.`
        : 'Days of supply checked.';
    return [{ actor: 'scout', kind: 'info', subject, source }];
  },

  checkPolicy(r) {
    const source = `${ACTIONS}/check-policy`;
    if (r?.error) return failed('verifier', 'Policy check failed', r, source);
    const blocked = [...(r?.blockedBy ?? r?.blockedMoves ?? []), ...(r?.vehicleRequired ? [r.vehicleRequired] : r?.vehicleChanges ?? [])];
    return [
      {
        actor: 'verifier',
        kind: 'policy.checked',
        subject: r?.answer,
        detail: {
          allowed: typeof r?.allowed === 'boolean' ? r.allowed : null,
          citations: [...new Set(blocked.map((b) => b.citation).filter(Boolean))],
          policySources: r?.policySources?.summary ?? null,
        },
        source,
      },
    ];
  },

  findTransfer(r) {
    const source = `${ACTIONS}/find-transfer`;
    if (r?.error) return failed('optimizer', 'No plan', r, source);
    if (!r?.planId) return [{ actor: 'optimizer', kind: 'info', subject: r?.answer ?? 'No transfer needed.', source }];
    const legs = legSummary(r.legs);
    // Asking again about a plan that is already approved is not a new proposal.
    if (r.status === 'approved') {
      return [{ actor: 'optimizer', kind: 'info', planId: r.planId, subject: `${r.planId} is already approved: ${legs.length} transfer${legs.length === 1 ? '' : 's'}, ${totalUnits(legs)} units.`, source }];
    }
    return [
      {
        actor: 'optimizer',
        kind: 'plan.proposed',
        planId: r.planId,
        subject: `Proposed ${r.planId}: ${legs.length} transfer${legs.length === 1 ? '' : 's'}, ${totalUnits(legs)} units. Waiting for a pharmacist.`,
        detail: {
          drug: r.drug,
          legs,
          blockedMovesAvoided: (r.blockedMovesAvoided ?? []).map(({ from, to, citation }) => ({ from, to, citation })),
        },
        source,
      },
    ];
  },

  approvePlan(r) {
    const source = `${ACTIONS}/approve-plan`;
    if (!r?.approved) return failed('pharmacist', 'Not approved', { error: r?.error ?? 'unknown reason' }, source);
    const planId = r.planId ?? r.approval?.planId;
    const legs = legSummary(r.legs ?? r.approval?.legs);
    const events = [];
    if (!r.alreadyApproved) {
      events.push({
        actor: 'pharmacist',
        kind: 'plan.approved',
        planId,
        drugId: r.approval?.drugId,
        subject: `Pharmacist approved ${planId}: ${legs.length} transfer${legs.length === 1 ? '' : 's'}, ${totalUnits(legs)} units.`,
        detail: { legs },
        source,
      });
    }
    const rec = r.records;
    if (rec?.status === 'written') {
      events.push({
        actor: 'coordinator',
        kind: 'records.written',
        planId,
        subject: rec.message ?? `Records written on ${rec.incident?.key}.`,
        detail: {
          incident: rec.incident ?? null,
          tasks: (rec.tasks ?? []).map(({ key, url, from, to }) => ({ key, url, from, to })),
          brief: rec.brief ?? null,
        },
        source: 'p4-records/record-approved-plan',
      });
    } else if (rec?.status === 'failed') {
      events.push({ actor: 'coordinator', kind: 'info', planId, subject: rec.message, detail: { error: true }, source: 'p4-records/record-approved-plan' });
    }
    return events;
  },

  /** Rovo action fda-shortage-status: what openFDA lists for the shortage drug (read-only). */
  fdaShortageStatus(r) {
    const source = `${ACTIONS}/fda-shortage-status`;
    if (r?.error) return failed('scout', 'Could not check openFDA', r, source);
    return [
      {
        actor: 'scout',
        kind: 'info',
        subject: r?.answer,
        detail: {
          drug: r?.drug,
          shortageListed: Boolean(r?.shortageListed),
          fda: r?.fda ? { status: r.fda.status, updated: r.fda.updated, url: r.fda.url } : null,
          fdaSource: r?.fdaSource ?? null,
        },
        source,
      },
    ];
  },

  /** Rovo action open-shortage-incident: the records module's trigger with the FDA record, behind Rovo's confirmation card. */
  openShortageIncident(r) {
    const source = `${ACTIONS}/open-shortage-incident`;
    if (r?.error || !r?.incident?.key) return failed('scout', 'Could not open the shortage incident', { error: r?.error ?? 'no incident returned' }, source);
    const inc = r.incident;
    return [
      {
        actor: 'scout',
        kind: 'shortage.detected',
        subject: r.answer,
        detail: {
          incident: { key: inc.key, url: inc.url },
          created: Boolean(inc.created),
          drug: r.drug,
          fda: r.fda ? { status: r.fda.status, updated: r.fda.updated, url: r.fda.url } : null,
        },
        source,
      },
    ];
  },

  /** Records resolver p4.triggerShortage: { ok, incident } or { ok: false, error }. */
  triggerShortage(r) {
    const source = 'p4-records/jsm/trigger-shortage';
    if (!r?.ok) return failed('scout', 'Could not open the shortage incident', r, source);
    const inc = r.incident ?? {};
    return [
      {
        actor: 'scout',
        kind: 'shortage.detected',
        drugId: inc.drugId,
        subject: `${inc.created ? 'Opened' : 'Already open:'} ${inc.key}${inc.summary ? ` ${inc.summary}` : ''}`,
        detail: { incident: { key: inc.key, url: inc.url }, created: Boolean(inc.created) },
        source,
      },
    ];
  },

  /** Records resolver p4.seedDemo: emits once, when the seed reports done. */
  seedDemo(r) {
    if (!r?.ok || !r.done) return [];
    return [{ actor: 'system', kind: 'info', subject: 'Demo hospital network seeded (synthetic data).', source: 'p4-records/seed/seed-network' }];
  },
};

/**
 * Wraps a Forge handler: calls it with the same arguments, returns its result unchanged, then publishes the events
 * for that result. A thrown handler error is re-thrown untouched. Publishing never throws.
 *
 * All events of one call are published at the same time, under one shared cap of timeoutMs, so a slow Realtime or
 * storage adds at most ~2 s to the action, however many events it emits (#38). The order survives through each
 * event's `at` time: event i is stamped 1 ms after event i-1, and the feed and the event log both sort by `at`.
 *
 * One log line per call, for `forge logs` (#39): how long the action took, how long the feed took, and how many events
 * were published; plus a warning for each failure ("realtime: …", "event log: …") or when the cap was hit. The lines
 * carry only the handler name, timings, counts and Forge's error text: never event contents or account IDs.
 */
export const FEED_LOG_PREFIX = '[pharmaguard-feed]';

/** { failed: events not fully published, messages: every error text } from the publishers' settled results. */
function feedFailures(settled) {
  let failed = 0;
  const messages = [];
  for (const s of settled) {
    if (s.status === 'rejected') {
      failed += 1;
      messages.push(s.reason?.message ?? String(s.reason));
    } else if (s.value && typeof s.value === 'object' && s.value.ok === false) {
      failed += 1;
      messages.push(...(s.value.errors?.length ? s.value.errors : ['not published']));
    }
  }
  return { failed, messages };
}

export function withAgentEvent(handler, toEvents, { publish = publishAgentEvent, timeoutMs = PUBLISH_TIMEOUT_MS, now = Date.now, log = console } = {}) {
  const name = handler?.name || 'action';
  return async function instrumented(...args) {
    const started = now();
    const result = await handler(...args);
    const handled = now();
    let events = [];
    try {
      events = toEvents(result, args) ?? [];
    } catch {
      events = [];
    }
    if (events.length === 0) return result;

    const stamped = events.map((e, i) => (e?.at ? e : { ...e, at: new Date(handled + i).toISOString() }));
    let timer;
    const cap = new Promise((resolve) => {
      timer = setTimeout(() => resolve(null), timeoutMs);
    });
    const all = Promise.allSettled(stamped.map((e) => Promise.resolve().then(() => publish(e))));
    const settled = await Promise.race([all, cap]);
    clearTimeout(timer);

    try {
      const tag = `${FEED_LOG_PREFIX} ${name}`;
      const timing = `action ${handled - started} ms, feed ${now() - handled} ms`;
      if (!settled) {
        log.warn(`${tag}: ${timing}; feed gave up after ${timeoutMs} ms, ${stamped.length} event(s) may be missing`);
      } else {
        const { failed, messages } = feedFailures(settled);
        log.log(`${tag}: ${timing}, ${stamped.length - failed}/${stamped.length} event(s) published`);
        for (const m of messages) log.warn(`${tag}: ${m}`);
      }
    } catch {
      // logging never breaks the action
    }
    return result;
  };
}
