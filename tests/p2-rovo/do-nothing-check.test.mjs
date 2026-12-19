// Owner: P2 · Rovo agents (Policy Verifier). Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compareToDoNothing, worseDaySentence } from '../../src/p2-rovo/verifier/do-nothing-check.js';

const hospitals = [
  { hospitalId: 'H1', hospitalName: 'Northside General', stockUnits: 120, dailyUseUnits: 80 },
  { hospitalId: 'H2', hospitalName: 'Riverside Medical Center', stockUnits: 90, dailyUseUnits: 60 },
  { hospitalId: 'H3', hospitalName: 'Lakeview Community Hospital', stockUnits: 900, dailyUseUnits: 70 },
  { hospitalId: 'H4', hospitalName: 'Hillcrest Regional', stockUnits: 1400, dailyUseUnits: 100 },
  { hospitalId: 'H5', hospitalName: "Eastbrook Children's Hospital", stockUnits: 260, dailyUseUnits: 40 },
];

test('the old plan TP-4a34a76c is caught: on day 4 it leaves 3 hospitals out of stock against 2 doing nothing', () => {
  const legs = [{ from: 'H3', to: 'H1', units: 84 }, { from: 'H5', to: 'H1', units: 36 }, { from: 'H5', to: 'H2', units: 96 }];
  const check = compareToDoNothing({ hospitals, legs });
  assert.deepEqual(check.days.find((d) => d.day === 4), { day: 4, outWithPlan: 3, outDoingNothing: 2 });
  assert.deepEqual(check.worseOn[0], { day: 3.2, outWithPlan: 3, outDoingNothing: 2, hospitals: ["Eastbrook Children's Hospital"] });
  assert.deepEqual(check.soonerWithPlan.map((h) => [h.hospitalName, h.daysDoingNothing, h.daysWithPlan]), [["Eastbrook Children's Hospital", 6.5, 3.2]]);
  assert.equal(
    worseDaySentence(check),
    " Note: from day 3.2 the plan leaves 3 hospitals out of stock against 2 if nothing is done (Eastbrook Children's Hospital gives stock to keep others at safety stock)."
  );
});

test('the new plan is never worse on any day of the timeline', () => {
  const legs = [{ from: 'H3', to: 'H1', units: 132 }, { from: 'H4', to: 'H1', units: 228 }, { from: 'H3', to: 'H2', units: 276 }];
  const check = compareToDoNothing({ hospitals, legs });
  assert.deepEqual(check.worseOn, []);
  assert.deepEqual(check.soonerWithPlan, []);
  assert.equal(worseDaySentence(check), '');
  assert.deepEqual(check.days.map((d) => [d.outWithPlan, d.outDoingNothing]), [[0, 0], [0, 0], [0, 2], [0, 2], [0, 2], [0, 2], [1, 2], [3, 3]]);
});
