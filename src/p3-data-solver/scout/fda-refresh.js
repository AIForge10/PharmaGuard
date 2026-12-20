// Owner: P3 · data and solver
// Scheduled trigger handler: refresh the openFDA snapshot into Forge storage.
// Also used as a manual admin trigger during the demo (the map's Trigger shortage button can invoke it).
// Stays well under the Rovo 10s action timeout; the Rovo action reads the snapshot from storage, never openFDA.

import { createHash } from 'node:crypto';
import { FORMULARY, matchRecords } from './formulary-match.js';
import { fetchCurrentShortagesForGenerics } from './openfda-client.js';
import { CACHED_RESULTS, CACHED_SNAPSHOT } from './cached-snapshot.js';
import { P3_KEYS } from '../../shared/storage-keys.js';

const hashContent = (content) => createHash('sha256').update(JSON.stringify(content)).digest('hex').slice(0, 32);

// Stored snapshots omit rawResults (large, and loadFdaSnapshot only reads matches). The hash lets hourly refreshes
// skip rewriting the snapshot when openFDA's answer has not changed, so only the tiny last-refresh key is written.
export function compactStoredSnapshot(snapshot) {
  const { asOf, sourceKind, error, genericNames, matchedDrugIds, matches, cachedBundledAt } = snapshot;
  const rawResultCount = snapshot.rawResults?.length ?? 0;
  const content = { sourceKind, error, genericNames, matchedDrugIds, matches, cachedBundledAt, rawResultCount };
  return { asOf, ...content, contentHash: hashContent(content) };
}

export async function refreshFdaSnapshot({
  storage,
  env = typeof process !== 'undefined' ? process.env : {},
  now = () => new Date(),
  fetchFn,
  /** Set false to force the cached-snapshot code path (demo / network-off testing). */
  allowLive = true,
} = {}) {
  const apiKey = env.OPENFDA_API_KEY;
  const genericNames = [...new Set(
    FORMULARY.flatMap((d) => d.matches.genericIncludes.map((g) => g.replace(/\s+\d.*/, '').trim()))
  )];

  let results = [];
  let sourceKind = 'openfda-live';
  let error = null;
  let liveAnswered = false;

  if (allowLive && apiKey) {
    try {
      results = await fetchCurrentShortagesForGenerics(genericNames, { apiKey, fetchFn });
      liveAnswered = true;
    } catch (e) {
      error = e.message;
      results = [];
    }
  }

  // An empty live answer means no current shortages; the bundled snapshot is only for a failed or skipped live call.
  if (!liveAnswered) {
    results = CACHED_RESULTS;
    sourceKind = 'openfda-cached';
    if (!allowLive) error = null;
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
    cachedBundledAt: sourceKind === 'openfda-cached' ? CACHED_SNAPSHOT?.bundledAt : undefined,
  };

  if (storage?.set) {
    const stored = compactStoredSnapshot(snapshot);
    let existing = null;
    if (typeof storage.get === 'function') {
      try {
        existing = await storage.get(P3_KEYS.fdaSnapshot);
      } catch {
        existing = null; // if the read fails, try the write
      }
    }
    if (existing?.contentHash !== stored.contentHash) {
      await storage.set(P3_KEYS.fdaSnapshot, stored);
    }
    await storage.set(P3_KEYS.fdaLastRefresh, asOf);
  }

  return snapshot;
}

// Forge calls this with (event, context); we accept and ignore both.
// Uses @forge/kvs for storage (the Forge key-value store), not @forge/api.
export default async function handler(/* event, context */) {
  const { kvs } = await import('@forge/kvs').catch(() => ({ kvs: null }));
  return refreshFdaSnapshot({ storage: kvs });
}
