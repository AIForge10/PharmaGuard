// Owner: P3 · data and solver
// DEV ONLY webtrigger: run the Scout refresh and inspect its output without going through Rovo or the map.
// Never merged into manifest.yml — devs uncomment the webtrigger module on their p3/ branch when needed.
//
// Usage (after `forge deploy -e p3-dev` with the manifest block uncommented locally):
//
//   curl "<webtrigger url>?action=snapshot"                      → stored snapshot (last refresh)
//   curl "<webtrigger url>?action=refresh"                       → live openFDA call, writes p3:fda:snapshot
//   curl "<webtrigger url>?action=archive-dates&drug=iv-sodium-chloride-0-9-1000ml"
//   curl "<webtrigger url>?action=archive&drug=iv-sodium-chloride-0-9-1000ml&date=2024-09-21"
//
// The manifest block to uncomment on YOUR p3/ branch (NEVER commit to main):
//
//   webtrigger:
//     - key: p3-dev-webtrigger
//       function: p3-dev-webtrigger-fn
//   function:
//     - key: p3-dev-webtrigger-fn
//       handler: index.p3DevWebtrigger

import { refreshFdaSnapshot } from './fda-refresh.js';
import { datesFor, getShortageOnDate } from '../archive/archive-store.js';
import { P3_KEYS } from '../../shared/storage-keys.js';

const json = (body, statusCode = 200) => ({
  statusCode,
  headers: { 'Content-Type': ['application/json'] },
  body: JSON.stringify(body, null, 2),
});

const fail = (err) => ({
  ok: false,
  error: err?.message ?? String(err),
  stack: err?.stack ? err.stack.split('\n').slice(0, 4).join('\n') : undefined,
});

export async function p3DevWebtrigger(request) {
  const q = (name) => request?.queryParameters?.[name]?.[0];
  const action = q('action') ?? 'snapshot';

  // Load @forge/api lazily so the file still parses in plain Node tests.
  let storage = null;
  try {
    ({ storage } = await import('@forge/api'));
  } catch {
    /* running outside Forge; endpoints that need storage will say so */
  }

  try {
    switch (action) {
      case 'refresh': {
        if (!storage) return json({ ok: false, error: 'forge storage unavailable' }, 500);
        const snapshot = await refreshFdaSnapshot({ storage });
        return json({
          ok: true,
          asOf: snapshot.asOf,
          sourceKind: snapshot.sourceKind,
          matchedDrugIds: snapshot.matchedDrugIds,
          rawResultCount: snapshot.rawResults?.length ?? 0,
          error: snapshot.error,
        });
      }

      case 'snapshot': {
        if (!storage) return json({ ok: false, error: 'forge storage unavailable' }, 500);
        const snapshot = await storage.get(P3_KEYS.fdaSnapshot);
        if (!snapshot) return json({ ok: false, error: 'no snapshot yet; call ?action=refresh first' }, 404);
        return json({
          ok: true,
          asOf: snapshot.asOf,
          sourceKind: snapshot.sourceKind,
          matchedDrugIds: snapshot.matchedDrugIds,
          rawResultCount: snapshot.rawResults?.length ?? 0,
        });
      }

      case 'archive-dates': {
        const drug = q('drug');
        if (!drug) return json({ ok: false, error: 'missing ?drug=' }, 400);
        const idx = await datesFor(drug);
        const limit = Number(q('limit') ?? 0);
        return json({
          ok: true,
          drugId: idx.drugId,
          drugName: idx.drugName,
          source: idx.source,
          totalDates: idx.dates.length,
          presets: idx.presets,
          dates: limit > 0 ? idx.dates.slice(-limit) : idx.dates,
        });
      }

      case 'archive': {
        const drug = q('drug');
        const date = q('date');
        if (!drug || !date) return json({ ok: false, error: 'missing ?drug= and/or ?date=' }, 400);
        const rec = await getShortageOnDate(drug, date);
        if (!rec) return json({ ok: false, error: `no archive for ${drug}` }, 404);
        return json({
          ok: true,
          drugId: rec.drugId,
          drugName: rec.drugName,
          asOf: rec.asOf,
          status: rec.status,
          source: rec.source,
          supplierCount: rec.suppliers.length,
          suppliers: rec.suppliers,
          narrative: rec.narrative,
        });
      }

      default:
        return json({
          ok: false,
          error: `unknown action "${action}"`,
          actions: ['snapshot', 'refresh', 'archive-dates', 'archive'],
        }, 400);
    }
  } catch (err) {
    return json(fail(err), 500);
  }
}
