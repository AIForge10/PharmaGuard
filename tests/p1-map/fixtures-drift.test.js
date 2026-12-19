// Owner: P1 · 3D map
// The committed mock snapshot must match what the real backend code returns today.
import { describe, expect, it } from 'vitest';
import { buildSnapshot } from '../../static/command-map/scripts/snapshot-fixtures.mjs';
import committed from '../../static/command-map/src/fixtures/demo-snapshot.json';

describe('demo-snapshot.json', () => {
  it('matches the backend output', async () => {
    const fresh = JSON.parse(JSON.stringify(await buildSnapshot()));
    expect(fresh, 'demo-snapshot.json is out of date: run `npm run snapshot` in static/command-map').toEqual(committed);
  });
});
