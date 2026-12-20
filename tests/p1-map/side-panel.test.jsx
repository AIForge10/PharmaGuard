// @vitest-environment jsdom
// Owner: P1 · 3D map
// Side panel: Timeline, Hospitals, Transfers, Policy checks, Approval. Labelled fields only (no "·" separators),
// every value as P2 returned it, rows feed the evidence panel, highlights and camera focus.
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import SidePanel from '../../static/command-map/src/p1-map/panel/SidePanel.jsx';
import PlanTable, {
  hoursText,
  legFields,
  hospitalNames,
  shortName,
  vehicleLabel,
} from '../../static/command-map/src/p1-map/panel/PlanTable.jsx';
import HospitalList, { hospitalRows, runsOutText } from '../../static/command-map/src/p1-map/panel/HospitalList.jsx';
import PolicyChecks, { ruleRows } from '../../static/command-map/src/p1-map/panel/PolicyChecks.jsx';
import ApprovalSection, { recordsToWrite } from '../../static/command-map/src/p1-map/panel/ApprovalSection.jsx';
import { createMapStore } from '../../static/command-map/src/store/useMapStore.js';
import snapshot from '../../static/command-map/src/fixtures/demo-snapshot.json';
import { BLOCKED_MOVE, BLOCKED_MOVES } from './blocked-move-fixture.js';

afterEach(cleanup);

const loadedStore = (extra = {}) => {
  const store = createMapStore();
  const { network, supply, plan, policy } = snapshot;
  store.setState({ status: 'ready', network, supply, plan, policy, ...extra });
  return store;
};
const api = { mode: 'mock', approvePlan: vi.fn() };

describe('helpers', () => {
  it('labels vehicles in words and keeps unknown ids', () => {
    expect(vehicleLabel('tc-van')).toBe('Temperature-controlled van');
    expect(vehicleLabel('standard-courier')).toBe('Standard courier');
    expect(vehicleLabel('drone')).toBe('drone');
    expect(vehicleLabel(undefined)).toBe('');
  });
  it('formats hours to one decimal and drops non-numbers', () => {
    expect(hoursText(1.5)).toBe('1.5 h');
    expect(hoursText(1)).toBe('1 h');
    expect(hoursText(undefined)).toBe('');
  });
  it('leg fields are labelled and list only what P2 returned', () => {
    expect(legFields({ units: 84, cases: 7, transitHours: 1.5, vehicle: 'tc-van' })).toEqual([
      { label: 'Bags', value: '84' },
      { label: 'Cases', value: '7' },
      { label: 'Travel', value: '1.5 h' },
      { label: 'Vehicle', value: 'Temperature-controlled van' },
    ]);
    expect(legFields({ units: 36 })).toEqual([{ label: 'Bags', value: '36' }]);
    expect(legFields(null)).toEqual([]);
  });
  it('names hospitals from network, supply and legs', () => {
    const names = hospitalNames(snapshot);
    expect(names.get('H1')).toBe('Northside General');
    expect(names.get('H4')).toBe('Hillcrest Regional');
    expect(shortName('Riverside Medical Center')).toBe('Riverside');
  });
  it('runs-out text: hours under two days, then days, then not within 7 days', () => {
    expect(runsOutText(1.5)).toBe('In 36 h');
    expect(runsOutText(3.04)).toBe('Day 3.0');
    expect(runsOutText(null)).toBe('Not within 7 days');
  });
  it('hospital rows: lowest supply first, with P2 stock and daily use', () => {
    const rows = hospitalRows(loadedStore().getState());
    expect(rows.map((r) => r.id)).toEqual(['H1', 'H2', 'H5', 'H3', 'H4']);
    expect(rows[0]).toMatchObject({ name: 'Northside General', status: 'red', stockUnits: 120, dailyUseUnits: 80, runsOut: 1.5 });
    expect(rows[0].runsOutWithPlan).toBeNull();
    expect(rows.find((r) => r.id === 'H4').runsOut).toBeNull();
  });
  it('rule rows explain each cited rule and skip unknown keys', () => {
    expect(ruleRows(snapshot.plan.rules, 3)).toEqual([
      { key: 'safetyStockDays', text: 'Hospitals below safety stock are brought back up to 3 days of supply', citation: 'PG-TR §2.1' },
      { key: 'caseSize', text: 'Stock moves in whole cases only', citation: 'PG-TR §2.4' },
      { key: 'donorFloor', text: 'Donor hospitals never go below their own safety stock', citation: 'PG-TR §2.2' },
    ]);
    expect(ruleRows({ other: 'X §1' }, 3)).toEqual([]);
    expect(ruleRows(null, 3)).toEqual([]);
  });
  it('records to write count one task per transfer', () => {
    const r = recordsToWrite(snapshot.plan);
    expect(r.map((x) => x.key)).toEqual(['incident', 'tasks', 'brief']);
    expect(r[1].what).toBe('4 transfer tasks, one per transfer');
    expect(recordsToWrite({ legs: [{}] })[1].what).toBe('1 transfer task, one per transfer');
  });
});

describe('SidePanel', () => {
  it('shows the five sections in decision order, without "·" separators', () => {
    const { container } = render(<SidePanel store={loadedStore()} api={api} />);
    const titles = [...container.querySelectorAll('.pg-section-title')].map((h) => h.textContent);
    expect(titles).toEqual(['Timeline', 'Hospitals', 'Transfers', 'Policy checks', 'Approval']);
    const text = container.textContent.replace(/Owner: P1 · 3D map/g, '');
    expect(text).not.toContain(' · ');
    expect(container.querySelector('[data-tour="do-nothing"]')).not.toBeNull();
    expect(container.querySelector('[data-tour="approve"]')).not.toBeNull();
  });

  it('without a plan shows only Timeline, Hospitals and Approval', () => {
    const { container } = render(<SidePanel store={loadedStore({ plan: null })} api={api} />);
    const titles = [...container.querySelectorAll('.pg-section-title')].map((h) => h.textContent);
    expect(titles).toEqual(['Timeline', 'Hospitals', 'Approval']);
  });

  it('adds Setup and Live agent feed as two numbered sections when passed', () => {
    const { container } = render(<SidePanel store={loadedStore()} api={api} setup={<p>checklist</p>} feed={<p>feed</p>} />);
    expect(within(screen.getByTestId('pg-section-setup')).getByText('checklist')).toBeTruthy();
    expect(within(screen.getByTestId('pg-section-live')).getByText('feed')).toBeTruthy();
    const titles = [...container.querySelectorAll('.pg-section-title')].map((h) => h.textContent);
    expect(titles.slice(-2)).toEqual(['Setup', 'Live agent feed']);
    const numbers = [...container.querySelectorAll('.pg-section-n')].map((n) => n.textContent);
    expect(numbers).toEqual(['1', '2', '3', '4', '5', '6', '7']);
    expect(titles).not.toContain('Live activity');
  });
});

describe('HospitalList', () => {
  it('shows labelled fields for each hospital', () => {
    render(<HospitalList store={loadedStore()} />);
    const h1 = screen.getByTestId('pg-hospital-H1');
    expect(h1.textContent).toContain('Northside General');
    expect(h1.textContent).toContain('Below safety stock');
    expect(h1.textContent).toContain('Days left1.5 d');
    expect(h1.textContent).toContain('On shelf120 bags');
    expect(h1.textContent).toContain('Daily use80 a day');
    expect(h1.textContent).toContain('Runs out, do nothingIn 36 h');
    expect(h1.textContent).toContain('Runs out, with planNot within 7 days');
    expect(screen.getByTestId('pg-hospital-H4').textContent).toContain('Not within 7 days');
  });

  it('follows the slider day and scenario', () => {
    const store = loadedStore({ day: 2 });
    render(<HospitalList store={store} />);
    expect(screen.getByTestId('pg-hospital-H1').textContent).toContain('Out of stock');
  });

  it('clicking a hospital focuses the camera on it; clicking again releases it', () => {
    const store = loadedStore();
    render(<HospitalList store={store} />);
    const h2 = screen.getByTestId('pg-hospital-H2');
    fireEvent.click(h2);
    expect(store.getState().focusedHospitalId).toBe('H2');
    expect(h2.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(h2);
    expect(store.getState().focusedHospitalId).toBeNull();
  });
});

describe('PlanTable (Transfers)', () => {
  it('lists every leg of TP-59b1babc with labelled fields as returned', () => {
    render(<PlanTable store={loadedStore()} />);
    const leg = screen.getByTestId('pg-plan-leg-H4-H1');
    expect(leg.textContent).toContain('Hillcrest → Northside');
    expect(leg.textContent).toContain('Bags444');
    expect(leg.textContent).toContain('Cases37');
    expect(leg.textContent).toContain('Travel3 h');
    expect(leg.textContent).toContain('VehicleTemperature-controlled van');
    expect(screen.getByTestId('pg-plan-leg-H3-H2').textContent).toContain('Bags276');
    expect(screen.getByTestId('pg-plan-leg-H4-H2').textContent).toContain('Travel4 h');
    expect(screen.getByTestId('pg-plan-leg-H4-H2').textContent).toContain('VehicleTemperature-controlled van');
    expect(screen.getByTestId('pg-plan-leg-H3-H5').textContent).toContain('VehicleStandard courier');
  });

  it('clicking a leg selects its transfer evidence; hover highlights both hospitals', () => {
    const store = loadedStore();
    render(<PlanTable store={store} />);
    const leg = screen.getByTestId('pg-plan-leg-H4-H1');
    fireEvent.click(leg);
    expect(store.getState().selected).toMatchObject({ kind: 'transferLeg', value: 444 });
    fireEvent.mouseEnter(leg);
    expect(store.getState().highlights).toEqual(['H4', 'H1']);
    fireEvent.mouseLeave(leg);
    expect(store.getState().highlights).toEqual([]);
  });

  it('renders nothing without a plan', () => {
    const { container } = render(<PlanTable store={loadedStore({ plan: null })} />);
    expect(container.innerHTML).toBe('');
  });
});

describe('PolicyChecks', () => {
  const withBlocked = () => loadedStore({ policy: { ...snapshot.policy, blockedMoves: BLOCKED_MOVES, vehicleChanges: [] } });

  it('on the seed, shows Hillcrest → Riverside as temperature-controlled van only, with its reason and citation', () => {
    const store = loadedStore();
    render(<PolicyChecks store={store} />);
    expect(screen.queryByTestId('pg-plan-blocked-H4-H2')).toBeNull();
    const van = screen.getByTestId('pg-plan-vehicle-H4-H2');
    expect(van.textContent).toContain('Hillcrest → Riverside: temperature-controlled van only');
    expect(van.textContent).toContain('so this route uses a temperature-controlled van');
    expect(van.querySelector('cite').textContent).toBe('PG-CC §3.2');
    fireEvent.click(van);
    expect(store.getState().selected).toMatchObject({ kind: 'vehicleRule', id: 'H4->H2', value: 'PG-CC §3.2' });
  });

  it('shows a blocked route (from an older blocking page) with its reason and citation, then the rules and sources', () => {
    render(<PolicyChecks store={withBlocked()} />);
    const blocked = screen.getByTestId('pg-plan-blocked-H4-H2');
    expect(blocked.textContent).toContain('Hillcrest → Riverside is blocked');
    expect(blocked.textContent).toContain('room-temperature products may use the courier only up to 2 h');
    expect(blocked.querySelector('cite').textContent).toBe('PG-CC §3.2');
    expect(screen.getByTestId('pg-rule-donorFloor').textContent).toContain('PG-TR §2.2');
    expect(screen.getByTestId('pg-policy-checks').textContent).toContain(snapshot.plan.policySources.summary);
  });

  it('clicking a blocked route selects its citation evidence', () => {
    const store = withBlocked();
    render(<PolicyChecks store={store} />);
    fireEvent.click(screen.getByTestId('pg-plan-blocked-H4-H2'));
    expect(store.getState().selected).toMatchObject({ kind: 'blockedMove' });
  });
});

describe('ApprovalSection', () => {
  it('states the approval rule, the records it writes, and keeps the Approve button', () => {
    render(<ApprovalSection store={loadedStore()} api={api} />);
    const section = screen.getByTestId('pg-approval');
    expect(section.textContent).toContain('Waiting for a pharmacist');
    expect(section.textContent).toContain('PG-TR §5.1');
    expect(screen.getByTestId('pg-records-to-write').querySelectorAll('li')).toHaveLength(3);
    expect(screen.getByTestId('pg-approve').textContent).toBe('Approve TP-59b1babc');
  });

  it('shows Approved once the plan is approved', () => {
    render(<ApprovalSection store={loadedStore({ plan: { ...snapshot.plan, status: 'approved' } })} api={api} />);
    expect(screen.getByTestId('pg-approval').textContent).toContain('Approved');
  });

  it('warns before Approve when the plan replaces an earlier plan with open tasks', () => {
    const message =
      'Approving this plan replaces earlier plan TP-1c89ff82 on PGS-1: its open transfer tasks PGS-8, PGS-9, PGS-10 will be closed first so stock moves only once.';
    const earlierPlan = { action: 'replaces', planIds: ['TP-1c89ff82'], openTasks: ['PGS-8', 'PGS-9', 'PGS-10'], doneTasks: [], message };
    render(<ApprovalSection store={loadedStore({ plan: { ...snapshot.plan, earlierPlan } })} api={api} />);
    const note = screen.getByTestId('pg-earlier-plan');
    expect(note.className).toContain('pg-earlier-plan--replaces');
    expect(note.textContent).toContain('This replaces an earlier plan');
    expect(note.textContent).toContain(message);
  });

  it('says approval will be blocked when the earlier plan is partly carried out', () => {
    const earlierPlan = {
      action: 'blocked',
      planIds: ['TP-1c89ff82'],
      openTasks: ['PGS-9'],
      doneTasks: ['PGS-8'],
      message: 'TP-1c89ff82 on PGS-1 is partly carried out: PGS-8 is done but PGS-9 is still open.',
    };
    render(<ApprovalSection store={loadedStore({ plan: { ...snapshot.plan, earlierPlan } })} api={api} />);
    const note = screen.getByTestId('pg-earlier-plan');
    expect(note.className).toContain('pg-earlier-plan--blocked');
    expect(note.textContent).toContain('Approval will be blocked');
  });

  it('shows no earlier-plan warning without one, or once the plan is approved', () => {
    render(<ApprovalSection store={loadedStore()} api={api} />);
    expect(screen.queryByTestId('pg-earlier-plan')).toBeNull();
    cleanup();
    const earlierPlan = { action: 'replaces', planIds: ['TP-1c89ff82'], openTasks: ['PGS-8'], doneTasks: [], message: 'replaces' };
    render(<ApprovalSection store={loadedStore({ plan: { ...snapshot.plan, status: 'approved', earlierPlan } })} api={api} />);
    expect(screen.queryByTestId('pg-earlier-plan')).toBeNull();
  });
});
