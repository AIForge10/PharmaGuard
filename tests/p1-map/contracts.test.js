// Area: 3D map
// The mock snapshot (real backend output) against the shared JSON Schemas in src/shared/contracts/ (data owns them).
import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import snapshot from '../../static/command-map/src/fixtures/demo-snapshot.json';
import { BLOCKED_MOVE, BLOCKED_MOVES } from './blocked-move-fixture.js';

const dir = fileURLToPath(new URL('../../src/shared/contracts/', import.meta.url));
const schemaFiles = readdirSync(dir).filter((f) => f.endsWith('.schema.json'));
const schemas = Object.fromEntries(schemaFiles.map((f) => [f, JSON.parse(readFileSync(dir + f, 'utf8'))]));

// strictTypes is off because the existing blocked-move schema (and the allOf pattern copied from it) puts `required`
// beside an allOf without repeating type: 'object'; every other strict check stays on.
const ajv = new Ajv2020({ allErrors: true, strict: true, strictTypes: false });
addFormats(ajv);
for (const schema of Object.values(schemas)) ajv.addSchema(schema);

const validatorFor = (file) => ajv.getSchema(`pharmaguard/${file}`);
const check = (file, data) => {
  const validate = validatorFor(file);
  const ok = validate(data);
  return { ok, errors: ajv.errorsText(validate.errors) };
};
const expectValid = (file, data) => {
  const { ok, errors } = check(file, data);
  expect(ok, errors).toBe(true);
};
const expectInvalid = (file, data) => expect(check(file, data).ok).toBe(false);

// Shared schemas the map relies on (agreed Dec 18, data owns them).
const MAP_SCHEMAS = [
  'network.schema.json',
  'inventory.schema.json',
  'archive-index.schema.json',
  'agent-event.schema.json',
  'blocked-move.schema.json',
];

describe('schema files', () => {
  it.each(MAP_SCHEMAS)('%s exists and compiles under strict draft 2020-12', (file) => {
    const schema = schemas[file];
    expect(schema).toBeDefined();
    expect(schema.$schema).toBe('https://json-schema.org/draft/2020-12/schema');
    expect(schema.$id).toBe(`pharmaguard/${file}`);
    expect(typeof validatorFor(file)).toBe('function');
  });
});

// p4.network returns { ok, network, inventory, seededAt }: the seed shape data and records agreed on.
describe('network (p4.network) against network + inventory schemas', () => {
  it('the snapshot network validates', () => expectValid('network.schema.json', snapshot.network.network));
  it('the snapshot inventory validates', () => expectValid('inventory.schema.json', snapshot.network.inventory));
  it('rejects unknown vehicles and negative stock', () => {
    const bad = structuredClone(snapshot.network.network);
    bad.routes[0].vehicle = 'drone';
    expectInvalid('network.schema.json', bad);
    const bad2 = structuredClone(snapshot.network.inventory);
    bad2.stock[0].stockUnits = -1;
    expectInvalid('inventory.schema.json', bad2);
  });
  it('every hospital has the position the map places it by', () => {
    const hospitals = snapshot.network.network.hospitals.filter((h) => (h.type ?? 'hospital') === 'hospital');
    expect(hospitals.length).toBe(5);
    for (const h of hospitals) expect(h.pos).toEqual({ x: expect.any(Number), z: expect.any(Number) });
  });
});

// The Rovo agent's action results have no shared schema (the data module's days-of-supply / transfer-plan schemas describe the data module's own outputs),
// so these check the fields the map reads.
describe('days of supply (p2.daysOfSupply): fields the map reads', () => {
  it('every row has hospitalId, days, status and a source', () => {
    expect(snapshot.supply.hospitals.length).toBe(5);
    for (const row of snapshot.supply.hospitals) {
      expect(row.hospitalId).toMatch(/^H\d$/);
      expect(Number.isFinite(row.daysOfSupply)).toBe(true);
      expect(['red', 'amber', 'green']).toContain(row.status);
      expect(typeof row.source).toBe('string');
    }
  });
});

describe('transfer plan (p2.findTransfer): fields the map reads', () => {
  it('has a TP- plan id, whole-case legs on known hospitals and cited avoided moves', () => {
    const plan = snapshot.plan;
    expect(plan.planId).toMatch(/^TP-[0-9a-f]{8}$/);
    const ids = new Set(snapshot.supply.hospitals.map((h) => h.hospitalId));
    expect(plan.legs.length).toBeGreaterThan(0);
    for (const leg of plan.legs) {
      expect(ids.has(leg.from) && ids.has(leg.to)).toBe(true);
      expect(leg.units).toBeGreaterThan(0);
      expect(leg.units % 12).toBe(0);
      expect(leg.transitHours).toBeGreaterThanOrEqual(0);
    }
    for (const move of plan.blockedMovesAvoided ?? []) expect(move.citation).toBeTruthy();
  });
});

describe('policy (p2.checkPolicy) against blocked-move.schema.json', () => {
  // checkPolicy's output is not verifyPolicies' output (donorLimits/guardrails carry fewer fields), so only its
  // blockedMoves items are checked, against that schema's item definition.
  const validateItem = ajv.getSchema('pharmaguard/blocked-move.schema.json#/properties/blockedMoves/items');

  const validateVehicle = ajv.getSchema('pharmaguard/blocked-move.schema.json#/properties/vehicleChanges/items');

  it('blocks nothing on the seed; H4 → H2 must go by temperature-controlled van (PG-CC §3.2)', () => {
    expect(snapshot.policy.blockedMoves).toEqual([]);
    expect(snapshot.policy.vehicleChanges.map((m) => `${m.from}-${m.to}:${m.vehicle}`)).toEqual(['H4-H2:tc-van']);
  });
  it.each(snapshot.policy.vehicleChanges.map((m) => [`${m.from} → ${m.to}`, m]))('vehicle change %s validates', (_, change) => {
    expect(validateVehicle(change), ajv.errorsText(validateVehicle.errors)).toBe(true);
  });
  it.each(BLOCKED_MOVES.map((m) => [`${m.from} → ${m.to}`, m]))('blocked move %s (an older blocking page) validates', (_, move) => {
    expect(validateItem(move), ajv.errorsText(validateItem.errors)).toBe(true);
  });
  it('rejects a blocked move without its citation evidence', () => {
    const bad = structuredClone(BLOCKED_MOVE);
    delete bad.quote;
    expect(validateItem(bad)).toBe(false);
  });
});

describe('archive index (data Time Machine)', () => {
  const valid = {
    drugId: 'iv-sodium-chloride-0-9-1000ml',
    source: { kind: 'backfill-archive', label: 'Backfill archive' },
    dates: ['2024-09-21', '2024-10-15'],
    presets: [{ key: 'helene-2024', label: 'Hurricane Helene', date: '2024-09-21' }],
  };
  it('a hand-written example validates', () => expectValid('archive-index.schema.json', valid));
  it('rejects a date that is not YYYY-MM-DD and a missing source', () => {
    expectInvalid('archive-index.schema.json', { ...valid, dates: ['15/10/2024'] });
    const { source, ...noSource } = valid;
    expectInvalid('archive-index.schema.json', noSource);
  });
});

describe('agent event (Realtime)', () => {
  const valid = {
    id: 'evt-0001',
    at: '2026-12-16T09:30:00Z',
    actor: 'optimizer',
    kind: 'plan.proposed',
    planId: 'TP-59b1babc',
    subject: 'Proposed TP-59b1babc: 3 transfers.',
    source: 'p2-rovo/actions/find-transfer',
  };
  it('a hand-written example validates', () => expectValid('agent-event.schema.json', valid));
  it('rejects an unknown actor and kind', () => {
    expectInvalid('agent-event.schema.json', { ...valid, actor: 'llm' });
    expectInvalid('agent-event.schema.json', { ...valid, kind: 'plan.executed' });
  });
  it('rejects a bad timestamp', () => expectInvalid('agent-event.schema.json', { ...valid, at: 'yesterday' }));
});
