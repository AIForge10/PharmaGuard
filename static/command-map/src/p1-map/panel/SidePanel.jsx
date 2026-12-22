// Area: 3D map
// The side panel: one place with everything a pharmacy lead needs to decide, in the order they decide it.
//   1 Timeline        what happens over the next days, with and without the plan (DoNothingSlider)
//   2 Hospitals       who runs out and when (HospitalList)
//   3 Transfers       what the plan moves (PlanTable)
//   4 Policy checks   why the plan looks like this: blocked routes, rules, sources (PolicyChecks)
//   5 Approval        what approving does, and the Approve button (ApprovalSection)
//   (live mode)       Setup: the records module's seed checklist and Trigger shortage, passed in as `setup`
//   (live mode)       Live agent feed: the records module's feed, passed in as `feed`
import React from 'react';
import { useMapStore } from '../../store/useMapStore.js';
import DoNothingSlider from '../sliders/DoNothingSlider.jsx';
import HospitalList from './HospitalList.jsx';
import PlanTable from './PlanTable.jsx';
import PolicyChecks from './PolicyChecks.jsx';
import ApprovalSection from './ApprovalSection.jsx';
import './plan-table.css';

export function PanelSection({ n, title, hint, aside, children, testId }) {
  return (
    <section className="pg-section" data-testid={testId} aria-labelledby={`pg-section-${n}`}>
      <header className="pg-section-head">
        <span className="pg-section-n" aria-hidden="true">{n}</span>
        <h2 id={`pg-section-${n}`} className="pg-section-title">{title}</h2>
        {aside && <span className="pg-section-aside">{aside}</span>}
      </header>
      {hint && <p className="pg-section-hint">{hint}</p>}
      {children}
    </section>
  );
}

export default function SidePanel({ store = useMapStore, api, setup = null, feed = null }) {
  const plan = store((s) => s.plan);
  const ready = store((s) => s.status === 'ready');
  const hasPlan = Boolean(plan?.planId);
  const planApproved = plan?.status === 'approved';

  return (
    <>
      <PanelSection n={1} title="Timeline" hint="Drag to look ahead. Compare doing nothing with the plan." testId="pg-section-timeline">
        <DoNothingSlider store={store} />
      </PanelSection>
      {ready && (
        <PanelSection n={2} title="Hospitals" hint="Lowest supply first. Click one to fly to it." testId="pg-section-hospitals">
          <HospitalList store={store} />
        </PanelSection>
      )}
      {hasPlan && (
        <PanelSection
          n={3}
          title="Transfers"
          aside={<span className={`pg-chip ${planApproved ? 'pg-chip--green' : 'pg-chip--plan'}`}>{planApproved ? 'Approved' : 'Proposal'}</span>}
          hint="Computed by the solver from your stock and policies."
          testId="pg-section-transfers"
        >
          <PlanTable store={store} />
        </PanelSection>
      )}
      {hasPlan && (
        <PanelSection n={4} title="Policy checks" testId="pg-section-policy">
          <PolicyChecks store={store} />
        </PanelSection>
      )}
      <PanelSection n={hasPlan ? 5 : 3} title="Approval" testId="pg-section-approval">
        <ApprovalSection store={store} api={api} />
      </PanelSection>
      {setup && (
        <PanelSection n={(hasPlan ? 6 : 4)} title="Setup" testId="pg-section-setup">
          {setup}
        </PanelSection>
      )}
      {feed && (
        <PanelSection n={(hasPlan ? 6 : 4) + (setup ? 1 : 0)} title="Live agent feed" testId="pg-section-live">
          {feed}
        </PanelSection>
      )}
    </>
  );
}
