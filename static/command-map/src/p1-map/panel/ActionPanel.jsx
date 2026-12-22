// Area: 3D map
// The map's own buttons, so a site without Rovo chat still runs the loop: approve the current plan (the Rovo agent's
// approvePlanForResolver, the same path as Rovo's confirmation card) and open Rovo chat with a prompt. After an
// approval it links the records the records module wrote (JSM incident, Jira tasks, Confluence brief) exactly as returned.
import React, { useEffect, useState } from 'react';
import { selectPlanId } from '../../store/selectors.js';

// The agent's name comes from the same deploy-time variable as the manifest's (npm run deploy: "PharmaGuard Dev").
export const AGENT_NAME = import.meta.env?.VITE_PHARMAGUARD_AGENT_NAME || 'PharmaGuard';
export const AGENT = Object.freeze({ type: 'forge', agentKey: 'pharmaguard-agent', agentName: AGENT_NAME });
export const ROVO_PROMPT = 'Which hospital runs out next?';

// The links in an approval's `records` (recordApprovedPlan's shape); brief is null on a Jira-only install.
export function recordLinks(records) {
  if (!records || records.status !== 'written') return [];
  const links = [];
  if (records.incident?.url) links.push({ key: records.incident.key, url: records.incident.url, label: `Incident ${records.incident.key}` });
  for (const t of records.tasks ?? []) {
    const from = t?.fromName ?? t?.from;
    const to = t?.toName ?? t?.to;
    if (t?.url) links.push({ key: t.key, url: t.url, label: `Task ${t.key}${from && to ? ` (${from} → ${to})` : ''}` });
  }
  if (records.brief?.url) links.push({ key: 'brief', url: records.brief.url, label: 'Confluence incident brief' });
  return links;
}

export const ROVO_OFF_MESSAGE =
  "Rovo is not turned on for this site, so its chat can't open. A site admin can turn it on in Atlassian Administration → AI and Rovo; meanwhile the map works on its own.";

// On a site without Rovo, rovo.open() resolves without opening anything, so check first and say why.
async function openRovo() {
  const { rovo } = await import('@forge/bridge');
  const enabled = typeof rovo.isEnabled === 'function' ? await rovo.isEnabled().catch(() => true) : true;
  if (!enabled) throw new Error(ROVO_OFF_MESSAGE);
  await rovo.open({ ...AGENT, prompt: ROVO_PROMPT });
}

// Inside Jira the page is a sandboxed iframe, so links open through Forge's router (a plain link in mock mode).
function openLink(event, url, mode) {
  if (mode !== 'live') return;
  event.preventDefault();
  import('@forge/bridge')
    .then(({ router }) => router.open(url))
    .catch(() => window.open(url, '_blank', 'noopener'));
}

// An ISO time in the viewer's own time zone, with the zone named, for example "19 Dec 2026, 13:22 GMT+5:30".
export function localTime(iso, timeZone) {
  const d = new Date(iso);
  if (!iso || Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZoneName: 'short', timeZone,
  }).format(d);
}

// What the page already knows when it opens: find-transfer returns the plan's saved approval (Rovo).
export function savedApproval(plan) {
  if (plan?.status !== 'approved' || !plan.approval) return null;
  const records = plan.approval.records;
  const when = plan.approval.approvedAt ? ` on ${localTime(plan.approval.approvedAt)}` : '';
  const finished = records?.status === 'written';
  return {
    finished, // false: the records still need writing, so Approve stays available to finish them
    links: recordLinks(records),
    message: finished
      ? `${plan.planId} was approved${when}. Receiving pharmacists confirm on their Jira tasks.`
      : `${plan.planId} was approved${when}, but its Jira records are not written yet. Approve again to finish them.`,
  };
}

export default function ActionPanel({ store, api, open = openRovo }) {
  const state = store((s) => s);
  const planId = selectPlanId(state);
  const [phase, setPhase] = useState('idle'); // idle | approving | approved | error
  const [message, setMessage] = useState(null);
  const [links, setLinks] = useState([]);
  // Another region's plan: this one's approval says nothing about it.
  useEffect(() => {
    setPhase('idle');
    setMessage(null);
    setLinks([]);
  }, [planId]);
  const saved = phase === 'idle' ? savedApproval(state.plan) : null;
  const done = phase === 'approved' || Boolean(saved?.finished);

  async function approve() {
    if (!planId || phase === 'approving' || done) return;
    setPhase('approving');
    const r = await api.approvePlan(planId);
    if (r?.approved) {
      setPhase('approved');
      setMessage(r.answer ?? `Approved ${planId}.`);
      setLinks(recordLinks(r.records));
      // The approval section, banner and arcs read the plan's status from the store: update it now, not on next load.
      store.setState?.((s) =>
        s.plan?.planId === planId
          ? { plan: { ...s.plan, status: 'approved', approval: { ...(s.plan.approval ?? {}), planId, approvedAt: r.approvedAt ?? r.approval?.approvedAt, records: r.records } } }
          : {}
      );
    } else {
      setPhase('error');
      setMessage(r?.error ?? 'Approval failed.');
    }
  }

  async function askRovo() {
    try {
      await open();
    } catch (err) {
      setPhase('error');
      const text = err?.message ?? String(err);
      setMessage(text === ROVO_OFF_MESSAGE ? text : `Rovo chat could not open here: ${text}`);
    }
  }

  return (
    <section className="pg-actions" aria-label="Plan actions">
      <button
        type="button"
        data-testid="pg-approve"
        data-tour="approve"
        className="pg-button pg-button-primary"
        onClick={approve}
        disabled={!planId || phase === 'approving' || done}
      >
        {phase === 'approving'
          ? 'Approving…'
          : done
            ? `Approved ${planId}`
            : saved
              ? `Finish records for ${planId}`
              : `Approve ${planId ?? 'plan'}`}
      </button>
      <button type="button" data-testid="pg-ask-rovo" className="pg-button" onClick={askRovo} disabled={api.mode !== 'live'}>
        Ask Rovo
      </button>
      {(message ?? saved?.message) && (
        <p data-testid="pg-approve-result" className={`pg-action-result pg-action-${saved ? 'approved' : phase}`} role="status">
          {message ?? saved.message}
        </p>
      )}
      {(saved?.links ?? links).length > 0 && (
        <ul data-testid="pg-record-links" className="pg-record-links">
          {(saved?.links ?? links).map((l) => (
            <li key={l.key}>
              <a href={l.url} target="_blank" rel="noreferrer" onClick={(e) => openLink(e, l.url, api.mode)}>
                {l.label}
              </a>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
