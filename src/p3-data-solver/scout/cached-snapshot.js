// Owner: P3 · data and solver
// Bundled cached openFDA snapshot. Loaded via JSON import attribute so webpack inlines it into the
// Forge deploy. Serves as the offline fallback when the live openFDA call fails or rate-limits.
//
// The bundled snapshot is a Backfill archive capture (currently 2024-09-21, the Helene pre-landfall
// snapshot), reshaped to look exactly like an openFDA /drug/shortages.json response. Chosen because
// openFDA drops resolved shortages after about 6 months and has no historical API, so a point-in-time
// bundle of live openFDA would stop matching the demo drug as soon as the current real-world shortage
// resolves. Rebuild with scripts/data/fetch_fda_snapshot_from_archive.py.

import snapshot from '../../../data/fda-snapshot/current.json' with { type: 'json' };

export const CACHED_SNAPSHOT = snapshot;
export const CACHED_RESULTS = snapshot?.results ?? [];
