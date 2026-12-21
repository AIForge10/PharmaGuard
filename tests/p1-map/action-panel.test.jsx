// @vitest-environment jsdom
// Owner: P1 · 3D map
// The map's own Approve button: one approval per plan, errors shown, Rovo opens only inside Jira.
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import ActionPanel, { AGENT, ROVO_OFF_MESSAGE, ROVO_PROMPT, localTime, recordLinks } from '../../static/command-map/src/p1-map/panel/ActionPanel.jsx';
import { createMapStore } from '../../static/command-map/src/store/useMapStore.js';
import snapshot from '../../static/command-map/src/fixtures/demo-snapshot.json';

afterEach(cleanup);

const storeWithPlan = () => {
  const store = createMapStore();
  store.setState({ status: 'ready', network: snapshot.network, supply: snapshot.supply, plan: snapshot.plan, policy: snapshot.policy });
  return store;
};

describe('ActionPanel', () => {
  it('shows the plan id on the Approve button', () => {
    render(<ActionPanel store={storeWithPlan()} api={{ mode: 'mock', approvePlan: vi.fn() }} />);
    expect(screen.getByTestId('pg-approve').textContent).toBe('Approve TP-59b1babc');
  });

  it('approves the exact plan id once, even on a double click', async () => {
    const approvePlan = vi.fn().mockResolvedValue({ approved: true, answer: 'Approved TP-59b1babc: 84 units…' });
    render(<ActionPanel store={storeWithPlan()} api={{ mode: 'mock', approvePlan }} />);
    const button = screen.getByTestId('pg-approve');
    fireEvent.click(button);
    fireEvent.click(button);
    await waitFor(() => expect(screen.getByTestId('pg-approve-result').textContent).toContain('Approved TP-59b1babc'));
    expect(approvePlan).toHaveBeenCalledTimes(1);
    expect(approvePlan).toHaveBeenCalledWith('TP-59b1babc');
    expect(button.disabled).toBe(true);
  });

  it('shows the backend error and lets the user retry', async () => {
    const approvePlan = vi.fn().mockResolvedValue({ approved: false, error: 'TP-59b1babc is not the current plan' });
    render(<ActionPanel store={storeWithPlan()} api={{ mode: 'live', approvePlan }} />);
    fireEvent.click(screen.getByTestId('pg-approve'));
    await waitFor(() => expect(screen.getByTestId('pg-approve-result').textContent).toContain('not the current plan'));
    expect(screen.getByTestId('pg-approve').disabled).toBe(false);
  });

  it('is disabled when there is no plan', () => {
    render(<ActionPanel store={createMapStore()} api={{ mode: 'mock', approvePlan: vi.fn() }} />);
    expect(screen.getByTestId('pg-approve').disabled).toBe(true);
  });

  it('opens Rovo with the PharmaGuard agent only in live mode, and reports failures', async () => {
    const open = vi.fn().mockRejectedValue(new Error('unsupported product'));
    const { rerender } = render(<ActionPanel store={storeWithPlan()} api={{ mode: 'mock', approvePlan: vi.fn() }} open={open} />);
    expect(screen.getByTestId('pg-ask-rovo').disabled).toBe(true);
    rerender(<ActionPanel store={storeWithPlan()} api={{ mode: 'live', approvePlan: vi.fn() }} open={open} />);
    fireEvent.click(screen.getByTestId('pg-ask-rovo'));
    await waitFor(() => expect(screen.getByTestId('pg-approve-result').textContent).toContain('unsupported product'));
    expect(AGENT).toEqual({ type: 'forge', agentKey: 'pharmaguard-agent', agentName: 'PharmaGuard' });
    expect(ROVO_PROMPT).toBe('Which hospital runs out next?');
  });
  it('says plainly when Rovo is off for the site instead of doing nothing', async () => {
    const open = vi.fn().mockRejectedValue(new Error(ROVO_OFF_MESSAGE));
    render(<ActionPanel store={storeWithPlan()} api={{ mode: 'live', approvePlan: vi.fn() }} open={open} />);
    fireEvent.click(screen.getByTestId('pg-ask-rovo'));
    await waitFor(() => expect(screen.getByTestId('pg-approve-result').textContent).toBe(ROVO_OFF_MESSAGE));
    expect(ROVO_OFF_MESSAGE).toMatch(/AI and Rovo/);
  });

  it('knows a saved approval when the page opens: Approved, disabled, with the Jira records', () => {
    const store = storeWithPlan();
    const records = {
      status: 'written',
      incident: { key: 'PGS-1', url: 'https://demo.atlassian.net/browse/PGS-1' },
      tasks: [{ key: 'PGS-5', url: 'https://demo.atlassian.net/browse/PGS-5', from: 'H3', to: 'H1', fromName: 'Lakeview Community Hospital', toName: 'Northside General' }],
      brief: null,
    };
    store.setState({ plan: { ...snapshot.plan, status: 'approved', approval: { planId: 'TP-59b1babc', approvedAt: '2026-12-19T09:30:00.000Z', channel: 'map', records } } });
    const approvePlan = vi.fn();
    render(<ActionPanel store={store} api={{ mode: 'live', approvePlan }} />);
    const button = screen.getByTestId('pg-approve');
    expect(button.textContent).toBe('Approved TP-59b1babc');
    expect(button.disabled).toBe(true);
    expect(screen.getByTestId('pg-approve-result').textContent).toBe(`TP-59b1babc was approved on ${localTime('2026-12-19T09:30:00.000Z')}. Receiving pharmacists confirm on their Jira tasks.`);
    expect([...screen.getByTestId('pg-record-links').querySelectorAll('a')].map((a) => a.textContent)).toEqual([
      'Incident PGS-1',
      'Task PGS-5 (Lakeview Community Hospital → Northside General)',
    ]);
    fireEvent.click(button);
    expect(approvePlan).not.toHaveBeenCalled();
  });

  it("shows times in the viewer's own zone, with the zone named", () => {
    expect(localTime('2026-12-19T07:52:29.073Z', 'Asia/Kolkata')).toBe('19 Dec 2026, 13:22 GMT+5:30');
    expect(localTime('2026-12-19T07:52:29.073Z', 'UTC')).toBe('19 Dec 2026, 07:52 UTC');
    expect(localTime('2026-12-19T07:52:29.073Z')).not.toMatch(/T07:52|Z$/);
    expect(localTime(undefined)).toBe('');
  });
  it('task links use hospital IDs only when P2 sent no names', () => {
    const records = { status: 'written', tasks: [{ key: 'PGS-6', url: 'u', from: 'H4', to: 'H1' }] };
    expect(recordLinks(records).map((l) => l.label)).toEqual(['Task PGS-6 (H4 → H1)']);
  });

  it('a saved approval whose records failed offers to finish them', async () => {
    const store = storeWithPlan();
    store.setState({ plan: { ...snapshot.plan, status: 'approved', approval: { planId: 'TP-59b1babc', approvedAt: '2026-12-19T09:30:00.000Z', records: { status: 'failed' } } } });
    const approvePlan = vi.fn().mockResolvedValue({ approved: true, alreadyApproved: true, answer: 'TP-59b1babc was already approved…', records: { status: 'written', tasks: [] } });
    render(<ActionPanel store={store} api={{ mode: 'live', approvePlan }} />);
    const button = screen.getByTestId('pg-approve');
    expect(button.textContent).toBe('Finish records for TP-59b1babc');
    expect(button.disabled).toBe(false);
    expect(screen.getByTestId('pg-approve-result').textContent).toContain('not written yet');
    fireEvent.click(button);
    await waitFor(() => expect(button.textContent).toBe('Approved TP-59b1babc'));
    expect(approvePlan).toHaveBeenCalledWith('TP-59b1babc');
  });

  it('after a click, the plan in the store is approved, so the approval section and banner change at once', async () => {
    const store = storeWithPlan();
    const records = { status: 'written', tasks: [] };
    const approvePlan = vi.fn().mockResolvedValue({ approved: true, answer: 'Approved TP-59b1babc', approvedAt: '2026-12-19T09:30:00.000Z', records });
    render(<ActionPanel store={store} api={{ mode: 'mock', approvePlan }} />);
    expect(store.getState().plan.status).toBe('proposed');
    fireEvent.click(screen.getByTestId('pg-approve'));
    await waitFor(() => expect(store.getState().plan.status).toBe('approved'));
    expect(store.getState().plan.approval).toMatchObject({ planId: 'TP-59b1babc', approvedAt: '2026-12-19T09:30:00.000Z', records });
    expect(screen.getByTestId('pg-approve-result').textContent).toBe('Approved TP-59b1babc');
  });
});
