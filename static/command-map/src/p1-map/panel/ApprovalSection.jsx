// Area: 3D map
// Approval section: what a pharmacist is approving (the Rovo agent's approvalRequired rule + citation), which records PharmaGuard
// writes once approved (the records module's recordApprovedPlan: JSM incident, one Jira task per transfer, Confluence brief), and the
// Approve / Ask Rovo buttons (ActionPanel). Project PGS and space PGPOL are the records module's names (src/p4-records/config.js).
import React from 'react';
import { useMapStore } from '../../store/useMapStore.js';
import ActionPanel from './ActionPanel.jsx';

export function recordsToWrite(plan) {
  const transfers = Array.isArray(plan?.legs) ? plan.legs.length : 0;
  return [
    { key: 'incident', what: 'Shortage incident', where: 'Jira Service Management, project PGS' },
    {
      key: 'tasks',
      what: `${transfers} transfer ${transfers === 1 ? 'task' : 'tasks'}, one per transfer`,
      where: 'Jira, linked to the incident, for the receiving pharmacists',
    },
    { key: 'brief', what: 'Incident brief', where: 'Confluence, space PGPOL (skipped if Confluence is not installed)' },
  ];
}

export default function ApprovalSection({ store = useMapStore, api }) {
  const state = store((s) => s);
  const plan = state.plan;
  const rule = plan?.approvalRequired;
  const approved = plan?.status === 'approved';
  const earlierPlan = plan?.status === 'proposed' ? plan?.earlierPlan : null;

  return (
    <div className="pg-approval" data-testid="pg-approval">
      {plan?.planId && (
        <p className="pg-approval-status">
          <span className={`pg-chip ${approved ? 'pg-chip--green' : 'pg-chip--plan'}`}>
            {approved ? 'Approved' : 'Waiting for a pharmacist'}
          </span>
          <span className="pg-approval-plan">Plan {plan.planId}</span>
        </p>
      )}
      {rule?.text && (
        <p className="pg-approval-rule">
          {rule.text} {rule.citation && <cite className="pg-cite">{rule.citation}</cite>}
        </p>
      )}
      {earlierPlan && (
        <div className={`pg-earlier-plan pg-earlier-plan--${earlierPlan.action}`} data-testid="pg-earlier-plan" role="note">
          <strong>{earlierPlan.action === 'blocked' ? 'Approval will be blocked' : 'This replaces an earlier plan'}</strong>
          <p>{earlierPlan.message}</p>
        </div>
      )}
      {plan?.planId && (
        <>
          <h3 className="pg-subtitle">When approved, PharmaGuard writes</h3>
          <ul className="pg-records" data-testid="pg-records-to-write">
            {recordsToWrite(plan).map((r) => (
              <li key={r.key}>
                <span className="pg-records-what">{r.what}</span>
                <span className="pg-records-where">{r.where}</span>
              </li>
            ))}
          </ul>
          <p className="pg-approval-note">
            Approving records the decision. Stock moves only when the receiving pharmacists confirm on their Jira tasks.
          </p>
        </>
      )}
      <ActionPanel store={store} api={api} />
    </div>
  );
}
