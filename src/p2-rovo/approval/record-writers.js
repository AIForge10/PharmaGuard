// Owner: P2 · Rovo agents
// The seam between approval (P2) and the Ops Coordinator (P4), which writes the JSM incident, the Jira transfer tasks
// and the Confluence brief.
//
// P4 hand-off (docs/handoffs.md, Dec 15): export from src/p4-records/ a function
//   recordApprovedPlan(approval) → { incident: { key, url }, tasks: [{ key, url, from, to }], brief: { id, url } }
// where `approval` is the record approve-plan stores (see approval/README.md). Then replace PENDING_WRITERS below
// with that function. approve-plan calls it once, after the approval is saved.

export const PENDING_WRITERS = {
  async recordApprovedPlan() {
    return {
      status: 'waiting-for-p4',
      message: "Approval saved. The JSM incident, Jira transfer tasks and Confluence brief are written once P4's Coordinator is connected.",
    };
  },
};
