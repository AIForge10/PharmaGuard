// Owner: P4 · Records and launch. Run: npm test
// The incident brief names vehicles in plain words, never their IDs (test plan 7.3), and names no approval channel
// when the brief was rebuilt from Jira (repair-brief.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { briefStorage } from '../../src/p4-records/confluence/incident-brief.js';

const legs = [
  { fromName: 'Gator Regional', toName: 'Bayside Medical Center', units: 24, cases: 2, transitHours: 2.5, vehicle: 'tc-van' },
  { fromName: 'Citrus Ridge Community Hospital', toName: 'Bayside Medical Center', units: 396, cases: 33, transitHours: 0.75, vehicle: 'standard-courier' },
];
const base = { planId: 'TP-d0fa1be0', drugName: 'Sodium chloride 0.9% injection, 1000 mL bag', legs, approvedAt: '2026-12-20T13:38:00.000Z', timeZone: 'America/New_York' };
const incident = { key: 'PGS-1', url: 'https://example.atlassian.net/browse/PGS-1' };

test('brief vehicles are plain words, not IDs', () => {
  const html = briefStorage({ approval: { ...base, channel: 'rovo' }, incident, tasks: [] });
  assert.match(html, /temperature-controlled van/);
  assert.match(html, /standard courier/);
  assert.doesNotMatch(html, /tc-van|standard-courier/);
  assert.match(html, /via Rovo at 20 Dec 2026, 08:38 GMT-5/);
});

test('a brief rebuilt from Jira names no channel and no approver', () => {
  const html = briefStorage({ approval: { ...base, channel: null, approvedBy: null }, incident, tasks: [] });
  assert.match(html, /Approved by<\/strong> a pharmacist at 20 Dec 2026/);
  assert.doesNotMatch(html, /via Rovo|via the PharmaGuard map/);
});

test('the policy lists name hospitals, never their IDs', () => {
  const approval = {
    ...base,
    channel: 'map',
    legs: [{ from: 'FL4', fromName: 'Gator Regional', to: 'FL2', toName: 'Bayside Medical Center', units: 24, cases: 2, transitHours: 2.5, vehicle: 'tc-van' }],
    outcome: [{ hospitalId: 'FL3', hospitalName: 'Citrus Ridge Community Hospital', daysOfSupplyDoNothing: 13.5, daysOfSupplyWithPlan: 12 }],
    vehicleRules: [{ from: 'FL4', to: 'FL2', citation: 'PG-CC §3.2', reason: 'Standard courier for 2.5 h.' }],
    blockedMovesAvoided: [{ from: 'FL3', to: 'FL2', citation: 'PG-TR §2.2', reason: 'Donor floor.' }],
  };
  const html = briefStorage({ approval, incident, tasks: [] });
  assert.match(html, /Gator Regional → Bayside Medical Center: temperature-controlled van only/);
  assert.match(html, /Citrus Ridge Community Hospital → Bayside Medical Center: blocked/);
  assert.doesNotMatch(html, /FL\d →|→ FL\d/);
});
