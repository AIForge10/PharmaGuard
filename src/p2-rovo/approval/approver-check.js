// Area: Rovo agents
// May this user approve? Runs before an approval is saved, so someone without access can't lock a plan for everyone
// else. The rule itself is the records module's (src/p4-records/permissions.js): the approver must be able to create, link and comment on
// issues in the seeded shortage project. Throws with a readable reason when the answer is no or Jira can't say.
import { resolveProject } from '../../p4-records/seed/seed-network.js';
import { requireApproverAccess } from '../../p4-records/permissions.js';

export function makeApproverCheck({ client, kv }) {
  return async function checkApprover(accountId) {
    const project = await resolveProject({ client, kv });
    await requireApproverAccess({ client, accountId, project });
  };
}
