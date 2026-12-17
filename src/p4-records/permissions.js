// Owner: P4 · Records and launch
// Permission checks before P4 writes as the app (Marketplace Forge security questionnaire, question 3).
// The writers run asApp(), so Jira would not stop a user without access; we check that user first with Jira's bulk
// permissions API (POST /rest/api/3/permissions/check, scope read:permission:jira). Checks fail closed: if Jira can't
// answer, nothing is written.
import { errorMessage } from './http.js';

/** Project permissions the approver needs for the incident, transfer tasks, links and comment. */
export const APPROVER_PROJECT_PERMISSIONS = ['BROWSE_PROJECTS', 'CREATE_ISSUES', 'LINK_ISSUES', 'ADD_COMMENTS'];
/** Project permissions needed to open a shortage incident with "Trigger shortage". */
export const TRIGGER_PROJECT_PERMISSIONS = ['BROWSE_PROJECTS', 'CREATE_ISSUES'];

export class PermissionError extends Error {}

/**
 * Returns { global: Set, project: Set } of what `accountId` holds. Throws if Jira can't answer.
 * `projectId` is optional; without it only global permissions are checked.
 */
export async function bulkPermissions({ client, accountId, globalPermissions = [], projectId, projectPermissions = [] }) {
  if (!accountId) throw new PermissionError('PharmaGuard could not tell who is signed in, so it wrote nothing.');
  const body = { accountId };
  if (globalPermissions.length) body.globalPermissions = globalPermissions;
  if (projectId && projectPermissions.length) body.projectPermissions = [{ permissions: projectPermissions, projects: [Number(projectId)] }];

  const res = await client.jira(client.route`/rest/api/3/permissions/check`, { method: 'POST', body });
  if (!res.ok) {
    throw new PermissionError(`Could not check Jira permissions, so nothing was written (${errorMessage(res)}).`);
  }
  const project = new Set(
    (res.data?.projectPermissions ?? [])
      .filter((p) => !projectId || (p.projects ?? []).map(String).includes(String(projectId)))
      .map((p) => p.permission)
  );
  return { global: new Set(res.data?.globalPermissions ?? []), project };
}

/** The seed creates a project and a Confluence space, so only Jira admins may run it. */
export async function requireSiteAdmin({ client, accountId }) {
  const granted = await bulkPermissions({ client, accountId, globalPermissions: ['ADMINISTER'] });
  if (!granted.global.has('ADMINISTER')) {
    throw new PermissionError('Only a Jira admin can seed the demo network, because it creates a project and a Confluence space. Ask a site admin to run it.');
  }
}

/** Throws unless `accountId` holds every permission in `permissions` in the shortage project. */
async function requireProjectPermissions({ client, accountId, project, permissions, describe }) {
  const granted = await bulkPermissions({ client, accountId, projectId: project.id, projectPermissions: permissions });
  const missing = permissions.filter((p) => !granted.project.has(p));
  if (missing.length) throw new PermissionError(describe(missing));
}

/** The approver must be able to create, link and comment on issues in the shortage project. */
export function requireApproverAccess({ client, accountId, project }) {
  return requireProjectPermissions({
    client,
    accountId,
    project,
    permissions: APPROVER_PROJECT_PERMISSIONS,
    describe: (missing) =>
      `The approver doesn't have ${missing.join(', ')} in ${project.key}, so PharmaGuard wrote no incident, tasks or brief. ` +
      `Ask a ${project.key} project admin to grant access, then approve again.`,
  });
}

/** Whoever clicks "Trigger shortage" must be able to see and create issues in the shortage project. */
export function requireTriggerAccess({ client, accountId, project }) {
  return requireProjectPermissions({
    client,
    accountId,
    project,
    permissions: TRIGGER_PROJECT_PERMISSIONS,
    describe: (missing) =>
      `You don't have ${missing.join(', ')} in ${project.key}, so PharmaGuard didn't open a shortage incident. ` +
      `Ask a ${project.key} project admin to grant access.`,
  });
}
