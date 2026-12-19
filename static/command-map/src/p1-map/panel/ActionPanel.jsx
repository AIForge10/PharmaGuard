// Owner: P1 · 3D map
// The map's own buttons, so a site without Rovo chat still runs the loop: approve the current plan (P2's
// approvePlanForResolver, the same path as Rovo's confirmation card) and open Rovo chat with a prompt. After an
// approval it links the records P4 wrote (JSM incident, Jira tasks, Confluence brief) exactly as returned.
import React, { useState } from 'react';
import { selectPlanId } from '../../store/selectors.js';

export const AGENT = Object.freeze({ type: 'forge', agentKey: 'pharmaguard-agent', agentName: 'PharmaGuard' });
export const ROVO_PROMPT = 'Which hospital runs out next?';

// The links in an approval's `records` (recordApprovedPlan's shape); brief is null on a Jira-only install.
export function recordLinks(records) {
  if (!records || records.status !== 'written') return [];
  const links = [];
  if (records.incident?.url) links.push({ key: records.incident.key, url: records.incident.url, label: `Incident ${records.incident.key}` });
  for (const t of records.tasks ?? []) {
    if (t?.url) links.push({ key: t.key, url: t.url, label: `Task ${t.key}${t.from && t.to ? ` (${t.from} → ${t.to})` : ''}` });
  }
  if (records.brief?.url) links.push({ key: 'brief', url: records.brief.url, label: 'Confluence incident brief' });
  return links;
}

async function openRovo() {
  const { rovo } = await import('@forge/bridge');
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

export default function ActionPanel({ store, api, open = openRovo }) {
  const state = store((s) => s);
  const planId = selectPlanId(state);
  const [phase, setPhase] = useState('idle'); // idle | approving | approved | error
  const [message, setMessage] = useState(null);
  const [links, setLinks] = useState([]);

  async function approve() {
    if (!planId || phase === 'approving' || phase === 'approved') return;
    setPhase('approving');
    const r = await api.approvePlan(planId);
    if (r?.approved) {
      setPhase('approved');
      setMessage(r.answer ?? `Approved ${planId}.`);
      setLinks(recordLinks(r.records));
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
      setMessage(`Rovo chat could not open here: ${err?.message ?? err}`);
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
        disabled={!planId || phase === 'approving' || phase === 'approved'}
      >
        {phase === 'approving' ? 'Approving…' : phase === 'approved' ? `Approved ${planId}` : `Approve ${planId ?? 'plan'}`}
      </button>
      <button type="button" data-testid="pg-ask-rovo" className="pg-button" onClick={askRovo} disabled={api.mode !== 'live'}>
        Ask Rovo
      </button>
      {message && (
        <p data-testid="pg-approve-result" className={`pg-action-result pg-action-${phase}`} role="status">
          {message}
        </p>
      )}
      {links.length > 0 && (
        <ul data-testid="pg-record-links" className="pg-record-links">
          {links.map((l) => (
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
