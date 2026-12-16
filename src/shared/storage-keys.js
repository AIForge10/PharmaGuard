// Owner: Shared (P2+P3)
// Single list of Forge storage keys, so no two parts write the same key. Add your section; don't rename others'.

// ---- P2 · approvals ----
// One record per approved transfer plan (shape: src/p2-rovo/approval/README.md).
export const approvalKey = (planId) => `approval:${planId}`;

// ---- P3 · network, inventory, FDA snapshot, archive, plans ----
// TODO(P3)

// ---- Shared · event log ----
// TODO(Shared)

// ---- P4 · seed and Atlassian records ----
export const P4_KEYS = {
  seedState: 'p4:seed', // progress + ids of the seeded project, space, pages, issue types
  network: 'p4:network', // seeded network + inventory (data/seed), read by P1/P3 once they switch from the spike
  incident: (drugId) => `p4:incident:${drugId}`, // open shortage incident for a drug
  records: (planId) => `p4:records:${planId}`, // what recordApprovedPlan wrote for a plan (makes retries safe)
};
