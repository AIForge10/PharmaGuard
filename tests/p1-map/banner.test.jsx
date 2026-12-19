// @vitest-environment jsdom
// Owner: P1 · 3D map
// The shortage banner collapses to one line; on a narrow screen it starts collapsed so it doesn't cover the map.
import React from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import Overlays, { NARROW_SCREEN, startsCollapsed } from '../../static/command-map/src/p1-map/panel/Overlays.jsx';
import { createMapStore } from '../../static/command-map/src/store/useMapStore.js';
import snapshot from '../../static/command-map/src/fixtures/demo-snapshot.json';

afterEach(() => {
  cleanup();
  delete window.matchMedia;
});

const ready = () => {
  const store = createMapStore();
  const { network, supply, plan, policy } = snapshot;
  store.setState({ status: 'ready', network, supply, plan, policy });
  return store.getState();
};
const narrow = (matches) => {
  window.matchMedia = (q) => ({ matches: q === NARROW_SCREEN && matches, media: q, addEventListener() {}, removeEventListener() {} });
};

describe('shortage banner', () => {
  it('starts expanded on a wide screen and collapses to one line on request', () => {
    narrow(false);
    render(<Overlays state={ready()} />);
    expect(screen.getByTestId('pg-banner-risk')).toBeTruthy();
    const toggle = screen.getByTestId('pg-banner-toggle');
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(toggle);
    expect(screen.queryByTestId('pg-banner-risk')).toBeNull();
    expect(screen.getByTestId('pg-banner-summary').textContent).toBe('2 of 5 below safety stock');
    expect(screen.getByTestId('pg-banner').className).toContain('pg-banner--collapsed');
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
  });

  it('starts collapsed on a narrow screen, and expands on request', () => {
    narrow(true);
    render(<Overlays state={ready()} />);
    expect(screen.queryByTestId('pg-banner-risk')).toBeNull();
    expect(screen.getByTestId('pg-banner-summary')).toBeTruthy();
    fireEvent.click(screen.getByTestId('pg-banner-toggle'));
    expect(screen.getByTestId('pg-banner-risk')).toBeTruthy();
  });

  it('startsCollapsed reads the narrow-screen media query, and is false without one', () => {
    expect(startsCollapsed({ matchMedia: (q) => ({ matches: q === NARROW_SCREEN }) })).toBe(true);
    expect(startsCollapsed({ matchMedia: () => ({ matches: false }) })).toBe(false);
    expect(startsCollapsed({})).toBe(false);
    expect(startsCollapsed(undefined)).toBe(false);
  });
});
