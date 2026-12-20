// Owner: P3 · data and solver
// The Backfill export keeps its upstream Apache 2.0 license and attribution next to the data (#80).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

test('data/backfill-archive carries Backfill LICENSE (Apache 2.0) and NOTICE.txt', () => {
  const license = read('data/backfill-archive/LICENSE');
  assert.match(license, /Apache License\s+Version 2\.0, January 2004/);
  assert.match(license, /TERMS AND CONDITIONS FOR USE, REPRODUCTION, AND DISTRIBUTION/);
  assert.match(read('data/backfill-archive/NOTICE.txt'), /Derived from Backfill \(https:\/\/github\.com\/AIForge10\/Backfill\), Apache License 2\.0/);
  assert.match(read('NOTICE'), /data\/backfill-archive\/LICENSE/);
});
