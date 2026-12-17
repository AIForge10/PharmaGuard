// Owner: P3 · data and solver
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { matchToFormulary, matchRecords, FORMULARY } from '../../src/p3-data-solver/scout/formulary-match.js';

test('matches a real openFDA sodium chloride 0.9% record (presentation carries the strength)', () => {
  const rec = {
    generic_name: 'Sodium Chloride 0.9% Injection',
    presentation: 'Sodium Chloride, Injection, 0.9 g/100 mL (NDC 0264-7800-00)',
    dosage_form: 'Injection',
    openfda: { substance_name: ['SODIUM CHLORIDE'], route: ['INTRAVENOUS'] },
  };
  const hit = matchToFormulary(rec);
  assert.ok(hit, 'should match sodium chloride');
  assert.equal(hit.id, 'iv-sodium-chloride-0-9-1000ml');
});

test('matches by openfda.substance_name when generic_name is formatted oddly', () => {
  const rec = {
    generic_name: 'SODIUM CHLORIDE INJ 0.9%',
    presentation: 'Sodium Chloride 0.9% in Freeflex 500 mL bag',
    openfda: { substance_name: ['SODIUM CHLORIDE'] },
  };
  assert.equal(matchToFormulary(rec)?.id, 'iv-sodium-chloride-0-9-1000ml');
});

test('does NOT match the Dianeal combination product (sodium chloride + dextrose + lactate)', () => {
  const rec = {
    generic_name: 'Calcium Chloride; Dextrose; Magnesium Chloride; Sodium Chloride; Sodium Lactate Intraperitoneal Injection, Solution',
    presentation: 'DIANEAL PD-2 with Dextrose, Intraperitoneal Injection, Solution, 25.7 mg/100 mL; 1.5 g/100 mL',
    openfda: { substance_name: ['SODIUM CHLORIDE', 'DEXTROSE MONOHYDRATE', 'SODIUM LACTATE'] },
  };
  assert.equal(matchToFormulary(rec), null);
});

test('matches a dextrose monohydrate record', () => {
  const rec = {
    generic_name: 'Dextrose Monohydrate 10% Injection',
    presentation: 'Dextrose 10% In Plastic Container, Injection, 100 g/1000 mL',
    openfda: { substance_name: ['DEXTROSE MONOHYDRATE'] },
  };
  assert.equal(matchToFormulary(rec)?.id, 'iv-dextrose-monohydrate');
});

test('matchRecords filters to known drugs and skips combinations', () => {
  const recs = [
    { generic_name: 'Sodium Chloride 0.9% Injection', openfda: { substance_name: ['SODIUM CHLORIDE'] } },
    { generic_name: 'Lactated Ringer\'s Injection', openfda: { substance_name: ['SODIUM CHLORIDE', 'SODIUM LACTATE'] } },
    { generic_name: 'HEPARIN SODIUM', openfda: { substance_name: ['HEPARIN'] } },
  ];
  const hits = matchRecords(recs);
  assert.equal(hits.length, 1);
  assert.equal(hits[0].drug.id, 'iv-sodium-chloride-0-9-1000ml');
});

test('formulary always has at least one drug', () => {
  assert.ok(FORMULARY.length >= 1);
});
