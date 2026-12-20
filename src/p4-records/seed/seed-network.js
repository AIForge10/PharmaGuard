// Owner: P4 · Records and launch
// Seed button backend. Sets up a fresh site in idempotent, resumable steps:
//   network     -> data/seed network + inventory into Forge storage (p4:network)
//   space       -> Confluence space PGPOL
//   policyPages -> the four data/policies pages under "PharmaGuard Sample Policies"
//   project     -> JSM project PGS (falls back to a plain Jira project when the site has no JSM)
//   issueTypes  -> which issue types to use for incidents and transfer tasks
// Each step finds what already exists before creating anything, so running the seed twice creates nothing new.
// The caller (map resolver) repeats runSeed() until { done: true }, which keeps each call short.
// When the bundled policy text changes, policyPages counts as not done again and updates the pages on the site,
// except a page someone else has edited there: that hospital's edit is kept, and the step reports it.
import { createHash } from 'node:crypto';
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
// Time for one seed call. The map passes nothing (15 s); the Rovo action passes less, because Rovo actions should
// finish in about 10 s (docs/platform-rules.md rule 12). A step that starts inside the budget runs to the end.
export const TIME_BUDGET_MS = 15000;

export async function getSeedState(kv) {
  const state = (await kv.get(P4_KEYS.seedState)) ?? { completed: [], errors: [] };
  if (state.completed.includes('policyPages') && policyPagesOutdated(state)) {
    state.completed = state.completed.filter((s) => s !== 'policyPages');
  }
  return state;
}

const policyHash = (markdown) => createHash('sha256').update(markdown).digest('hex').slice(0, 16);

function bundledPolicies() {
  return POLICY_PAGES.map(({ file, markdown }) => ({
    file,
    markdown,
    policyId: markdownPolicyId(markdown) ?? file,
    title: markdownTitle(markdown) ?? file,
    hash: policyHash(markdown),
  }));
}

/** True when a seeded policy page was written from older bundled text than this build has (#85). */
export function policyPagesOutdated(state) {
  if (state.confluence?.available === false) return false;
  return bundledPolicies().some((p) => state.pages?.policies?.[p.policyId]?.hash !== p.hash);
}

/** Forgets the seed pointers so the next run re-checks everything. Deletes nothing on the site. */
export async function resetSeedState(kv) {
  await kv.delete(P4_KEYS.seedState);
  return getSeedState(kv);
}

export async function runSeed({ client, kv, accountId, now = Date.now, budgetMs = TIME_BUDGET_MS }) {
  const started = now();
  const state = await getSeedState(kv);
  state.errors = [];
  const log = [];
  let adminChecked = false;
  let spaceLookedUp = false;
  // A Jira-only seed can finish without Confluence. On a later explicit seed
  // request, retry those two steps after checking admin access.
  const retryConfluence = state.confluence?.available === false;

  for (const step of SEED_STEPS) {
    const retrySpace = retryConfluence && step === 'space';
    if (state.completed.includes(step) && !retrySpace) continue;
    if (now() - started > budgetMs) break;
    try {
      if (SITE_WRITE_STEPS.has(step) && !adminChecked) {
        await requireSiteAdmin({ client, accountId });
        adminChecked = true;
      }
      if (step === 'space') spaceLookedUp = true;
      if (retrySpace) state.completed = state.completed.filter((s) => s !== 'space' && s !== 'policyPages');
      // A site seeded before a policy change has `space` done and only `policyPages` pending. If Confluence became
      // unavailable since (#98), detect that before touching the old pages/pointers, and finish with Jira only.
      if (step === 'policyPages' && !spaceLookedUp && state.completed.includes('space') && state.confluence?.available !== false) {
        const lookup = await lookupSpace(client, CONFLUENCE_SPACE.key);
        spaceLookedUp = true;
        if (!lookup.available) {
          markConfluenceUnavailable(state, lookup.reason);
          state.completed = SEED_STEPS.filter((s) => s === 'space' || s === 'policyPages' || state.completed.includes(s));
          log.push({ step: 'space', ok: true, info: { skipped: true, reason: lookup.reason } });
          log.push({ step: 'policyPages', ok: true, info: { skipped: true, reason: lookup.reason } });
          continue;
        }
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

  state.completed = SEED_STEPS.filter((s) => state.completed.includes(s));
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

function markConfluenceUnavailable(state, reason) {
  state.confluence = { available: false, reason };
  delete state.space;
  delete state.pages;
}

async function space({ client, state }) {
  const lookup = await lookupSpace(client, CONFLUENCE_SPACE.key);
  if (!lookup.available) {
    // PharmaGuard isn't installed in Confluence on this site (e.g. a free Marketplace install is Jira-only).
    // Skip the policy pages; the agent falls back to its bundled sample policies.
    markConfluenceUnavailable(state, lookup.reason);
    return { skipped: true, reason: lookup.reason };
  }
  state.confluence = { available: true };
  let found = lookup.space;
  if (!found) {
    const v2 = await client.confluence(client.route`/wiki/api/v2/spaces`, {
      method: 'POST',
      body: { key: CONFLUENCE_SPACE.key, name: CONFLUENCE_SPACE.name, description: { value: CONFLUENCE_SPACE.description, representation: 'plain' } },
    });
    if (!v2.ok) throw new Error(`Create Confluence space ${CONFLUENCE_SPACE.key} failed (${errorMessage(v2)})`);
    found = await findSpace(client, CONFLUENCE_SPACE.key);
    if (!found) throw new Error('The Confluence space was created but cannot be read back yet. Run the seed again.');
  }
  if (state.space?.id !== String(found.id)) delete state.pages;
  state.space = spaceSummary(found);
  return state.space;
}

async function policyPages({ client, state }) {
  if (state.confluence?.available === false) return { skipped: true, reason: 'PharmaGuard is not installed in Confluence on this site' };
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
  const created = [];
  const updated = [];
  const kept = [];
  for (const { file, markdown, policyId, title, hash } of bundledPolicies()) {
    const record = state.pages.policies[policyId];
    if (record?.hash === hash) continue;
    const storage = markdownToStorage(markdown);
    const found = await findPage(client, { spaceId: state.space.id, title, bodyFormat: 'storage' });
    let page = found;
    if (!found) {
      page = await ensurePage(client, { spaceId: state.space.id, parentId: state.pages.parent, title, storage });
      created.push(policyId);
    } else if (record?.version !== found.version?.number && editedByOthers(found)) {
      kept.push(policyId);
    } else if (found.body?.storage?.value !== storage) {
      page = await updatePage(client, found, { title, storage, message: 'PharmaGuard seed: updated to the current sample policy' });
      updated.push(policyId);
    }
    state.pages.policies[policyId] = {
      pageId: String(page.id),
      title: page.title ?? title,
      file,
      hash,
      ...(kept.includes(policyId) ? { version: record?.version, kept: true } : { version: page.version?.number ?? 1 }),
    };
  }
  return { pages: Object.keys(state.pages.policies).length, created, updated, kept };
}

/**
 * A page whose latest version is not the seed's own and is by someone other than its creator was edited on the site
 * (for example a hospital changed a rules table). The seed doesn't overwrite it; the Verifier still checks that page
 * is complete.
 */
const editedByOthers = (page) => Boolean(page.authorId && page.version?.authorId && page.version.authorId !== page.authorId);

async function updatePage(client, page, { title, storage, message }) {
  const number = (page.version?.number ?? 1) + 1;
  return expectOk(
    await client.confluence(client.route`/wiki/api/v2/pages/${page.id}`, {
      method: 'PUT',
      body: { id: String(page.id), status: 'current', title, body: { representation: 'storage', value: storage }, version: { number, message } },
    }),
    `Update page "${title}"`
  );
}

async function project({ client, state, accountId }) {
  const existing = await client.jira(client.route`/rest/api/3/project/${JIRA_PROJECT.key}`);
  if (existing.ok) {
    state.project = projectSummary(existing.data, { reused: true });
    return state.project;
  }
  if (!accountId) throw new Error('Creating the project needs a signed-in user as project lead. Run the seed from the map or by asking the PharmaGuard agent in Rovo, or pass ?lead=<accountId> to the dev webtrigger.');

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
  state.issueTypes = await pickIssueTypes(client, state.project.key);
  return state.issueTypes;
}

const STEPS = { network, space, policyPages, project, issueTypes };

// ---------------- helpers (also used by the incident brief) ----------------

export const NOT_SEEDED =
  'Seed the demo hospital network first: this site has not been seeded yet (no PharmaGuard shortage project PGS). Ask the PharmaGuard agent in Rovo to seed the demo network, or run "Seed demo hospital network" on the map.';

async function findProject(client) {
  const res = await client.jira(client.route`/rest/api/3/project/${JIRA_PROJECT.key}`);
  if (res.status === 404) throw new Error(NOT_SEEDED);
  return projectSummary(expectOk(res, `Look up project ${JIRA_PROJECT.key}`), { reused: true });
}

/** The approval check only needs the Jira project, including from an unseeded installation. */
export async function resolveProject({ client, kv }) {
  const seed = await getSeedState(kv);
  return seed.project ?? findProject(client);
}

/**
 * Where P4 writes: the shortage project, its issue types and the policy space (null when Confluence isn't available).
 * Uses this installation's seed state when it has one. Otherwise (for example the Confluence installation, which has
 * its own storage) it finds what the seed created on the site by key, so either PharmaGuard agent can write records.
 */
export async function resolveSite({ client, kv, includeSpace = true }) {
  const seed = await getSeedState(kv);
  const seededHere = Boolean(seed.project && seed.issueTypes);
  const project = seed.project ?? await findProject(client);
  const issueTypes = seededHere ? seed.issueTypes : await pickIssueTypes(client, project.key);
  // Availability can change after seeding, including when an admin adds Confluence.
  const lookup = includeSpace ? await lookupSpace(client, CONFLUENCE_SPACE.key) : null;
  const space = lookup?.available && lookup.space ? spaceSummary(lookup.space) : null;
  return { project, issueTypes, space, from: seededHere ? 'seed' : 'site' };
}

export async function pickIssueTypes(client, projectKey) {
  const meta = expectOk(await client.jira(client.route`/rest/api/3/issue/createmeta/${projectKey}/issuetypes`), 'Read issue types');
  const usable = (meta.issueTypes ?? meta.values ?? []).filter((t) => !t.subtask);
  if (!usable.length) throw new Error(`Project ${projectKey} has no issue types PharmaGuard can use.`);
  const pick = (prefs) => prefs.map((n) => usable.find((t) => t.name.toLowerCase() === n)).find(Boolean) ?? usable[0];
  const incident = pick(INCIDENT_TYPE_PREFERENCE);
  const task = pick(TASK_TYPE_PREFERENCE);
  return { incident: { id: String(incident.id), name: incident.name }, task: { id: String(task.id), name: task.name } };
}

/**
 * Finds a Confluence space by key. { available: false } when PharmaGuard can't reach Confluence on this site
 * (401/403/404 from the spaces API, e.g. "The app is not installed on this instance").
 */
export async function lookupSpace(client, key) {
  const res = await client.confluence(client.route`/wiki/api/v2/spaces?keys=${key}`);
  if (res.ok) return { available: true, space: res.data?.results?.[0] ?? null };
  if ([401, 403, 404].includes(res.status)) return { available: false, reason: errorMessage(res) };
  throw new Error(`Look up Confluence space ${key} failed (${errorMessage(res)})`);
}

const spaceSummary = (s) => ({ id: String(s.id), key: s.key, homepageId: s.homepageId ? String(s.homepageId) : null });

export async function findSpace(client, key) {
  const res = await client.confluence(client.route`/wiki/api/v2/spaces?keys=${key}`);
  if (!res.ok) throw new Error(`Look up Confluence space ${key} failed (${errorMessage(res)})`);
  return res.data?.results?.[0] ?? null;
}

export async function findPage(client, { spaceId, title, bodyFormat }) {
  const res = bodyFormat
    ? await client.confluence(client.route`/wiki/api/v2/pages?space-id=${spaceId}&title=${title}&status=current&body-format=${bodyFormat}`)
    : await client.confluence(client.route`/wiki/api/v2/pages?space-id=${spaceId}&title=${title}&status=current`);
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
