// Owner: P2 · shared wiring
// Forge entry point: re-exports every handler named in manifest.yml (`handler: index.<name>`).
// Wiring only, no logic. Each owner adds their exports in their own section.

// ---- P2 · Rovo actions ----
export { whoRunsOutNext } from './p2-rovo/actions/who-runs-out-next.js';
export { daysOfSupply } from './p2-rovo/actions/days-of-supply.js';
export { findTransfer } from './p2-rovo/actions/find-transfer.js';
export { checkPolicy } from './p2-rovo/actions/check-policy.js';
export { approvePlanAction, approvePlanForResolver } from './p2-rovo/actions/approve-plan.js';

// ---- P3 · data and solver ----
// (fda-refresh scheduled trigger, solver: added by P3)

// ---- P4 · Atlassian records ----
export { recordApprovedPlan, P4_WRITERS, P4_RESOLVER_FUNCTIONS, p4DevWebtrigger } from './p4-records/handlers.js';

// ---- P1 · command map resolver ----
// (resolver for jira:globalPage: added when the map is wired)
