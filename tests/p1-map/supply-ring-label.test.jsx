// @vitest-environment jsdom
// Owner: P1 · 3D map
// The ring's clickable day-of-supply value (rendered inside drei <Html>), tested in a real DOM.
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { RingLabel } from '../../static/command-map/src/p1-map/rings/SupplyRing.jsx';

afterEach(cleanup);

describe('RingLabel (DOM)', () => {
  it('shows formatted days in a button with the contract test id and a status class', () => {
    render(<RingLabel hospitalId="H1" daysOfSupply={1.5} status="red" />);
    const btn = screen.getByTestId('pg-ring-value-H1');
    expect(btn.tagName).toBe('BUTTON');
    expect(btn.textContent).toBe('1.5 d');
    expect(btn.className).toContain('pg-ring-value--red');
    expect(btn.getAttribute('aria-label')).toBe('H1 days of supply: 1.5 d');
    expect(btn.getAttribute('style')).toBeNull();
  });

  it('calls onSelect with daysOfSupply evidence when clicked', () => {
    const onSelect = vi.fn();
    const source = { tool: 'daysOfSupply', hospitalId: 'H5' };
    render(<RingLabel hospitalId="H5" daysOfSupply={6.5} status="green" source={source} onSelect={onSelect} />);
    fireEvent.click(screen.getByTestId('pg-ring-value-H5'));
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledWith({ kind: 'daysOfSupply', id: 'H5', value: 6.5, source });
  });

  it('does not throw when clicked without an onSelect handler', () => {
    render(<RingLabel hospitalId="H2" daysOfSupply={1.5} status="red" />);
    expect(() => fireEvent.click(screen.getByTestId('pg-ring-value-H2'))).not.toThrow();
  });
});
