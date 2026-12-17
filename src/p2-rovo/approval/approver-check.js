// Owner: P2 · Rovo agents
// May this user approve? Runs before an approval is saved, so someone without access can't lock a plan for everyone
// else. The rule itself is P4's (src/p4-records/permissions.js): the approver must be able to create, link and comment on
// issues in the seeded shortage project. Throws with a readable reason when the answer is no or Jira can't say.
import { getSeedState } from '../../p4-records/seed/seed-network.js';
import { requireApproverAccess } from '../../p4-records/permissions.js';

export function makeApproverCheck({ client, kv }) {
  return async function checkApprover(accountId) {
    const { project } = await getSeedState(kv);
    if (!project) throw new Error('This site has not been seeded yet. Run "Seed demo hospital network" on the map first.');
    await requireApproverAccess({ client, accountId, project });
  };
}
