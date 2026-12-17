// Owner: P3 · data and solver
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { matchToFormulary, matchRecords, FORMULARY } from '../../src/p3-data-solver/scout/formulary-match.js';

test('matches a sodium chloride 0.9% 1000 mL record', () => {
  const rec = {
    generic_name: 'SODIUM CHLORIDE 0.9%',
    proprietary_name: '0.9% SODIUM CHLORIDE INJ',
    strength: '0.9% / 1000 mL',
    dosage_form: 'INJECTION',
  };
  const hit = matchToFormulary(rec);
  assert.ok(hit);
  assert.equal(hit.id, 'iv-sodium-chloride-0-9-1000ml');
});

test('does not match a random drug', () => {
  const rec = { generic_name: 'HEPARIN SODIUM', strength: '5000 UNIT/ML' };
  assert.equal(matchToFormulary(rec), null);
});

test('matchRecords filters to known drugs', () => {
  const recs = [
    { generic_name: 'SODIUM CHLORIDE 0.9%', strength: '1000 ml' },
    { generic_name: 'LIDOCAINE', strength: '2%' },
  ];
  const hits = matchRecords(recs);
  assert.equal(hits.length, 1);
  assert.equal(hits[0].drug.id, 'iv-sodium-chloride-0-9-1000ml');
});

test('formulary always has at least one drug', () => {
  assert.ok(FORMULARY.length >= 1);
});
