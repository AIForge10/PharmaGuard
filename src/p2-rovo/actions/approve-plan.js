// Area: Rovo agents
// Rovo action `approve-plan` (actionVerb CREATE: Rovo asks the user to confirm before it runs) and the same approval
// for the map's Approve button. The approving user always comes from Forge's context, never from the inputs.
import { repairBrief } from '../approval/repair-brief.js';
import { approvePlan } from '../approval/approve-plan.js';
import { makeApproverCheck } from '../approval/approver-check.js';
import { userTimeZone } from '../approval/local-time.js';
import { kvsStore } from '../approval/kvs-store.js';
import { forgeClient } from '../../p4-records/forge-client.js';
import { P4_WRITERS } from '../../p4-records/handlers.js'; // records hand-off: JSM incident, Jira tasks, Confluence brief

const accountIdOf = (context) => context?.accountId ?? context?.principal?.accountId;

// Both entry points go through here, so neither can skip the approver check.
function approve({ planId, context, channel }) {
  const client = forgeClient({ allowUser: true });
  const checkApprover = makeApproverCheck({ client, kv: kvsStore });
  const timeZoneOf = (accountId) => userTimeZone(client, accountId);
  return approvePlan({ planId, approverAccountId: accountIdOf(context), channel, store: kvsStore, writers: P4_WRITERS, checkApprover, timeZoneOf });
}

export async function approvePlanAction(payload = {}, context) {
  return approve({ planId: payload.planId?.trim(), context, channel: 'rovo' });
}

// Map: in the map's resolver, `resolver.define('approvePlan', approvePlanForResolver)`; call it with { planId }.
export async function approvePlanForResolver({ payload, context }) {
  if (payload?.repairBrief === true) {
    return repairBrief({
      client: forgeClient({ allowUser: true }), kv: kvsStore, accountId: accountIdOf(context), planId: payload.planId,
    });
  }
  return approve({ planId: payload?.planId, context, channel: 'map' });
}
