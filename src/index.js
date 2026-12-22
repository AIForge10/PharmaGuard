// Area: shared wiring
// Forge entry point: re-exports every handler named in manifest.yml (`handler: index.<name>`).
// Wiring only, no logic. Each owner adds their exports in their own section.

// ---- Rovo actions ----
// Each action also posts what it found to the map's live feed (records, src/p4-records/realtime/). withAgentEvent passes
// the same arguments and returns the same result; a feed failure never changes the answer.
import { whoRunsOutNext as whoRunsOutNextAction } from './p2-rovo/actions/who-runs-out-next.js';
import { daysOfSupply as daysOfSupplyAction } from './p2-rovo/actions/days-of-supply.js';
import { findTransfer as findTransferAction } from './p2-rovo/actions/find-transfer.js';
import { checkPolicy as checkPolicyAction } from './p2-rovo/actions/check-policy.js';
import { approvePlanAction as approveFromRovo, approvePlanForResolver as approveFromMap } from './p2-rovo/actions/approve-plan.js';
import { fdaShortageStatus as fdaShortageStatusAction, openShortageIncident as openShortageIncidentAction } from './p2-rovo/actions/open-shortage-incident.js';
import { seedDemoNetwork as seedDemoNetworkAction } from './p2-rovo/actions/seed-demo-network.js';
import { AGENT_EVENTS, withAgentEvent } from './p4-records/realtime/agent-events.js';

export const whoRunsOutNext = withAgentEvent(whoRunsOutNextAction, AGENT_EVENTS.whoRunsOutNext);
export const daysOfSupply = withAgentEvent(daysOfSupplyAction, AGENT_EVENTS.daysOfSupply);
export const findTransfer = withAgentEvent(findTransferAction, AGENT_EVENTS.findTransfer);
export const checkPolicy = withAgentEvent(checkPolicyAction, AGENT_EVENTS.checkPolicy);
export const approvePlanAction = withAgentEvent(approveFromRovo, AGENT_EVENTS.approvePlan);
export const approvePlanForResolver = withAgentEvent(approveFromMap, AGENT_EVENTS.approvePlan);
export const fdaShortageStatus = withAgentEvent(fdaShortageStatusAction, AGENT_EVENTS.fdaShortageStatus);
export const openShortageIncident = withAgentEvent(openShortageIncidentAction, AGENT_EVENTS.openShortageIncident);
export const seedDemoNetwork = withAgentEvent(seedDemoNetworkAction, AGENT_EVENTS.seedDemo);

// ---- data and solver ----
export { default as fdaRefresh, refreshFdaSnapshot } from './p3-data-solver/scout/fda-refresh.js';
export { p3DevWebtrigger } from './p3-data-solver/scout/dev-webtrigger.js';
// Solver, days-of-supply and X-ray are imported by the Rovo agent's actions directly from the p3-data-solver
// modules; they don't need top-level Forge handlers of their own.

// ---- Atlassian records ----
export { recordApprovedPlan, P4_WRITERS, P4_RESOLVER_FUNCTIONS, p4DevWebtrigger } from './p4-records/handlers.js';

// ---- command map resolver ----
// Resolver for jira:globalPage (manifest `resolver` function): the records module's functions, approvePlan and the Rovo agent's read actions.
import { makeMapResolver } from './p1-map/resolver.js';

export const resolver = makeMapResolver({ approvePlan: approvePlanForResolver });
