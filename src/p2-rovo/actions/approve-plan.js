// Owner: P2 · Rovo agents
// Rovo action `approve-plan` (actionVerb CREATE: Rovo asks the user to confirm before it runs) and the same approval
// for the map's Approve button. The approving user always comes from Forge's context, never from the inputs.
import { approvePlan } from '../approval/approve-plan.js';
import { kvsStore } from '../approval/kvs-store.js';
import { P4_WRITERS } from '../../p4-records/handlers.js'; // P4 hand-off: JSM incident, Jira tasks, Confluence brief

const accountIdOf = (context) => context?.accountId ?? context?.principal?.accountId;

export async function approvePlanAction(payload = {}, context) {
  return approvePlan({ planId: payload.planId?.trim(), approverAccountId: accountIdOf(context), channel: 'rovo', store: kvsStore, writers: P4_WRITERS });
}

// P1: in the map's resolver, `resolver.define('approvePlan', approvePlanForResolver)`; call it with { planId }.
export async function approvePlanForResolver({ payload, context }) {
  return approvePlan({ planId: payload?.planId, approverAccountId: accountIdOf(context), channel: 'map', store: kvsStore, writers: P4_WRITERS });
}
