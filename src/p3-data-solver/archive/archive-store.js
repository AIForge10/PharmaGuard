// Owner: P3 · data and solver
// Serve the bundled Backfill archive by date. Data lives in src/.../archive/archive-registry.js so
// webpack inlines it into the Forge bundle. Used by the Time Machine (P1) and the X-ray trace (P3).

import { ARCHIVE } from './archive-registry.js';

export function loadArchive(drugId) {
  const archive = ARCHIVE[drugId];
  if (!archive) throw new Error(`No Backfill archive bundled for drug "${drugId}". Add it to archive-registry.js.`);
  return archive;
}

/** Return the snapshot for a drug on an ISO date (yyyy-mm-dd). Picks the nearest earlier capture if the exact date is missing. */
export async function getShortageOnDate(drugId, isoDate) {
  const archive = loadArchive(drugId);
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
export async function datesFor(drugId) {
  const archive = loadArchive(drugId);
  return {
    drugId,
    drugName: archive.drugName,
    source: { kind: 'backfill-archive', label: archive.source ?? 'Backfill export', notice: archive.notice },
    dates: (archive.captures ?? []).map((c) => c.captureDate),
    presets: archive.presets ?? [],
  };
}

// No-op for tests that used to reset a per-process cache; kept for compatibility.
export function _resetCache() { /* registry is static now */ }
