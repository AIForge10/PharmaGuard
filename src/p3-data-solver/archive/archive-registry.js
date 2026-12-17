// Owner: P3 · data and solver
// Static registry of bundled Backfill archive exports. Add a new entry when you export a new drug.
// JSON import attributes require Node 22+ (matches app.runtime: nodejs22.x in manifest.yml).

import sodiumChloride from '../../../data/backfill-archive/iv-sodium-chloride-0-9-1000ml.json' with { type: 'json' };
import dextrose from '../../../data/backfill-archive/iv-dextrose-monohydrate.json' with { type: 'json' };

export const ARCHIVE = {
  'iv-sodium-chloride-0-9-1000ml': sodiumChloride,
  'iv-dextrose-monohydrate':       dextrose,
};
