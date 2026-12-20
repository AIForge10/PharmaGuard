import React, { useEffect, useState } from 'react';
import ForgeReconciler, { Button, Stack, Text, useProductContext } from '@forge/react';
import { invoke } from '@forge/bridge';

const messages = {
  'rate-limited': 'Teamwork Graph is busy. Try again in a moment.',
  'access-required': 'Your account needs access to read these linked work items.',
  unavailable: 'Teamwork Graph could not load the linked work items.',
};

function IncidentLinks() {
  const [source, setSource] = useState(null);
  const [items, setItems] = useState([]);
  const [nextCursor, setNextCursor] = useState(null);
  const [page, setPage] = useState({ after: null });
  const [status, setStatus] = useState('loading');

  useEffect(() => {
    let active = true;
    async function load() {
      setStatus('loading');
      try {
        const result = await invoke('incidentLinks', { after: page.after });
        if (!active) return;
        if (result.status === 'ready') {
          setSource(result.source ?? 'graph');
          setItems(previous => page.after ? [...previous, ...result.items] : result.items);
          setNextCursor(result.nextCursor);
        }
        setStatus(result.status);
      } catch {
        if (active) setStatus('unavailable');
      }
    }
    load();
    return () => { active = false; };
  }, [page]);

  return (
    <Stack space="space.100">
      {source === 'jira' && <Text>Showing linked work items from Jira. Teamwork Graph is unavailable.</Text>}
      {items.map(item => <Text key={item.id}>{item.title}</Text>)}
      {status === 'loading' && <Text>Loading linked work items…</Text>}
      {status === 'ready' && items.length === 0 && <Text>No linked work items visible to you.</Text>}
      {status === 'ready' && nextCursor && <Button onClick={() => setPage({ after: nextCursor })}>Show more</Button>}
      {status !== 'ready' && status !== 'loading' && <>
        <Text>{messages[status] ?? messages.unavailable}</Text>
        <Button onClick={() => setPage({ ...page })}>Retry</Button>
      </>}
    </Stack>
  );
}

function Panel() {
  const context = useProductContext();
  if (!context) return <Text>Loading issue…</Text>;
  return <IncidentLinks key={context.extension.issue.id} />;
}

ForgeReconciler.render(<Panel />);
