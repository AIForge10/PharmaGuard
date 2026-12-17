// Owner: P4 · Records and launch
// First-run panel: "Seed demo hospital network", then "Trigger shortage".
// Backend: P4_RESOLVER_FUNCTIONS in src/p4-records/handlers.js. P1 registers them on the global page's resolver:
//   for (const [name, fn] of Object.entries(P4_RESOLVER_FUNCTIONS)) resolver.define(name, fn);
// Every invoke is wrapped: a thrown error (network, resolver crash) is shown and the buttons stay usable.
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
  const [projectKind, setProjectKind] = useState(null);
  const [incident, setIncident] = useState(null);
  const [error, setError] = useState(null);
  const seeded = allDone(completed);

  useEffect(() => {
    call('p4.seedStatus').then((r) => {
      if (r.ok) {
        setCompleted(r.state?.completed ?? []);
        setProjectKind(r.state?.project?.kind ?? null);
      } else {
        setError(`Couldn't read the seed status: ${r.error}`);
      }
      setChecking(false);
    });
  }, []);

  async function seed() {
    setBusy('seeding');
    setError(null);
    try {
      for (let round = 0; round < 10; round++) {
        const r = await call('p4.seedDemo');
        if (!r.ok) return setError(r.error);
        setCompleted(r.state.completed);
        if (r.failed) return setError(r.state.errors.map((e) => `${STEPS[e.step] ?? e.step}: ${e.message}`).join('\n'));
        if (r.done) {
          setProjectKind(r.state.project?.kind ?? null);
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
    <div style={{ padding: 16, maxWidth: 440 }}>
      {!seeded && (
        <button onClick={seed} disabled={busy !== null}>
          {busy === 'seeding' ? 'Seeding…' : 'Seed demo hospital network'}
        </button>
      )}
      <ul style={{ listStyle: 'none', paddingLeft: 0 }}>
        {Object.entries(STEPS).map(([key, label]) => (
          <li key={key}>
            {completed.includes(key) ? '✓' : '○'} {label}
          </li>
        ))}
      </ul>
      {projectKind === 'jira' && <p>This site has no Jira Service Management, so shortage incidents go to a Jira project instead.</p>}
      {seeded && (
        <button onClick={trigger} disabled={busy !== null}>
          {busy === 'triggering' ? 'Opening incident…' : 'Trigger shortage'}
        </button>
      )}
      {incident && (
        <p>
          {incident.created ? 'Opened' : 'Already open:'}{' '}
          <a href={incident.url} target="_blank" rel="noreferrer">
            {incident.key}
          </a>{' '}
          {incident.summary}
        </p>
      )}
      {error && (
        <pre role="alert" style={{ whiteSpace: 'pre-wrap', color: '#AE2E24' }}>
          {error}
        </pre>
      )}
      <p style={{ fontSize: 12, opacity: 0.7 }}>Synthetic hospital network. No patient data. A pharmacist approves every change.</p>
    </div>
  );
}
