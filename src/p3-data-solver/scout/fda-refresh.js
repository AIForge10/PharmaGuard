// Owner: P3 · data and solver
// Scheduled trigger handler: refresh the openFDA snapshot into Forge storage.
// Also used as a manual admin trigger during the demo (the map's Trigger shortage button can invoke it).
// Stays well under the Rovo 10s action timeout; the Rovo action reads the snapshot from storage, never openFDA.

import { FORMULARY, matchRecords } from './formulary-match.js';
import { fetchCurrentShortagesForGenerics } from './openfda-client.js';
import { P3_KEYS } from '../../shared/storage-keys.js';

export async function refreshFdaSnapshot({
  storage,
  env = typeof process !== 'undefined' ? process.env : {},
  now = () => new Date(),
  fetchFn,
} = {}) {
  const apiKey = env.OPENFDA_API_KEY;
  const genericNames = [...new Set(
    FORMULARY.flatMap((d) => d.matches.genericIncludes.map((g) => g.replace(/\s+\d.*/, '').trim()))
  )];

  let results = [];
  let sourceKind = 'openfda-live';
  let error = null;

  try {
    results = await fetchCurrentShortagesForGenerics(genericNames, { apiKey, fetchFn });
  } catch (e) {
    error = e.message;
    sourceKind = 'openfda-cached';
  }

  const matches = matchRecords(results);
  const asOf = now().toISOString();

  const snapshot = {
    asOf,
    sourceKind,
    error,
    genericNames,
    matchedDrugIds: [...new Set(matches.map((m) => m.drug.id))],
    rawResults: results,
    matches,
  };

  if (storage?.set) {
    await storage.set(P3_KEYS.fdaSnapshot, snapshot);
    await storage.set(P3_KEYS.fdaLastRefresh, asOf);
  }

  return snapshot;
}

// Forge calls this with (event, context); we accept and ignore both.
export default async function handler(/* event, context */) {
  // Dynamic import so the file can still be unit-tested in plain Node (no Forge runtime).
  const { storage } = await import('@forge/api').catch(() => ({ storage: null }));
  return refreshFdaSnapshot({ storage });
}
