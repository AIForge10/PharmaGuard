// Owner: Shared (P2+P3)
// Single list of Forge storage keys, so no two parts write the same key. Add your section; don't rename others'.

// ---- P2 · approvals ----
// One record per approved transfer plan (shape: src/p2-rovo/approval/README.md).
export const approvalKey = (planId) => `approval:${planId}`;

// ---- P3 · network, inventory, FDA snapshot, archive, plans ----
// TODO(P3)

// ---- Shared · event log ----
// TODO(Shared)
