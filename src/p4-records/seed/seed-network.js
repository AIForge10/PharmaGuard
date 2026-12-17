// Owner: P4 · Records and launch
// Seed button backend. Sets up a fresh site in idempotent, resumable steps:
//   network     -> data/seed network + inventory into Forge storage (p4:network)
//   space       -> Confluence space PGPOL
//   policyPages -> the four data/policies pages under "PharmaGuard Sample Policies"
//   project     -> JSM project PGS (falls back to a plain Jira project when the site has no JSM)
//   issueTypes  -> which issue types to use for incidents and transfer tasks
// Each step finds what already exists before creating anything, so running the seed twice creates nothing new.
// The caller (map resolver) repeats runSeed() until { done: true }, which keeps each call short.
import { POLICY_PAGES } from '../../p2-rovo/verifier/policy-pages.generated.js';
import { P4_KEYS } from '../../shared/storage-keys.js';
import { errorMessage, expectOk } from '../http.js';
import { requireSiteAdmin } from '../permissions.js';
import { markdownPolicyId, markdownTitle, markdownToStorage } from '../confluence/markdown-to-storage.js';
import { CONFLUENCE_SPACE, INCIDENT_TYPE_PREFERENCE, JIRA_PROJECT, POLICY_PARENT_TITLE, PROJECT_TEMPLATES, TASK_TYPE_PREFERENCE } from '../config.js';
import { SEED_INVENTORY, SEED_NETWORK } from './seed-data.generated.js';

export const SEED_STEPS = ['network', 'space', 'policyPages', 'project', 'issueTypes'];
// Steps that create things on the site as the app: the user running the seed must be a Jira admin.
const SITE_WRITE_STEPS = new Set(['space', 'policyPages', 'project']);
const TIME_BUDGET_MS = 15000;

export async function getSeedState(kv) {
  return (await kv.get(P4_KEYS.seedState)) ?? { completed: [], errors: [] };
}

/** Forgets the seed pointers so the next run re-checks everything. Deletes nothing on the site. */
export async function resetSeedState(kv) {
  await kv.delete(P4_KEYS.seedState);
  return getSeedState(kv);
}

export async function runSeed({ client, kv, accountId, now = Date.now }) {
  const started = now();
  const state = await getSeedState(kv);
  state.errors = [];
  const log = [];
  let adminChecked = false;

  for (const step of SEED_STEPS) {
    if (state.completed.includes(step)) continue;
    if (now() - started > TIME_BUDGET_MS) break;
    try {
      if (SITE_WRITE_STEPS.has(step) && !adminChecked) {
        await requireSiteAdmin({ client, accountId });
        adminChecked = true;
      }
      const info = await STEPS[step]({ client, kv, state, accountId });
      state.completed.push(step);
      log.push({ step, ok: true, info });
    } catch (err) {
      state.errors.push({ step, message: err.message });
      log.push({ step, ok: false, message: err.message });
      break; // later steps depend on earlier ones
    }
  }

  state.updatedAt = new Date(now()).toISOString();
  const done = SEED_STEPS.every((s) => state.completed.includes(s));
  if (done && !state.seededAt) state.seededAt = state.updatedAt;
  await kv.set(P4_KEYS.seedState, state);

  return {
    done,
    failed: state.errors.length > 0,
    progress: { completed: state.completed.length, total: SEED_STEPS.length },
    next: SEED_STEPS.find((s) => !state.completed.includes(s)) ?? null,
    log,
    state,
  };
}

// ---------------- steps ----------------

async function network({ kv }) {
  await kv.set(P4_KEYS.network, { network: SEED_NETWORK, inventory: SEED_INVENTORY, seededAt: new Date().toISOString() });
  return { hospitals: SEED_NETWORK.hospitals.length, routes: SEED_NETWORK.routes.length };
}

async function space({ client, state }) {
  let found = await findSpace(client, CONFLUENCE_SPACE.key);
  if (!found) {
    const v2 = await client.confluence(client.route`/wiki/api/v2/spaces`, {
      method: 'POST',
      body: { key: CONFLUENCE_SPACE.key, name: CONFLUENCE_SPACE.name, description: { value: CONFLUENCE_SPACE.description, representation: 'plain' } },
    });
    if (!v2.ok) throw new Error(`Create Confluence space ${CONFLUENCE_SPACE.key} failed (${errorMessage(v2)})`);
    found = await findSpace(client, CONFLUENCE_SPACE.key);
    if (!found) throw new Error('The Confluence space was created but cannot be read back yet. Run the seed again.');
  }
  state.space = { id: String(found.id), key: found.key, homepageId: found.homepageId ? String(found.homepageId) : null };
  return state.space;
}

async function policyPages({ client, state }) {
  state.pages ??= {};
  if (!state.pages.parent) {
    const parent = await ensurePage(client, {
      spaceId: state.space.id,
      parentId: state.space.homepageId,
      title: POLICY_PARENT_TITLE,
      storage: policyParentStorage(),
    });
    state.pages.parent = String(parent.id);
  }
  state.pages.policies ??= {};
  for (const { file, markdown } of POLICY_PAGES) {
    const policyId = markdownPolicyId(markdown) ?? file;
    if (state.pages.policies[policyId]) continue;
    const page = await ensurePage(client, {
      spaceId: state.space.id,
      parentId: state.pages.parent,
      title: markdownTitle(markdown) ?? file,
      storage: markdownToStorage(markdown),
    });
    state.pages.policies[policyId] = { pageId: String(page.id), title: page.title, file };
  }
  return { pages: Object.keys(state.pages.policies).length };
}

async function project({ client, state, accountId }) {
  const existing = await client.jira(client.route`/rest/api/3/project/${JIRA_PROJECT.key}`);
  if (existing.ok) {
    state.project = projectSummary(existing.data, { reused: true });
    return state.project;
  }
  if (!accountId) throw new Error('Creating the project needs a signed-in user as project lead. Run the seed from the map, or pass ?lead=<accountId> to the dev webtrigger.');

  const tried = [];
  for (const tpl of PROJECT_TEMPLATES) {
    const res = await client.jira(client.route`/rest/api/3/project`, {
      method: 'POST',
      body: {
        key: JIRA_PROJECT.key,
        name: JIRA_PROJECT.name,
        description: JIRA_PROJECT.description,
        leadAccountId: accountId,
        assigneeType: 'UNASSIGNED',
        projectTypeKey: tpl.projectTypeKey,
        projectTemplateKey: tpl.projectTemplateKey,
      },
    });
    if (res.ok) {
      const created = expectOk(await client.jira(client.route`/rest/api/3/project/${JIRA_PROJECT.key}`), 'Read the new project');
      state.project = projectSummary(created, { reused: false, templateKey: tpl.projectTemplateKey });
      return state.project;
    }
    tried.push(`${tpl.projectTemplateKey}: ${errorMessage(res)}`);
    if (res.status === 401 || res.status === 403) break; // permission problem, other templates won't help
  }
  throw new Error(`Could not create Jira project ${JIRA_PROJECT.key}. Tried:\n${tried.join('\n')}`);
}

async function issueTypes({ client, state }) {
  const meta = expectOk(await client.jira(client.route`/rest/api/3/issue/createmeta/${state.project.key}/issuetypes`), 'Read issue types');
  const usable = (meta.issueTypes ?? meta.values ?? []).filter((t) => !t.subtask);
  if (!usable.length) throw new Error(`Project ${state.project.key} has no issue types PharmaGuard can use.`);
  const pick = (prefs) => prefs.map((n) => usable.find((t) => t.name.toLowerCase() === n)).find(Boolean) ?? usable[0];
  const incident = pick(INCIDENT_TYPE_PREFERENCE);
  const task = pick(TASK_TYPE_PREFERENCE);
  state.issueTypes = { incident: { id: String(incident.id), name: incident.name }, task: { id: String(task.id), name: task.name } };
  return state.issueTypes;
}

const STEPS = { network, space, policyPages, project, issueTypes };

// ---------------- helpers (also used by the incident brief) ----------------

export async function findSpace(client, key) {
  const res = await client.confluence(client.route`/wiki/api/v2/spaces?keys=${key}`);
  if (!res.ok) throw new Error(`Look up Confluence space ${key} failed (${errorMessage(res)})`);
  return res.data?.results?.[0] ?? null;
}

export async function findPage(client, { spaceId, title }) {
  const res = await client.confluence(client.route`/wiki/api/v2/pages?space-id=${spaceId}&title=${title}&status=current`);
  return res.ok ? (res.data?.results?.[0] ?? null) : null;
}

export async function ensurePage(client, { spaceId, parentId, title, storage }) {
  const found = await findPage(client, { spaceId, title });
  if (found) return found;
  const body = { spaceId, status: 'current', title, body: { representation: 'storage', value: storage } };
  if (parentId) body.parentId = parentId;
  return expectOk(await client.confluence(client.route`/wiki/api/v2/pages`, { method: 'POST', body }), `Create page "${title}"`);
}

function projectSummary(p, { reused, templateKey = null }) {
  return {
    id: String(p.id),
    key: p.key,
    name: p.name,
    projectTypeKey: p.projectTypeKey,
    kind: p.projectTypeKey === 'service_desk' ? 'jsm' : 'jira',
    reused,
    templateKey,
  };
}

function policyParentStorage() {
  return (
    '<ac:structured-macro ac:name="info"><ac:rich-text-body><p><strong>Sample policies.</strong> Synthetic content written ' +
    'for the PharmaGuard demo, describing a fictional health network. Not real clinical, legal or regulatory guidance.</p>' +
    '</ac:rich-text-body></ac:structured-macro>' +
    "<p>PharmaGuard's Policy Verifier applies the rules tables on these pages and cites the section behind every blocked " +
    'or allowed transfer. A pharmacist approves every transfer.</p><ac:structured-macro ac:name="children" />'
  );
}
