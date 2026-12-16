// Owner: P4 · Records and launch
// First-run panel: "Seed demo hospital network", then "Trigger shortage".
// Backend: P4_RESOLVER_FUNCTIONS in src/p4-records/handlers.js. P1 registers them on the global page's resolver:
//   for (const [name, fn] of Object.entries(P4_RESOLVER_FUNCTIONS)) resolver.define(name, fn);
import React, { useEffect, useState } from 'react';
import { invoke } from '@forge/bridge';

const STEPS = {
  network: 'Hospital network (synthetic)',
  space: 'Policy space in Confluence',
  policyPages: 'Sample policy pages',
  project: 'Shortage project in Jira Service Management',
  issueTypes: 'Incident and task types',
};

export default function SeedButton({ onSeeded, onIncident }) {
  const [phase, setPhase] = useState('checking'); // checking | idle | seeding | seeded | triggering | error
  const [completed, setCompleted] = useState([]);
  const [projectKind, setProjectKind] = useState(null);
  const [incident, setIncident] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    invoke('p4.seedStatus').then((r) => {
      const done = r.ok && Object.keys(STEPS).every((s) => r.state.completed?.includes(s));
      setCompleted(r.state?.completed ?? []);
      setProjectKind(r.state?.project?.kind ?? null);
      setPhase(done ? 'seeded' : 'idle');
    });
  }, []);

  const fail = (message) => {
    setError(message);
    setPhase('error');
  };

  async function seed() {
    setPhase('seeding');
    setError(null);
    for (let round = 0; round < 10; round++) {
      const r = await invoke('p4.seedDemo');
      if (!r.ok) return fail(r.error);
      setCompleted(r.state.completed);
      if (r.failed) return fail(r.state.errors.map((e) => `${STEPS[e.step]}: ${e.message}`).join('\n'));
      if (r.done) {
        setProjectKind(r.state.project?.kind ?? null);
        setPhase('seeded');
        onSeeded?.(r.state);
        return;
      }
    }
    fail('Seeding took too many rounds. Try again.');
  }

  async function trigger() {
    setPhase('triggering');
    const r = await invoke('p4.triggerShortage', {});
    if (!r.ok) return fail(r.error);
    setIncident(r.incident);
    setPhase('seeded');
    onIncident?.(r.incident);
  }

  if (phase === 'checking') return null;

  return (
    <div style={{ padding: 16, maxWidth: 440 }}>
      {(phase === 'idle' || phase === 'seeding' || (phase === 'error' && completed.length < 5)) && (
        <button onClick={seed} disabled={phase === 'seeding'}>
          {phase === 'seeding' ? 'Seeding…' : 'Seed demo hospital network'}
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
      {(phase === 'seeded' || phase === 'triggering') && (
        <button onClick={trigger} disabled={phase === 'triggering'}>
          {phase === 'triggering' ? 'Opening incident…' : 'Trigger shortage'}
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
      {phase === 'error' && <pre style={{ whiteSpace: 'pre-wrap', color: '#AE2E24' }}>{error}</pre>}
      <p style={{ fontSize: 12, opacity: 0.7 }}>Synthetic hospital network. No patient data. A pharmacist approves every change.</p>
    </div>
  );
}
