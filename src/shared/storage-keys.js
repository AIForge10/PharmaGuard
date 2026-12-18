// Owner: Shared (P2+P3)
// Single list of Forge storage keys, so no two parts write the same key. Add your section; don't rename others'.

// ---- P2 · approvals ----
// One record per approved transfer plan (shape: src/p2-rovo/approval/README.md).
export const approvalKey = (planId) => `approval:${planId}`;

// ---- P3 · network, inventory, FDA snapshot, archive, plans ----
// Latest openFDA snapshot + its ISO timestamp (refreshed by the scheduled trigger).
export const P3_KEYS = {
  fdaSnapshot: 'p3:fda:snapshot',
  fdaLastRefresh: 'p3:fda:last-refresh',
  // Cached per-drug days-of-supply (P1 reads this when it doesn't want to recompute)
  dos: (drugId) => `p3:dos:${drugId}`,
  // Cached transfer plan (last proposed)
  plan: (drugId) => `p3:plan:${drugId}`,
  // Solver inputs preserved so the X-ray can trace any number back
  solverInputs: (planId) => `p3:solver-inputs:${planId}`,
};

// ---- Shared · event log ----
// One entry per agent event: `events:<inverted timestamp>:<event id>` (src/shared/event-log.js). Expires after 7 days.
export const EVENT_LOG = {
  prefix: 'events:',
};

// ---- P4 · seed and Atlassian records ----
export const P4_KEYS = {
  seedState: 'p4:seed', // progress + ids of the seeded project, space, pages, issue types
  network: 'p4:network', // seeded network + inventory (data/seed), read by P1/P3 once they switch from the spike
  incident: (drugId) => `p4:incident:${drugId}`, // open shortage incident for a drug
  records: (planId) => `p4:records:${planId}`, // what recordApprovedPlan wrote for a plan (makes retries safe)
};
