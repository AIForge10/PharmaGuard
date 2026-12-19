// Owner: P4 · Records and launch
// Live agent feed: what the Scout, Verifier, Optimizer, pharmacist and Coordinator just did, newest first.
//
// On open it loads the last events from the shared event log (resolver p4.agentEvents), then listens on Forge
// Realtime for new ones. Rovo chat, outside MCP clients and the map's own buttons all show up here.
//
// P1, in App.jsx:
//   <LiveAgentFeed onEvent={(e) => { if (e.kind === 'plan.proposed') showArcs(e.detail.legs); }} />
// onEvent fires only for events that arrive live (not for the history loaded on open), so the map can animate rings and
// arcs without replaying old moves. Add data-tour="feed" on the wrapper if the tour should point here (it does by default).
import React, { useEffect, useRef, useState } from 'react';
import { invoke } from '@forge/bridge';
import { AGENT_EVENTS_CHANNEL, subscribeAgentEvents } from '../../shared/realtime-client.js';

// Light tints: the map's panel is dark (#0f172a), and each one reads at 4.5:1 or better there.
export const ACTORS = {
  scout: { label: 'Scout', color: '#7dd3fc' },
  verifier: { label: 'Verifier', color: '#c4b5fd' },
  optimizer: { label: 'Optimizer', color: '#6ee7b7' },
  pharmacist: { label: 'Pharmacist', color: '#fdba74' },
  coordinator: { label: 'Coordinator', color: '#5eead4' },
  system: { label: 'System', color: '#cbd5e1' },
};
export const LINK_COLOR = '#7dd3fc'; // same as the record links under Approval
const ERROR_COLOR = '#fca5a5';

const KIND_LABEL = {
  'shortage.detected': 'Shortage',
  'shortage.refreshed': 'FDA refresh',
  'policy.checked': 'Policy check',
  'plan.proposed': 'Plan proposed',
  'plan.approved': 'Approved',
  'records.written': 'Records written',
  'stock.updated': 'Stock',
  info: null,
};

/** Merges events by id, newest first, capped. */
export function mergeEvents(current, incoming, limit) {
  const byId = new Map(current.map((e) => [e.id, e]));
  for (const e of incoming) if (e?.id) byId.set(e.id, e);
  return [...byId.values()].sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, limit);
}

function timeOf(at) {
  const d = new Date(at);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function Links({ event }) {
  const d = event.detail ?? {};
  const links = [];
  if (d.incident?.url) links.push({ href: d.incident.url, text: d.incident.key ?? 'Incident' });
  for (const t of d.tasks ?? []) if (t.url) links.push({ href: t.url, text: t.key });
  if (d.brief?.url) links.push({ href: d.brief.url, text: 'Confluence brief' });
  if (!links.length) return null;
  return (
    <div style={{ marginTop: 4, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
      {links.map((l) => (
        <a key={l.href} href={l.href} target="_blank" rel="noreferrer" style={{ fontSize: 12, color: LINK_COLOR }}>
          {l.text}
        </a>
      ))}
    </div>
  );
}

function EventRow({ event, fresh }) {
  const actor = ACTORS[event.actor] ?? ACTORS.system;
  const kind = KIND_LABEL[event.kind];
  const isError = event.detail?.error === true;
  return (
    <li
      style={{
        padding: '8px 10px',
        borderLeft: `3px solid ${isError ? ERROR_COLOR : actor.color}`,
        background: fresh ? 'rgba(45, 212, 191, 0.12)' : 'transparent',
        transition: 'background 1.5s ease',
        marginBottom: 6,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 6, fontSize: 12 }}>
        <strong style={{ color: actor.color }}>{actor.label}</strong>
        {kind && <span style={{ opacity: 0.8 }}>· {kind}</span>}
        {event.planId && <code style={{ fontSize: 11 }}>{event.planId}</code>}
        <span style={{ marginLeft: 'auto', opacity: 0.6 }}>{timeOf(event.at)}</span>
      </div>
      {event.subject && <div style={{ fontSize: 13, marginTop: 2, lineHeight: 1.35 }}>{event.subject}</div>}
      <Links event={event} />
    </li>
  );
}

// showTitle={false} when the map's side panel already titles the section "Live agent feed" (the status still shows).
export default function LiveAgentFeed({ limit = 20, onEvent, title = 'Live agent feed', showTitle = true }) {
  const [events, setEvents] = useState([]);
  const [status, setStatus] = useState('connecting'); // connecting | live | offline
  const [error, setError] = useState(null);
  const [freshIds, setFreshIds] = useState(() => new Set());
  const onEventRef = useRef(onEvent);
  onEventRef.current = onEvent;

  useEffect(() => {
    let stopped = false;
    let stop = () => {};
    const timers = [];

    (async () => {
      let channel = AGENT_EVENTS_CHANNEL;
      try {
        const r = await invoke('p4.agentEvents', { limit });
        if (r?.channel) channel = r.channel;
        if (r?.ok) {
          if (!stopped) setEvents((cur) => mergeEvents(cur, r.events ?? [], limit));
        } else if (!stopped) {
          setError(`Couldn't load earlier events: ${r?.error ?? 'no response'}`);
        }
      } catch (err) {
        if (!stopped) setError(`Couldn't load earlier events: ${err?.message ?? String(err)}`);
      }
      if (stopped) return;

      stop = await subscribeAgentEvents(
        (event) => {
          if (stopped) return;
          setEvents((cur) => mergeEvents(cur, [event], limit));
          setFreshIds((cur) => new Set(cur).add(event.id));
          timers.push(
            setTimeout(() => {
              setFreshIds((cur) => {
                const next = new Set(cur);
                next.delete(event.id);
                return next;
              });
            }, 4000),
          );
          try {
            onEventRef.current?.(event);
          } catch {
            // A map animation error must not break the feed.
          }
        },
        {
          channel,
          onError: (err) => {
            if (stopped) return;
            setStatus('offline');
            setError(`Live updates are paused: ${err?.message ?? String(err)}`);
          },
        },
      );
      if (stopped) stop();
      else setStatus((s) => (s === 'offline' ? s : 'live'));
    })();

    return () => {
      stopped = true;
      stop();
      timers.forEach(clearTimeout);
    };
  }, [limit]);

  const dot = { connecting: '#fbbf24', live: '#34d399', offline: ERROR_COLOR }[status];
  const statusText = { connecting: 'Connecting…', live: 'Live', offline: 'Offline: showing saved events' }[status];

  return (
    <section data-tour="feed" aria-label={title} style={{ padding: showTitle ? 12 : 0, maxWidth: 420 }}>
      <header style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
        {showTitle && <h3 style={{ margin: 0, fontSize: 14 }}>{title}</h3>}
        <span style={{ marginLeft: 'auto', fontSize: 12, display: 'flex', alignItems: 'center', gap: 4 }}>
          <span aria-hidden style={{ width: 8, height: 8, borderRadius: 4, background: dot, display: 'inline-block' }} />
          {statusText}
        </span>
      </header>
      {events.length === 0 ? (
        <p style={{ fontSize: 13, opacity: 0.75 }}>
          No agent activity yet. Seed the network, trigger the shortage or ask the PharmaGuard agent in Rovo "Which hospital runs out next?".
        </p>
      ) : (
        <ol aria-live="polite" style={{ listStyle: 'none', padding: 0, margin: 0, maxHeight: 420, overflowY: 'auto' }}>
          {events.map((e) => (
            <EventRow key={e.id} event={e} fresh={freshIds.has(e.id)} />
          ))}
        </ol>
      )}
      {error && (
        <p role="status" style={{ fontSize: 12, color: ERROR_COLOR }}>
          {error}
        </p>
      )}
    </section>
  );
}
