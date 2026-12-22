// Area: Rovo agents
// Rovo action `seed-demo-network` (actionVerb CREATE: Rovo asks the user to confirm before it runs). The fallback for
// #35: judges can seed the synthetic demo network from Rovo chat when the map's "Seed demo hospital network" button
// isn't available. It runs the records module's seed, the same one the map runs, so:
//   - only a Jira admin can seed (records checks it before anything is created on the site; fails closed),
//   - running it again is safe: it continues where it stopped and reuses what already exists,
//   - the user always comes from Forge's context, never from the inputs.
// Rovo actions should finish in about 10 s (docs/platform-rules.md rule 12), so one call seeds for at most
// SEED_PASS_BUDGET_MS and then reports how far it got. The agent calls it again until `done` is true.
import { runSeed, SEED_STEPS } from '../../p4-records/seed/seed-network.js';
import { forgeClient, kvStore } from '../../p4-records/forge-client.js';
import { SYNTHETIC_NOTICE } from '../safety.js';

export const SEED_PASS_BUDGET_MS = 6000;

const STEP_NAMES = {
  network: 'the synthetic hospital network',
  space: 'the policy space in Confluence',
  policyPages: 'the sample policy pages',
  project: 'the shortage project in Jira',
  issueTypes: 'the shortage project issue types',
};

const accountIdOf = (context) => context?.accountId ?? context?.principal?.accountId;

/** What the seed created, in words and links, from the records module's seed state. */
function created(state = {}) {
  const parts = [];
  if (state.project?.key) {
    const kind = state.project.kind === 'jsm' ? 'Jira Service Management project' : 'Jira project';
    parts.push(`${kind} ${state.project.key}${state.project.reused ? ' (already there, reused)' : ''}`);
  }
  if (state.space?.key) parts.push(`Confluence policy space ${state.space.key} with the sample policy pages`);
  return parts;
}

/** Turns the records module's seed result into the action's answer. Pure, so it is tested without Forge. */
export function seedAnswer(r) {
  const state = r?.state ?? {};
  const progress = r?.progress ?? { completed: 0, total: SEED_STEPS.length };
  const base = { done: Boolean(r?.done), progress, next: r?.next ?? null, notice: SYNTHETIC_NOTICE };

  if (r?.failed) {
    const err = state.errors?.[0];
    const error = err?.message ?? 'The seed stopped with an unknown error.';
    return {
      ...base,
      ok: false,
      error,
      answer: `The seed stopped at ${STEP_NAMES[err?.step] ?? err?.step ?? 'a step'}: ${error} Nothing after that step was created. Running the seed again continues from there.`,
    };
  }

  const what = created(state);
  const confluenceSkipped = state.confluence?.available === false;
  const skippedNote = confluenceSkipped
    ? ' PharmaGuard could not reach Confluence on this site, so the policy pages were skipped: the agent uses its bundled sample policies, and approvals write the Jira records without a Confluence brief.'
    : '';

  if (r?.done) {
    return {
      ...base,
      ok: true,
      project: state.project ? { key: state.project.key, kind: state.project.kind } : null,
      space: state.space ? { key: state.space.key } : null,
      answer:
        `The demo hospital network is seeded (synthetic data): ${what.length ? what.join(', and ') : 'everything was already in place'}.` +
        `${skippedNote} Next: ask "Which hospital runs out next?", then "Open the shortage incident".`,
    };
  }

  return {
    ...base,
    ok: true,
    answer:
      `Seeding: ${progress.completed} of ${progress.total} steps done. Next: ${STEP_NAMES[r?.next] ?? r?.next}. ` +
      'Run seed-demo-network again to continue; it picks up where it stopped.' +
      skippedNote,
  };
}

/** Test seam: inject the seed runner. */
export function makeSeedDemoNetwork({ seed = runSeed, client = () => forgeClient({ allowUser: true }), kv = kvStore, budgetMs = SEED_PASS_BUDGET_MS } = {}) {
  return async function seedDemoNetwork(payload = {}, context) {
    const accountId = accountIdOf(context);
    if (!accountId) {
      return { ok: false, done: false, error: 'No signed-in user', answer: 'The seed needs a signed-in Jira admin. Sign in and ask again.' };
    }
    try {
      return seedAnswer(await seed({ client: client(), kv, accountId, budgetMs }));
    } catch (err) {
      const error = err?.message ?? String(err);
      return { ok: false, done: false, error, answer: `The seed could not run: ${error}` };
    }
  };
}

export const seedDemoNetwork = makeSeedDemoNetwork();
