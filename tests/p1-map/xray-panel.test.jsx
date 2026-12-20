// @vitest-environment jsdom
// Owner: P3 · Data and solver
// The evidence box shows the inputs and policy sections behind a clicked number, not raw kind/id/value (#87).
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import XrayPanel from '../../static/command-map/src/p3-xray/XrayPanel.jsx';
import { xrayView } from '../../static/command-map/src/p3-xray/xray-view.js';
import { evidenceFor } from '../../static/command-map/src/p1-map/rings/ring-math.js';
import { blockedEvidence, legEvidence, vehicleEvidence } from '../../static/command-map/src/p1-map/arcs/arc-geometry.js';
import snapshot from '../../static/command-map/src/fixtures/demo-snapshot.json';

afterEach(cleanup);

const state = (extra = {}) => ({
  network: snapshot.network,
  supply: snapshot.supply,
  plan: snapshot.plan,
  policy: snapshot.policy,
  day: 0,
  mode: 'doNothing',
  ...extra,
});
const ringClick = (id) => {
  const h = snapshot.supply.hospitals.find((x) => x.hospitalId === id);
  return evidenceFor({ hospitalId: id, daysOfSupply: h.daysOfSupply, source: h.source });
};

describe('xrayView', () => {
  it('is null with nothing selected', () => {
    expect(xrayView(null, state())).toBeNull();
  });

  it('a ring number shows the days-of-supply formula, safety stock, plan outcome and donor limit with citations', () => {
    const v = xrayView(ringClick('H1'), state());
    expect(v.title).toBe('Days of supply · Northside General');
    expect(v.value).toBe('1.5 d');
    const row = (label) => v.rows.find((r) => r.label === label);
    expect(row('Today').text).toBe('120 units on hand ÷ 80 used per day = 1.5 d');
    expect(row('Safety stock')).toMatchObject({ text: '3.0 d', citation: 'PG-TR §2.1' });
    expect(row('Safety stock').quote).toMatch(/Safety stock\. Each hospital holds a safety stock of 3 days/);
    expect(row('Plan outcome').text).toBe('1.5 d without the plan, 7.1 d with it');
    expect(row('Donor limit')).toMatchObject({ citation: 'PG-TR §2.2' });
    expect(v.source).toBe("PharmaGuard's sample Arizona network");
  });

  it('says which day a projected ring value is for', () => {
    const v = xrayView({ ...ringClick('H5'), value: 2.1 }, state({ day: 3 }));
    expect(v.rows.find((r) => r.label === 'Shown').text).toBe('day 3 if nothing is done');
  });

  it('a transfer arc shows the move, whole cases, the donor limit and the vehicle rule', () => {
    const leg = snapshot.plan.legs.find((l) => l.from === 'H4' && l.to === 'H2');
    const v = xrayView(legEvidence(leg), state());
    expect(v.title).toBe('Transfer · Hillcrest Regional → Riverside Medical Center');
    expect(v.value).toBe(`${leg.units} units`);
    const row = (label) => v.rows.find((r) => r.label.startsWith(label));
    expect(row('Move').text).toBe(`${leg.units} units (${leg.cases} cases), 4 h by temperature-controlled van`);
    expect(row('Whole cases')).toMatchObject({ text: '12 units per case', citation: 'PG-TR §2.4' });
    expect(row('Donor limit (Hillcrest Regional)')).toMatchObject({ text: 'can give up to 1092 units and keep 300 units', citation: 'PG-TR §2.2' });
    expect(row('Vehicle')).toMatchObject({ citation: 'PG-CC §3.2' });
    expect(row('Vehicle').quote).toMatch(/Longer transits must use a temperature-controlled van/);
    expect(v.source).toMatch(/LP solver/);
  });

  it('a vehicle rule names both vehicles in plain words with the policy quote', () => {
    const v = xrayView(vehicleEvidence(snapshot.plan.vehicleRules[0]), state());
    expect(v.value).toBe('temperature-controlled van instead of standard courier');
    expect(v.rows[0]).toMatchObject({ label: 'Why', citation: 'PG-CC §3.2' });
  });

  it('a blocked move shows the reason, citation and quote', () => {
    const move = {
      from: 'H4',
      to: 'H2',
      reason: 'Standard courier for 4 h is over the 2 h limit.',
      citation: 'PG-CC §3.2',
      quote: 'Block the route.',
      source: 'Confluence page "Cold-Chain and Temperature Limits for Drug Transport"',
    };
    const v = xrayView(blockedEvidence(move), state({ policy: { ...snapshot.policy, blockedMoves: [move] } }));
    expect(v.title).toBe('Blocked move · Hillcrest Regional → Riverside Medical Center');
    expect(v.value).toBe('Not allowed');
    expect(v.rows[0]).toMatchObject({ text: move.reason, citation: move.citation, quote: move.quote });
    expect(v.source).toBe(move.source);
  });

  it('an unknown kind still shows something readable', () => {
    expect(xrayView({ kind: 'other', id: 'X', value: 2 }, state())).toMatchObject({ title: 'other · X', value: '2', rows: [] });
  });
});

describe('XrayPanel', () => {
  it('renders an empty hidden slot with nothing selected', () => {
    render(<XrayPanel state={state({ selected: null })} onClose={() => {}} />);
    expect(screen.getByTestId('pg-xray-slot').className).toContain('pg-xray-empty');
  });

  it('shows the evidence instead of raw kind/id/value, and closes', () => {
    const onClose = vi.fn();
    render(<XrayPanel state={state({ selected: ringClick('H1') })} onClose={onClose} />);
    const box = screen.getByTestId('pg-xray-slot');
    expect(screen.getByTestId('pg-xray-title').textContent).toBe('Days of supply · Northside General');
    expect(screen.getByTestId('pg-xray-value').textContent).toBe('1.5 d');
    expect(box.textContent).toContain('120 units on hand ÷ 80 used per day = 1.5 d');
    expect(box.textContent).toContain('PG-TR §2.1');
    expect(box.textContent).not.toContain('daysOfSupply');
    fireEvent.click(screen.getByLabelText('Close evidence'));
    expect(onClose).toHaveBeenCalled();
  });
});
