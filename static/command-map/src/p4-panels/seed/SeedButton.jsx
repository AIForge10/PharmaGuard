// Owner: P4 · Records and launch
// First-run panel: "Seed demo hospital network", then "Trigger shortage".
// Backend: P4_RESOLVER_FUNCTIONS in src/p4-records/handlers.js. P1 registers them on the global page's resolver:
//   for (const [name, fn] of Object.entries(P4_RESOLVER_FUNCTIONS)) resolver.define(name, fn);
// Every invoke is wrapped: a thrown error (network, resolver crash) is shown and the buttons stay usable.
// The safety notice is the page footer's (App.jsx); the panel doesn't repeat it.
import React, { useEffect, useState } from 'react';
import { invoke } from '@forge/bridge';

const STEPS = {
  network: 'Hospital network (synthetic)',
  space: 'Policy space in Confluence',
  policyPages: 'Sample policy pages',
  project: 'Shortage project in Jira Service Management',
  issueTypes: 'Incident and task types',
};
const allDone = (completed) => Object.keys(STEPS).every((s) => completed.includes(s));

/** invoke() that never throws: returns { ok: false, error } instead. */
async function call(name, payload) {
  try {
    const r = await invoke(name, payload);
    return r ?? { ok: false, error: `No response from ${name}.` };
  } catch (err) {
    return { ok: false, error: err?.message ?? String(err) };
  }
}

export default function SeedButton({ onSeeded, onIncident }) {
  const [checking, setChecking] = useState(true);
  const [busy, setBusy] = useState(null); // null | 'seeding' | 'triggering'
  const [completed, setCompleted] = useState([]);
  const [confluenceSkipped, setConfluenceSkipped] = useState(false);
  const [projectKind, setProjectKind] = useState(null);
  const [incident, setIncident] = useState(null);
  const [error, setError] = useState(null);
  const seeded = allDone(completed);
  // The seed reports policy pages as not done when this build's sample policies are newer than the pages on the site.
  const policiesOutdated = !seeded && Object.keys(STEPS).every((s) => s === 'policyPages' || completed.includes(s));
  const jiraReady = completed.includes('project') && completed.includes('issueTypes');

  useEffect(() => {
    call('p4.seedStatus').then((r) => {
      if (r.ok) {
        setCompleted(r.state?.completed ?? []);
        setConfluenceSkipped(r.state?.confluence?.available === false);
        setProjectKind(r.state?.project?.kind ?? null);
      } else {
        setError(`Couldn't read the seed status: ${r.error}`);
      }
      setChecking(false);
    });
  }, []);

  async function seed(intent = 'seed') {
    setBusy('seeding');
    setError(null);
    try {
      for (let round = 0; round < 10; round++) {
        const r = await call('p4.seedDemo');
        if (!r.ok) return setError(r.error);
        setCompleted(r.state.completed);
        setConfluenceSkipped(r.state.confluence?.available === false);
        if (r.failed) return setError(r.state.errors.map((e) => `${STEPS[e.step] ?? e.step}: ${e.message}`).join('\n'));
        if (r.done) {
          setProjectKind(r.state.project?.kind ?? null);
          if (r.state.confluence?.available === false && intent !== 'seed') {
            const reason = r.state.confluence.reason ? `: ${r.state.confluence.reason}` : '';
            setError(
              intent === 'policy-update'
                ? `Sample policy pages were not updated. Confluence is unavailable${reason}. PharmaGuard is using the bundled sample policies.`
                : `Confluence setup could not be completed. Confluence is unavailable${reason}. PharmaGuard is using the bundled sample policies.`
            );
          }
          onSeeded?.(r.state);
          return;
        }
      }
      setError('Seeding took too many rounds. Click Seed again to continue.');
    } finally {
      setBusy(null);
    }
  }

  async function trigger() {
    setBusy('triggering');
    setError(null);
    try {
      const r = await call('p4.triggerShortage', {});
      if (!r.ok) return setError(r.error);
      setIncident(r.incident);
      onIncident?.(r.incident);
    } finally {
      setBusy(null);
    }
  }

  if (checking) return null;

  return (
    <div className="pg-setup" style={{ maxWidth: 440 }}>
      {(!seeded || confluenceSkipped) && (
        <button
          type="button"
          className="pg-button pg-button-primary"
          data-tour="seed"
          onClick={() => seed(seeded ? 'retry' : policiesOutdated ? 'policy-update' : 'seed')}
          disabled={busy !== null}
        >
          {busy === 'seeding' ? 'Seeding…' : seeded ? 'Retry Confluence setup' : policiesOutdated ? 'Update sample policy pages' : 'Seed demo hospital network'}
        </button>
      )}
      <ul className="pg-setup-steps" aria-label="Setup checklist">
        {Object.entries(STEPS).map(([key, label]) => (
          <li key={key} className={completed.includes(key) ? 'pg-setup-done' : undefined}>
            {confluenceSkipped && ['space', 'policyPages'].includes(key)
              ? 'Skipped:'
              : completed.includes(key) ? '✓' : '○'} {label}
          </li>
        ))}
      </ul>
      {confluenceSkipped && <p>Confluence is unavailable. You can use Jira with the bundled sample policies and retry Confluence setup when it becomes available.</p>}
      {projectKind === 'jira' && <p>This site has no Jira Service Management, so shortage incidents go to a Jira project instead.</p>}
      {jiraReady && (
        <button type="button" className="pg-button pg-button-primary" data-tour="trigger" onClick={trigger} disabled={busy !== null}>
          {busy === 'triggering' ? 'Opening incident…' : 'Trigger shortage'}
        </button>
      )}
      {incident && (
        <p>
          {incident.created ? 'Opened' : 'Already open:'}{' '}
          <a href={incident.url} target="_blank" rel="noreferrer" style={{ color: '#7dd3fc' }}>
            {incident.key}
          </a>{' '}
          {incident.summary}
        </p>
      )}
      {error && (
        <pre role="alert" style={{ whiteSpace: 'pre-wrap', color: '#fca5a5', font: 'inherit', fontSize: 12 }}>
          {error}
        </pre>
      )}
    </div>
  );
}
