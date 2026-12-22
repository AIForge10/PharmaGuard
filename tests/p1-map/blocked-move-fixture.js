// Area: 3D map (test fixture)
// What the Rovo agent's Verifier returns for Hillcrest → Riverside when the Confluence PG-CC page still says "Block the route" for
// CC-3.2. The bundled pages now send that trip by temperature-controlled van instead (vehicleChanges), so the demo
// snapshot has no blocked move; the blocked-route UI is tested with this one. Same shape as blockedMoves items.
export const BLOCKED_MOVE = Object.freeze({
  from: 'H4',
  to: 'H2',
  drugId: 'iv-sodium-chloride-0-9-1000ml',
  transitHours: 4,
  vehicle: 'standard-courier',
  reason: 'Standard courier for 4 h; room-temperature products may use the courier only up to 2 h.',
  ruleId: 'CC-3.2',
  policyId: 'PG-CC',
  policyTitle: 'Cold-Chain and Temperature Limits for Drug Transport',
  section: '3.2',
  citation: 'PG-CC §3.2',
  quote: 'Standard courier limit. CRT products may travel by standard courier only when the transit time is 2 hours or less. Longer transits must use a temperature-controlled van.',
  source: 'Sample policy page "Cold-Chain and Temperature Limits for Drug Transport" (PG-CC)',
});
export const BLOCKED_MOVES = Object.freeze([BLOCKED_MOVE]);
