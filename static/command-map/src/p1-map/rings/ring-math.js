// Owner: P1 · 3D map
// Pure helpers for the days-of-supply rings: colour, fill arc, red pulse, label text and X-ray evidence.
import { ringFill, supplyStatus } from '../../shared/supply.js';

export const RING_COLORS = Object.freeze({ red: '#ef4444', amber: '#f59e0b', green: '#22c55e' });
export const PULSE_AMPLITUDE = 0.12; // red rings grow up to 12% larger
export const PULSE_HZ = 1.2; // pulses per second

// Status comes from the backend; if it is missing we derive it with the same rule P2 uses.
export function ringVisual({ daysOfSupply, safetyStockDays, status }) {
  const days = typeof daysOfSupply === 'number' && !Number.isNaN(daysOfSupply) ? daysOfSupply : 0;
  const s = RING_COLORS[status] ? status : supplyStatus(days, safetyStockDays);
  const fill = ringFill(days, safetyStockDays);
  return { color: RING_COLORS[s], status: s, fill, arcRadians: fill * 2 * Math.PI, pulse: s === 'red' };
}

// Scale in [1, 1 + PULSE_AMPLITUDE]: starts at 1 when t = 0 and peaks half a period later.
export function pulseScale(timeSeconds) {
  const t = Number.isFinite(timeSeconds) ? timeSeconds : 0;
  return 1 + (PULSE_AMPLITUDE * (1 - Math.cos(2 * Math.PI * PULSE_HZ * t))) / 2;
}

export function formatDays(d) {
  if (d === null || d === undefined || Number.isNaN(d)) return '—';
  if (d === Infinity) return '∞';
  if (d <= 0) return '0.0 d';
  return `${d.toFixed(1)} d`; // always one decimal, so values line up on the map
}

export function evidenceFor({ hospitalId, daysOfSupply, source }) {
  return { kind: 'daysOfSupply', id: hospitalId, value: daysOfSupply, source };
}
