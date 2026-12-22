// Area: 3D map
// Resolver for the command map page (jira:globalPage `pharmaguard-command-map`). Wiring only: every function here is
// another owner's code, registered under the keys the map calls (static/command-map/src/shared/bridge-api.js
// RESOLVER_KEYS). No numbers are computed here.
//
//   p4.seedDemo, p4.seedStatus, p4.network,      P4_RESOLVER_FUNCTIONS (src/p4-records/handlers.js)
//   p4.triggerShortage, p4.agentEvents
//   approvePlan                                   Rovo approvePlanForResolver (approver comes from Forge's context)
//   p2.daysOfSupply, p2.findTransfer,             the Rovo agent's read-only Rovo actions, called with the resolver's payload.
//   p2.checkPolicy                                The map's page loads don't post to the live feed (only Rovo does).
//   p2.regionNetwork                              A sample transfer region's network (Texas, Florida, …).
import { makeResolver } from '@forge/resolver';
import { P4_RESOLVER_FUNCTIONS } from '../p4-records/handlers.js';
import { daysOfSupply } from '../p2-rovo/actions/days-of-supply.js';
import { findTransfer } from '../p2-rovo/actions/find-transfer.js';
import { checkPolicy } from '../p2-rovo/actions/check-policy.js';
import { regionNetworkForMap } from '../p2-rovo/network/region-network.js';

// Rovo actions take (payload, context); resolver functions get ({ payload, context }).
const action = (fn) => ({ payload, context }) => fn(payload ?? {}, context);

// approvePlan is passed in from src/index.js, already wrapped so the map's approval reaches the live feed.
export function mapResolverFunctions({ approvePlan }) {
  return {
    ...P4_RESOLVER_FUNCTIONS,
    approvePlan,
    'p2.daysOfSupply': action(daysOfSupply),
    'p2.findTransfer': action(findTransfer),
    'p2.checkPolicy': action(checkPolicy),
    'p2.regionNetwork': ({ payload }) => regionNetworkForMap(payload ?? {}),
  };
}

// Same @forge/resolver style as the Rovo agent's Teamwork Graph panel (src/p2-rovo/teamwork-graph/resolver.js).
export const makeMapResolver = (deps) => makeResolver(mapResolverFunctions(deps));
