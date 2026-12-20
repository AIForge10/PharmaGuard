// @vitest-environment jsdom
// Owner: P4 · Records and launch (tests run with the map's vitest)
// Guided tour: six steps, docked card whose Next button never moves. Live feed and Demo setup: readable on the dark
// panel, styled buttons, no second safety notice (the page footer has it).
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

const invoke = vi.fn();
vi.mock('@forge/bridge', () => ({ invoke: (...a) => invoke(...a) }));
vi.mock('../../static/command-map/src/shared/realtime-client.js', () => ({
  AGENT_EVENTS_CHANNEL: 'test',
  subscribeAgentEvents: async () => () => {},
}));

const { default: GuidedTour, TOUR_STEPS, dockCard, NARROW } = await import('../../static/command-map/src/p4-panels/tour/GuidedTour.jsx');
const { default: LiveAgentFeed, ACTORS, LINK_COLOR } = await import('../../static/command-map/src/p4-panels/live-feed/LiveAgentFeed.jsx');
const { default: SeedButton } = await import('../../static/command-map/src/p4-panels/seed/SeedButton.jsx');

afterEach(() => {
  cleanup();
  invoke.mockReset();
});

// WCAG contrast of a hex colour on the panel background.
const PANEL = '#0f172a';
function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const contrast = (a, b) => {
  const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};

describe('GuidedTour', () => {
  it('has six steps, each pointing at a control the page has', () => {
    expect(TOUR_STEPS).toHaveLength(6);
    const known = ['map', 'seed', 'trigger', 'do-nothing', 'approve', 'feed'];
    for (const s of TOUR_STEPS) for (const t of s.target) expect(known, s.id).toContain(t);
  });

  it('keeps the card docked in the same place on every step, so Next does not move', () => {
    render(<GuidedTour onClose={() => {}} />);
    const card = screen.getByTestId('pg-tour-card');
    const where = () => ({ left: card.style.left, bottom: card.style.bottom, top: card.style.top, width: card.style.width });
    const first = where();
    expect(first.top).toBe('');
    expect(first.bottom).toBe('12px');
    for (let i = 1; i < TOUR_STEPS.length; i += 1) {
      fireEvent.click(screen.getByTestId('pg-tour-next'));
      expect(screen.getByText(`Step ${i + 1} of ${TOUR_STEPS.length}`)).toBeTruthy();
      expect(where()).toEqual(first);
    }
    expect(screen.getByTestId('pg-tour-next').textContent).toBe('Finish');
  });

  it('docks along the bottom on a narrow screen and bottom left otherwise, above the safety footer', () => {
    expect(dockCard({ width: NARROW, height: 800 })).toEqual({ left: 12, right: 12, bottom: 12 });
    expect(dockCard({ width: 1280, height: 800 })).toMatchObject({ left: 12, bottom: 12 });
    expect(dockCard({ width: 1280, height: 800 }, 33)).toMatchObject({ bottom: 45 });
    expect(dockCard({ width: 390, height: 844 }, 64)).toEqual({ left: 12, right: 12, bottom: 76 });
  });

  it('highlights the first target on the page, falling back to the next one', () => {
    const el = document.createElement('div');
    el.setAttribute('data-tour', 'trigger');
    el.getBoundingClientRect = () => ({ left: 10, top: 20, width: 100, height: 30, right: 110, bottom: 50 });
    el.scrollIntoView = () => {};
    document.body.appendChild(el);
    render(<GuidedTour startAt={1} onClose={() => {}} />);
    expect(screen.getByText('Set up the demo')).toBeTruthy();
    expect(screen.getByTestId('pg-tour-highlight').style.left).toBe('4px');
    el.remove();
  });

  it('uses the app button styles', () => {
    render(<GuidedTour onClose={() => {}} />);
    expect(screen.getByTestId('pg-tour-next').className).toContain('pg-button');
    expect(screen.getByTestId('pg-tour-back').className).toContain('pg-button');
  });
});

describe('LiveAgentFeed', () => {
  it('actor names and links read at 4.5:1 or better on the dark panel', () => {
    for (const [k, a] of Object.entries(ACTORS)) expect(contrast(a.color, PANEL), k).toBeGreaterThanOrEqual(4.5);
    expect(contrast(LINK_COLOR, PANEL)).toBeGreaterThanOrEqual(4.5);
  });

  it('shows record links in the light link colour, without its own title or safety notice inside the panel', async () => {
    invoke.mockResolvedValue({
      ok: true,
      events: [{ id: 'e1', at: '2026-12-19T10:00:00Z', actor: 'coordinator', kind: 'records.written', subject: 'Records written', detail: { incident: { key: 'PGS-1', url: 'https://x/PGS-1' } } }],
    });
    const { container } = render(<LiveAgentFeed showTitle={false} />);
    const link = await screen.findByText('PGS-1');
    expect(link.style.color).toBe('rgb(125, 211, 252)');
    expect(container.querySelector('h3')).toBeNull();
    expect(container.textContent).not.toMatch(/Synthetic hospital network/);
  });
});

describe('SeedButton (Demo setup)', () => {
  it('Seed and Trigger shortage are styled app buttons, and the panel does not repeat the safety notice', async () => {
    invoke.mockImplementation(async (name) =>
      name === 'p4.seedStatus' ? { ok: true, state: { completed: ['network', 'project', 'issueTypes'] } } : { ok: false, error: 'x' },
    );
    const { container } = render(<SeedButton />);
    const trigger = await screen.findByText('Trigger shortage');
    expect(trigger.className).toContain('pg-button');
    expect(screen.getByText('Seed demo hospital network').className).toContain('pg-button');
    expect(container.textContent).not.toMatch(/Synthetic hospital network/);
  });

  it('offers to update the policy pages when only they are out of date (#85)', async () => {
    invoke.mockImplementation(async (name) =>
      name === 'p4.seedStatus' ? { ok: true, state: { completed: ['network', 'space', 'project', 'issueTypes'] } } : { ok: false, error: 'x' },
    );
    render(<SeedButton />);
    expect((await screen.findByText('Update sample policy pages')).className).toContain('pg-button');
  });

  it('shows an explicit error when "Update sample policy pages" finds Confluence unavailable (#98)', async () => {
    const reason = 'HTTP 403: The app is not installed on this instance';
    const completed = ['network', 'space', 'policyPages', 'project', 'issueTypes'];
    invoke.mockImplementation(async (name) => {
      if (name === 'p4.seedStatus') {
        return { ok: true, state: { completed: ['network', 'space', 'project', 'issueTypes'], confluence: { available: true } } };
      }
      if (name === 'p4.seedDemo') {
        return { ok: true, done: true, failed: false, state: { completed, confluence: { available: false, reason }, project: { kind: 'jsm' } } };
      }
      return { ok: false, error: 'x' };
    });
    render(<SeedButton />);
    fireEvent.click(await screen.findByText('Update sample policy pages'));
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toMatch(/Sample policy pages were not updated/);
    expect(alert.textContent).toContain(reason);
    expect(screen.getByText('Skipped: Policy space in Confluence')).toBeTruthy();
    expect(screen.getByText('Skipped: Sample policy pages')).toBeTruthy();
    expect(screen.getByText('Retry Confluence setup')).toBeTruthy();
  });

  it('shows an explicit error when retrying Confluence setup and it is still unavailable (#98)', async () => {
    const reason = 'HTTP 403: The app is not installed on this instance';
    const completed = ['network', 'space', 'policyPages', 'project', 'issueTypes'];
    const state = { completed, confluence: { available: false, reason }, project: { kind: 'jsm' } };
    invoke.mockImplementation(async (name) => {
      if (name === 'p4.seedStatus') return { ok: true, state };
      if (name === 'p4.seedDemo') return { ok: true, done: true, failed: false, state };
      return { ok: false, error: 'x' };
    });
    render(<SeedButton />);
    fireEvent.click(await screen.findByText('Retry Confluence setup'));
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toMatch(/Confluence setup could not be completed/);
    expect(alert.textContent).toContain(reason);
  });

  it('a fresh Jira-only seed finishes without an error alert (#98)', async () => {
    const completed = ['network', 'space', 'policyPages', 'project', 'issueTypes'];
    const state = { completed, confluence: { available: false, reason: 'HTTP 404: not installed' }, project: { kind: 'jsm' } };
    invoke.mockImplementation(async (name) => {
      if (name === 'p4.seedStatus') return { ok: true, state: { completed: [], errors: [] } };
      if (name === 'p4.seedDemo') return { ok: true, done: true, failed: false, state };
      return { ok: false, error: 'x' };
    });
    render(<SeedButton />);
    fireEvent.click(await screen.findByText('Seed demo hospital network'));
    await screen.findByText('Retry Confluence setup');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByText(/Confluence is unavailable\./)).toBeTruthy();
  });
});

describe('Tour and the map (#84)', async () => {
  const { tourFocus, tourReset, sidePanelHidden } = await import('../../static/command-map/src/p4-panels/tour/tour-map.js');
  const { createMapStore } = await import('../../static/command-map/src/store/useMapStore.js');
  const { createBridgeApi } = await import('../../static/command-map/src/shared/bridge-api.js');
  const loadedStore = async () => {
    const store = createMapStore();
    await store.getState().load(createBridgeApi({ mode: 'mock' }));
    return store;
  };

  it('each step starts from the overview: a focused hospital is cleared, then red or plan is shown', async () => {
    const store = await loadedStore();
    store.getState().focusHospital('H3');
    tourFocus(store, 'red');
    expect(store.getState().focusedHospitalId).toBe(null);
    expect(store.getState().mode).toBe('doNothing');
    expect(store.getState().highlights.length).toBeGreaterThan(0);
    tourFocus(store, 'arcs');
    expect(store.getState().mode).toBe('plan');
  });

  it('closing the tour after the plan step restores a clean overview: today, do nothing, camera home', async () => {
    const store = await loadedStore();
    store.getState().setDay(3);
    tourFocus(store, 'arcs');
    store.getState().focusHospital('H1');
    tourReset(store);
    const s = store.getState();
    expect(s.mode).toBe('doNothing');
    expect(s.day).toBe(0);
    expect(s.highlights).toEqual([]);
    expect(s.focusedHospitalId).toBe(null);
  });

  it('the side panel stays visible during the tour, even in Full map, so steps never point at hidden items', () => {
    expect(sidePanelHidden({ fullMap: true, touring: true })).toBe(false);
    expect(sidePanelHidden({ fullMap: true, touring: false })).toBe(true);
    expect(sidePanelHidden({ fullMap: false, touring: true })).toBe(false);
    for (const target of ['seed', 'approve', 'feed']) expect(TOUR_STEPS.some((st) => [].concat(st.target).includes(target))).toBe(true);
  });
});
