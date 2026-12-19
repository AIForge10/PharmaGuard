// @vitest-environment jsdom
// Owner: P1 · 3D map
// The map's own Approve button: one approval per plan, errors shown, Rovo opens only inside Jira.
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import ActionPanel, { AGENT, ROVO_PROMPT } from '../../static/command-map/src/p1-map/panel/ActionPanel.jsx';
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
    expect(screen.getByTestId('pg-approve').textContent).toBe('Approve TP-4a34a76c');
  });

  it('approves the exact plan id once, even on a double click', async () => {
    const approvePlan = vi.fn().mockResolvedValue({ approved: true, answer: 'Approved TP-4a34a76c: 84 units…' });
    render(<ActionPanel store={storeWithPlan()} api={{ mode: 'mock', approvePlan }} />);
    const button = screen.getByTestId('pg-approve');
    fireEvent.click(button);
    fireEvent.click(button);
    await waitFor(() => expect(screen.getByTestId('pg-approve-result').textContent).toContain('Approved TP-4a34a76c'));
    expect(approvePlan).toHaveBeenCalledTimes(1);
    expect(approvePlan).toHaveBeenCalledWith('TP-4a34a76c');
    expect(button.disabled).toBe(true);
  });

  it('shows the backend error and lets the user retry', async () => {
    const approvePlan = vi.fn().mockResolvedValue({ approved: false, error: 'TP-4a34a76c is not the current plan' });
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
});
