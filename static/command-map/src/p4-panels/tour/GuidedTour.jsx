// Area: Records and launch
// Guided tour of the demo moments. Skip is always visible; Esc skips, ← and → move between steps.
//
// It needs nothing from the map's internals. Each step points at an element by its data-tour attribute (a list: the
// first one on the page wins), which gets a highlight ring. The card itself stays docked in one place (bottom left, or
// along the bottom on a narrow screen) and grows upwards, so Next and Back never move between steps. It sits just above
// the page's safety notice (data-testid="pg-notice"), so that stays readable during the tour.
//
//   data-tour="map"           the 3D canvas wrapper                       (map)
//   data-tour="seed"          Seed demo hospital network button           (records, SeedButton)
//   data-tour="trigger"       Trigger shortage button                     (records, SeedButton)
//   data-tour="do-nothing"    do-nothing slider                           (map)
//   data-tour="approve"       the map's Approve button                    (map)
//   data-tour="feed"          live agent feed                             (records, set by LiveAgentFeed)
//
// Map, in App.jsx:
//   const [touring, setTouring] = useState(shouldStartTour());
//   <button onClick={() => setTouring(true)}>Tour</button>
//   {touring && <GuidedTour onClose={() => setTouring(false)} onStep={(step) => focusCamera(step.focus)} />}
// onStep(step) fires on each step, so the map can move its camera (step.focus: 'network' | 'red' | 'arcs' | null).
import React, { useCallback, useEffect, useLayoutEffect, useState } from 'react';

// Six steps, one per demo moment (it had eleven; two pointed at controls the page doesn't have).
export const TOUR_STEPS = [
  {
    id: 'welcome',
    target: ['map'],
    focus: 'network',
    title: 'The PharmaGuard command map',
    body: 'A synthetic network of hospitals sharing one drug supply, watched by four agents during a shortage. PharmaGuard supports operations only: it never makes clinical decisions, and a pharmacist approves every change.',
  },
  {
    id: 'setup',
    target: ['seed', 'trigger'],
    focus: null,
    title: 'Set up the demo',
    body: 'Seed demo hospital network creates the synthetic hospitals and stock, the policy pages in Confluence and the shortage project in Jira. Trigger shortage then opens the shortage incident from the FDA record.',
  },
  {
    id: 'who-runs-out',
    target: ['do-nothing'],
    focus: 'red',
    title: 'Who runs out first',
    body: 'Each ring shows days of supply; red is below the 3-day safety stock. Drag the timeline to see what happens if nobody acts: Northside General and Riverside Medical Center run out within two days.',
  },
  {
    id: 'plan',
    target: ['map'],
    focus: 'arcs',
    title: 'A plan that follows your policies',
    body: 'The Verifier checks every route against the hospital\'s Confluence policies and cites the section (for example PG-CC §3.2 for room-temperature transit). The Optimizer then plans the whole week in whole cases: every hospital stays stocked for 7 days, and each donor keeps a week of its own. The arcs are the proposed transfers.',
  },
  {
    id: 'approve',
    target: ['approve'],
    focus: 'arcs',
    title: 'A pharmacist approves',
    body: 'Approve here or in Rovo chat behind its confirmation card. Only then does the Coordinator write the Jira tasks, the incident comment and the Confluence brief.',
  },
  {
    id: 'feed',
    target: ['feed'],
    focus: null,
    title: 'Every step, on record',
    body: 'The live agent feed shows each step as it happens, from Rovo chat, MCP clients or this page, with links to the Jira and Confluence records. Click any ring or arc on the map to see where its number came from.',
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

const CARD_W = 360;
const GAP = 12;
export const NARROW = 640;

/** Where the card is docked: bottom left, or across the bottom on a narrow screen, above the footer. Same for every step. */
export function dockCard(viewport, footerHeight = 0) {
  const bottom = GAP + Math.max(0, footerHeight || 0);
  if (viewport.width <= NARROW) return { left: GAP, right: GAP, bottom };
  return { left: GAP, bottom, width: CARD_W };
}

function footerHeight() {
  if (typeof document === 'undefined') return 0;
  return document.querySelector('[data-testid="pg-notice"]')?.getBoundingClientRect().height ?? 0;
}

function findTarget(targets) {
  if (typeof document === 'undefined') return null;
  for (const target of [].concat(targets ?? [])) {
    const el = document.querySelector(`[data-tour="${target}"]`);
    const r = el?.getBoundingClientRect();
    if (r && r.width > 0 && r.height > 0) return { el, rect: r };
  }
  return null;
}

export default function GuidedTour({ steps = TOUR_STEPS, startAt = 0, onClose, onStep }) {
  const [index, setIndex] = useState(Math.min(Math.max(0, startAt), steps.length - 1));
  const [rect, setRect] = useState(null);
  const [viewport, setViewport] = useState({ width: 1024, height: 768 });
  const [footer, setFooter] = useState(0);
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
      setFooter(footerHeight());
      const found = findTarget(step?.target);
      setRect(found ? found.rect : null);
    };
    measure();
    const found = findTarget(step?.target);
    found?.el.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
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
  const dock = dockCard(viewport, footer);

  return (
    <div role="dialog" aria-modal="false" aria-labelledby="pg-tour-title" style={{ position: 'fixed', inset: 0, zIndex: 1000, pointerEvents: 'none' }}>
      {rect && (
        <div
          aria-hidden
          data-testid="pg-tour-highlight"
          style={{
            position: 'fixed',
            left: rect.left - 6,
            top: rect.top - 6,
            width: rect.width + 12,
            height: rect.height + 12,
            borderRadius: 8,
            boxShadow: '0 0 0 3px #2dd4bf, 0 0 0 9999px rgba(2, 6, 23, 0.45)',
            transition: 'all 0.25s ease',
          }}
        />
      )}
      <div
        className="pg-tour-card"
        data-testid="pg-tour-card"
        style={{ position: 'fixed', ...dock, maxWidth: `calc(100vw - ${2 * GAP}px)`, pointerEvents: 'auto' }}
      >
        <div className="pg-tour-top">
          <span className="pg-tour-count">
            Step {index + 1} of {steps.length}
          </span>
          <button type="button" className="pg-button pg-button-small pg-tour-skip" onClick={() => close(false)} aria-label="Skip the tour">
            Skip tour
          </button>
        </div>
        <h3 id="pg-tour-title" className="pg-tour-title">
          {step.title}
        </h3>
        <p className="pg-tour-body">{step.body}</p>
        <div className="pg-tour-actions">
          <button type="button" className="pg-button" onClick={back} disabled={index === 0} data-testid="pg-tour-back">
            Back
          </button>
          <button type="button" className="pg-button pg-button-primary" onClick={next} autoFocus data-testid="pg-tour-next">
            {last ? 'Finish' : 'Next'}
          </button>
        </div>
      </div>
    </div>
  );
}
