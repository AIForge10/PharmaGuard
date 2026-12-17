// Owner: P3 · data and solver
// Load the Backfill archive export (a JSON array per drug) and serve it by date.
// Files live in data/backfill-archive/<drugId>.json, produced by scripts/data/export_backfill.py.
// Used by the Time Machine (P1) and the X-ray trace (P3).

import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const HERE = dirname(fileURLToPath(import.meta.url));
const DEFAULT_ARCHIVE_DIR = resolve(HERE, '../../../data/backfill-archive');

// Simple in-process cache (keyed by drugId). Forge functions are short-lived so this costs little.
const cache = new Map();

export async function loadArchive(drugId, { dir = DEFAULT_ARCHIVE_DIR } = {}) {
  if (cache.has(drugId)) return cache.get(drugId);
  const path = resolve(dir, `${drugId}.json`);
  const raw = await readFile(path, 'utf8');
  const parsed = JSON.parse(raw);
  cache.set(drugId, parsed);
  return parsed;
}

/** Return the snapshot for a drug on an ISO date (yyyy-mm-dd). Picks the nearest earlier capture if the exact date is missing. */
export async function getShortageOnDate(drugId, isoDate, opts) {
  const archive = await loadArchive(drugId, opts);
  const captures = archive.captures ?? [];
  if (captures.length === 0) return null;

  // captures are sorted ascending by captureDate (producer guarantees this)
  let chosen = null;
  for (const c of captures) {
    if (c.captureDate <= isoDate) chosen = c;
    else break;
  }
  if (!chosen) chosen = captures[0]; // date earlier than any capture; use the first we have

  return {
    drugId,
    drugName: archive.drugName,
    asOf: chosen.captureDate,
    source: { kind: 'backfill-archive', label: `Backfill capture ${chosen.captureDate}`, notice: archive.notice },
    status: chosen.status ?? 'currently_in_shortage',
    suppliers: chosen.suppliers ?? [],
    narrative: chosen.narrative,
  };
}

/** Index of all available capture dates for the Time Machine slider. */
export async function datesFor(drugId, opts) {
  const archive = await loadArchive(drugId, opts);
  return {
    drugId,
    drugName: archive.drugName,
    source: { kind: 'backfill-archive', label: archive.source ?? 'Backfill export', notice: archive.notice },
    dates: (archive.captures ?? []).map((c) => c.captureDate),
    presets: archive.presets ?? [],
  };
}

// Reset the cache (tests only).
export function _resetCache() { cache.clear(); }
