// @vitest-environment jsdom
// Owner: P1 · 3D map
// Do-nothing slider: range input drives store.day, mode buttons drive store.mode, summary is a live region.
import React from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import snapshot from '../../static/command-map/src/fixtures/demo-snapshot.json';
import { createMapStore } from '../../static/command-map/src/store/useMapStore.js';
import DoNothingSlider, {
  DAY_STEP,
  dayLabel,
  dayValueText,
} from '../../static/command-map/src/p1-map/sliders/DoNothingSlider.jsx';

afterEach(cleanup);

const loadedStore = (extra = {}) => {
  const store = createMapStore();
  const { network, supply, plan, policy } = snapshot;
  store.setState({ status: 'ready', network, supply, plan, policy, ...extra });
  return store;
};

const slider = () => screen.getByTestId('pg-slider');

describe('label helpers', () => {
  it('dayLabel', () => {
    expect(dayLabel(0)).toBe('Today');
    expect(dayLabel(-1)).toBe('Today');
    expect(dayLabel(undefined)).toBe('Today');
    expect(dayLabel(0.125)).toBe('+3 h, day 0.1');
    expect(dayLabel(1.5)).toBe('+36 h, day 1.5');
    expect(dayLabel(7)).toBe('+168 h, day 7');
  });
  it('dayValueText', () => {
    expect(dayValueText(0)).toBe('Today');
    expect(dayValueText(1.5)).toBe('Day 1.5, 36 hours from now');
    expect(dayValueText(1 / 24)).toBe('Day 0, 1 hour from now');
  });
});

describe('DoNothingSlider', () => {
  it('renders the panel with the contract test ids and aria attributes', () => {
    const { container } = render(<DoNothingSlider store={loadedStore()} />);
    expect(container.querySelector('.pg-slider-panel')).not.toBeNull();
    const input = slider();
    expect(input.type).toBe('range');
    expect(input.min).toBe('0');
    expect(input.max).toBe('7');
    expect(input.step).toBe(String(DAY_STEP));
    expect(input.getAttribute('aria-label')).toBe('Days from now');
    expect(input.getAttribute('aria-valuetext')).toBe('Today');
    expect(screen.getByTestId('pg-day-label').textContent).toBe('Today');
    expect(screen.getByTestId('pg-summary').getAttribute('aria-live')).toBe('polite');
    expect(screen.getByTestId('pg-summary').textContent).toBe(
      'Today, do nothing: 0 hospitals out of stock, 2 below safety stock',
    );
  });

  it('moving the slider updates store.day, the label, aria-valuetext and the summary', () => {
    const store = loadedStore();
    render(<DoNothingSlider store={store} />);
    fireEvent.change(slider(), { target: { value: '1.5' } });
    expect(store.getState().day).toBe(1.5);
    expect(screen.getByTestId('pg-day-label').textContent).toBe('+36 h, day 1.5');
    expect(slider().getAttribute('aria-valuetext')).toBe('Day 1.5, 36 hours from now');
    fireEvent.change(slider(), { target: { value: '2' } });
    expect(store.getState().day).toBe(2);
    expect(screen.getByTestId('pg-summary').textContent).toContain('2 hospitals out of stock');
    expect(screen.getByTestId('pg-summary').textContent).toBe(
      'Day 2, do nothing: 2 hospitals out of stock, 0 below safety stock',
    );
  });

  it('follows store changes made elsewhere (tour / other panels)', () => {
    const store = loadedStore();
    render(<DoNothingSlider store={store} />);
    act(() => store.getState().setDay(4));
    expect(slider().value).toBe('4');
    expect(screen.getByTestId('pg-day-label').textContent).toBe('+96 h, day 4');
  });

  it('mode buttons toggle store.mode and aria-pressed', () => {
    const store = loadedStore({ day: 2 });
    render(<DoNothingSlider store={store} />);
    const doNothing = screen.getByTestId('pg-mode-doNothing');
    const plan = screen.getByTestId('pg-mode-plan');
    expect(plan.textContent).toBe('With plan TP-575a6d66');
    expect(plan.disabled).toBe(false);
    expect(doNothing.getAttribute('aria-pressed')).toBe('true');
    expect(plan.getAttribute('aria-pressed')).toBe('false');

    fireEvent.click(plan);
    expect(store.getState().mode).toBe('plan');
    expect(plan.getAttribute('aria-pressed')).toBe('true');
    expect(doNothing.getAttribute('aria-pressed')).toBe('false');
    expect(screen.getByTestId('pg-summary').textContent).toBe(
      'Day 2, with plan TP-575a6d66: 0 hospitals out of stock, 0 below safety stock',
    );

    fireEvent.click(doNothing);
    expect(store.getState().mode).toBe('doNothing');
    expect(doNothing.getAttribute('aria-pressed')).toBe('true');
  });

  it('disables the plan button when there is no plan', () => {
    const store = loadedStore({ plan: null });
    render(<DoNothingSlider store={store} />);
    const plan = screen.getByTestId('pg-mode-plan');
    expect(plan.disabled).toBe(true);
    fireEvent.click(plan);
    expect(store.getState().mode).toBe('doNothing');
  });

  it('Home and End jump to day 0 and day 7', () => {
    const store = loadedStore({ day: 3 });
    render(<DoNothingSlider store={store} />);
    fireEvent.keyDown(slider(), { key: 'End' });
    expect(store.getState().day).toBe(7);
    expect(screen.getByTestId('pg-day-label').textContent).toBe('+168 h, day 7');
    fireEvent.keyDown(slider(), { key: 'Home' });
    expect(store.getState().day).toBe(0);
    expect(screen.getByTestId('pg-day-label').textContent).toBe('Today');
    fireEvent.keyDown(slider(), { key: 'ArrowRight' }); // left to the native range behaviour
    expect(store.getState().day).toBe(0);
  });

  it('renders a safe loading state', () => {
    render(<DoNothingSlider store={createMapStore()} />);
    expect(screen.getByTestId('pg-summary').textContent).toBe('No supply data yet.');
    expect(screen.getByTestId('pg-mode-plan').disabled).toBe(true);
  });
});
