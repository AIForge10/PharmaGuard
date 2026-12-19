// Owner: P4 · Records and launch
// Guided tour of the demo moments. Skip is always visible; Esc skips, ← and → move between steps.
//
// It needs nothing from the map's internals. Each step points at an element by its data-tour attribute; P1 adds those
// to the map's controls (list below). A step whose element isn't on the page yet shows as a centred card instead, so
// the tour works before every control exists and never blocks the page.
//
//   data-tour="map"           the 3D canvas wrapper                       (P1)
//   data-tour="seed"          Seed demo hospital network button           (P4, SeedButton wrapper)
//   data-tour="trigger"       Trigger shortage button                     (P4, SeedButton wrapper)
//   data-tour="do-nothing"    do-nothing slider                           (P1)
//   data-tour="feed"          live agent feed                             (P4, set by LiveAgentFeed)
//   data-tour="approve"       the map's Approve button                    (P1)
//   data-tour="xray"          X-ray panel or its toggle                   (P3)
//   data-tour="time-machine"  Time Machine slider                         (P1)
//
// P1, in App.jsx:
//   const [touring, setTouring] = useState(shouldStartTour());
//   <button onClick={() => setTouring(true)}>Tour</button>
//   {touring && <GuidedTour onClose={() => setTouring(false)} onStep={(step) => focusCamera(step.focus)} />}
// onStep(step) fires on each step, so the map can move its camera (step.focus: 'network' | 'red' | 'arcs' | null).
import React, { useCallback, useEffect, useLayoutEffect, useState } from 'react';

export const TOUR_STEPS = [
  {
    id: 'welcome',
    target: 'map',
    focus: 'network',
    title: 'The PharmaGuard command map',
    body: 'A synthetic network of hospitals sharing one drug supply. Four agents watch it during a shortage. PharmaGuard supports operations only: it never makes clinical decisions, and a pharmacist approves every change.',
  },
  {
    id: 'seed',
    target: 'seed',
    focus: null,
    title: 'Seed the demo network',
    body: 'One click creates the synthetic hospitals and stock, a Confluence space with the hospital policies, and a Jira Service Management project for shortage incidents.',
  },
  {
    id: 'shortage',
    target: 'trigger',
    focus: null,
    title: 'A shortage arrives',
    body: 'The Scout matches an FDA drug shortage record to the formulary and opens a shortage incident in Jira Service Management.',
  },
  {
    id: 'rings',
    target: 'map',
    focus: 'red',
    title: 'Who runs out first',
    body: 'Each ring shows days of supply. Red means below the 3-day safety stock. Northside General and Riverside Medical Center are red.',
  },
  {
    id: 'do-nothing',
    target: 'do-nothing',
    focus: 'red',
    title: 'What if nobody acts?',
    body: 'Drag the do-nothing slider to see the days of supply fall over time without any transfers.',
  },
  {
    id: 'policy',
    target: 'feed',
    focus: null,
    title: 'The Verifier reads your policies',
    body: 'Hospital policy lives in Confluence. The Verifier cites the section behind every rule it applies. Hillcrest Regional → Riverside Medical Center is a 4-hour courier trip, too long for room-temperature stock under PG-CC §3.2, so that route must use a temperature-controlled van.',
  },
  {
    id: 'plan',
    target: 'map',
    focus: 'arcs',
    title: 'A transfer plan, computed, not guessed',
    body: 'The Optimizer solves a linear program: whole cases only, no donor below its safety stock, no blocked route. The arcs show each proposed transfer.',
  },
  {
    id: 'approve',
    target: 'approve',
    focus: 'arcs',
    title: 'A pharmacist approves',
    body: 'Approve in Rovo chat behind its confirmation card, or with the Approve button here. Only then does the Coordinator write the Jira tasks, the incident comment and the Confluence brief.',
  },
  {
    id: 'feed',
    target: 'feed',
    focus: null,
    title: 'Every step, live',
    body: 'The live feed shows each agent step as it happens, from Rovo chat, MCP clients or this page, with links to the Jira and Confluence records.',
  },
  {
    id: 'xray',
    target: 'xray',
    focus: null,
    title: 'X-ray: where every number came from',
    body: 'Open the X-ray to trace any number back to its source: the solver inputs, the Confluence page and section, or the FDA record.',
  },
  {
    id: 'time-machine',
    target: 'time-machine',
    focus: 'network',
    title: 'Time Machine',
    body: 'Replay a past shortage from archived FDA history and watch how the network would have held up.',
  },
];

const SEEN_KEY = 'pharmaguard.tourSeen';

/** True the first time this browser opens the map. Storage may be blocked in the iframe; then show the tour. */
export function shouldStartTour() {
  try {
    return window.localStorage.getItem(SEEN_KEY) !== '1';
  } catch {
    return true;
  }
}

function markSeen() {
  try {
    window.localStorage.setItem(SEEN_KEY, '1');
  } catch {
    // Storage blocked: the tour may show again next time, which is harmless.
  }
}

const CARD_W = 340;
const GAP = 12;

/** Where the card goes for a target rectangle: below it, else above it, else centred. */
export function placeCard(rect, viewport, cardHeight = 200) {
  const center = { left: Math.max(GAP, (viewport.width - CARD_W) / 2), top: Math.max(GAP, (viewport.height - cardHeight) / 2) };
  if (!rect) return center;
  const left = Math.min(Math.max(GAP, rect.left), Math.max(GAP, viewport.width - CARD_W - GAP));
  if (rect.bottom + GAP + cardHeight <= viewport.height) return { left, top: rect.bottom + GAP };
  if (rect.top - GAP - cardHeight >= 0) return { left, top: rect.top - GAP - cardHeight };
  return center;
}

function findTarget(target) {
  if (!target || typeof document === 'undefined') return null;
  const el = document.querySelector(`[data-tour="${target}"]`);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 ? { el, rect: r } : null;
}

export default function GuidedTour({ steps = TOUR_STEPS, startAt = 0, onClose, onStep }) {
  const [index, setIndex] = useState(Math.min(Math.max(0, startAt), steps.length - 1));
  const [rect, setRect] = useState(null);
  const [viewport, setViewport] = useState({ width: 1024, height: 768 });
  const step = steps[index];
  const last = index === steps.length - 1;

  const close = useCallback(
    (completed) => {
      markSeen();
      onClose?.({ completed, stepId: step?.id });
    },
    [onClose, step],
  );
  const next = useCallback(() => (last ? close(true) : setIndex((i) => i + 1)), [last, close]);
  const back = useCallback(() => setIndex((i) => Math.max(0, i - 1)), []);

  useEffect(() => {
    if (step) onStep?.(step);
  }, [step, onStep]);

  // Measure the target; re-measure on resize, scroll, and briefly after each step while the map moves the camera.
  useLayoutEffect(() => {
    const measure = () => {
      setViewport({ width: window.innerWidth, height: window.innerHeight });
      const found = findTarget(step?.target);
      setRect(found ? found.rect : null);
    };
    measure();
    const found = findTarget(step?.target);
    found?.el.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
    const timers = [150, 500, 1000].map((ms) => setTimeout(measure, ms));
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => {
      timers.forEach(clearTimeout);
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [step]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') close(false);
      else if (e.key === 'ArrowRight') next();
      else if (e.key === 'ArrowLeft') back();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [close, next, back]);

  if (!step) return null;
  const pos = placeCard(rect, viewport);

  return (
    <div role="dialog" aria-modal="false" aria-labelledby="pg-tour-title" style={{ position: 'fixed', inset: 0, zIndex: 1000, pointerEvents: 'none' }}>
      {rect && (
        <div
          aria-hidden
          style={{
            position: 'fixed',
            left: rect.left - 6,
            top: rect.top - 6,
            width: rect.width + 12,
            height: rect.height + 12,
            borderRadius: 8,
            boxShadow: '0 0 0 3px #0C66E4, 0 0 0 9999px rgba(9, 30, 66, 0.35)',
            transition: 'all 0.25s ease',
          }}
        />
      )}
      <div
        style={{
          position: 'fixed',
          left: pos.left,
          top: pos.top,
          width: CARD_W,
          maxWidth: `calc(100vw - ${2 * GAP}px)`,
          background: '#FFFFFF',
          color: '#172B4D',
          borderRadius: 8,
          boxShadow: '0 8px 24px rgba(9, 30, 66, 0.3)',
          padding: 16,
          pointerEvents: 'auto',
          transition: 'top 0.25s ease, left 0.25s ease',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', marginBottom: 6 }}>
          <span style={{ fontSize: 12, opacity: 0.7 }}>
            Step {index + 1} of {steps.length}
          </span>
          <button onClick={() => close(false)} style={{ marginLeft: 'auto' }} aria-label="Skip the tour">
            Skip tour
          </button>
        </div>
        <h3 id="pg-tour-title" style={{ margin: '0 0 6px', fontSize: 16 }}>
          {step.title}
        </h3>
        <p style={{ margin: 0, fontSize: 14, lineHeight: 1.45 }}>{step.body}</p>
        <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
          <button onClick={back} disabled={index === 0}>
            Back
          </button>
          <button onClick={next} style={{ marginLeft: 'auto', fontWeight: 600 }} autoFocus>
            {last ? 'Finish' : 'Next'}
          </button>
        </div>
      </div>
    </div>
  );
}
