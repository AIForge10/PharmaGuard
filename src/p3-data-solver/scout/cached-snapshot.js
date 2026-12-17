// Owner: P3 · data and solver
// Bundled cached openFDA snapshot. Loaded via JSON import attribute so webpack inlines it into the
// Forge deploy. Serves as the offline fallback when the live openFDA call fails or rate-limits.
// Refresh the bundled file with scripts/data/fetch_fda_snapshot.py.

import snapshot from '../../../data/fda-snapshot/current.json' with { type: 'json' };

export const CACHED_SNAPSHOT = snapshot;
export const CACHED_RESULTS = snapshot?.results ?? [];
