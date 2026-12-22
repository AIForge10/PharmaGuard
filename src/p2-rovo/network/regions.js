// Area: Rovo agents
// The transfer regions. Hospitals share stock only within a region: a few hours' drive, so the cold-chain rules
// (PG-CC §3.2) can be met. Arizona is the seeded demo network (data/seed/network.json, stored by the records module's seed); the other
// regions are synthetic sample networks bundled with the app (data/seed/regions.json). Every action defaults to Arizona.
import { SEED_INVENTORY, SEED_NETWORK, SEED_REGIONS } from '../../p4-records/seed/seed-data.generated.js';
import { SYNTHETIC_NOTICE } from '../safety.js';

export const DEFAULT_REGION = 'AZ';

const hospitalsOf = (network) => (network.hospitals ?? []).filter((h) => (h.type ?? 'hospital') === 'hospital');

// Arizona's seed has no city field; the map places each hospital in a real city (map arizona.js). Other regions
// already store `city` on the hospital. Judges ask by city ("Phoenix to Dallas"), so those names must resolve.
const AZ_CITY = Object.freeze({
  H1: 'Phoenix',
  H2: 'Casa Grande',
  H3: 'Prescott',
  H4: 'Flagstaff',
  H5: 'Apache Junction',
});

export const REGIONS = Object.freeze([
  { id: 'AZ', state: 'Arizona', networkName: SEED_NETWORK.networkName, hospitalIds: hospitalsOf(SEED_NETWORK).map((h) => h.id) },
  ...SEED_REGIONS.regions.map((r) => ({
    id: r.id,
    state: r.state,
    networkName: r.network.networkName,
    hospitalIds: hospitalsOf(r.network).map((h) => h.id),
  })),
]);

const norm = (s) => String(s ?? '').trim().toLowerCase();

/** Region ID for "TX", "texas", a hospital ID/name, or a city; DEFAULT_REGION when empty; null when nothing matches. */
export function resolveRegion(query) {
  const q = norm(query);
  if (!q) return DEFAULT_REGION;
  const byName = REGIONS.find((r) => norm(r.id) === q || norm(r.state) === q || norm(r.networkName).startsWith(q));
  if (byName) return byName.id;
  return regionOfHospitalRef(query);
}

/** The region of a hospital given by ID ("TX1"), full name ("Trinity General") or city ("Dallas"), or null. */
export function regionOfHospitalRef(query) {
  return (
    regionOfHospital(String(query ?? '').trim().toUpperCase()) ??
    regionOfHospitalName(norm(query)) ??
    regionOfHospitalCity(norm(query))
  );
}

export function regionOfHospital(hospitalId) {
  return REGIONS.find((r) => r.hospitalIds.includes(hospitalId))?.id ?? null;
}

function regionOfHospitalName(q) {
  const all = [{ id: 'AZ', network: SEED_NETWORK }, ...SEED_REGIONS.regions];
  return all.find((r) => hospitalsOf(r.network).some((h) => norm(h.name) === q))?.id ?? null;
}

function cityOf(hospital) {
  return hospital.city ?? AZ_CITY[hospital.id] ?? null;
}

function regionOfHospitalCity(q) {
  if (!q) return null;
  const all = [{ id: 'AZ', network: SEED_NETWORK }, ...SEED_REGIONS.regions];
  return all.find((r) => hospitalsOf(r.network).some((h) => norm(cityOf(h)) === q))?.id ?? null;
}

/** City of a hospital ID ("H1" → "Phoenix"), or null. */
export function cityOfHospital(hospitalId) {
  const id = String(hospitalId ?? '').trim().toUpperCase();
  if (AZ_CITY[id]) return AZ_CITY[id];
  for (const r of SEED_REGIONS.regions) {
    const h = hospitalsOf(r.network).find((x) => x.id === id);
    if (h?.city) return h.city;
  }
  return null;
}

/** Every hospital ID in the region of a plan's legs, or null when the legs name no known region (no scoping). */
export function regionHospitalIds(legs) {
  const first = (legs ?? []).map((l) => regionOfHospital(l.from) ?? regionOfHospital(l.to)).find(Boolean);
  return first ? regionInfo(first).hospitalIds : null;
}

export const regionInfo = (id) => REGIONS.find((r) => r.id === id) ?? null;

export const regionList = () => REGIONS.map((r) => `${r.state} (${r.id})`).join(', ');

/** The seed record ({ network, inventory }, the shape the records module's seed stores) of a bundled region. */
export function regionSeed(id) {
  if (id === DEFAULT_REGION) return { network: SEED_NETWORK, inventory: SEED_INVENTORY };
  const region = SEED_REGIONS.regions.find((r) => r.id === id);
  if (!region) return null;
  const drug = SEED_INVENTORY.drugs.find((d) => d.demoShortage) ?? SEED_INVENTORY.drugs[0];
  return {
    network: { version: 1, synthetic: true, source: SEED_REGIONS.source, ...region.network },
    inventory: { ...SEED_INVENTORY, stock: region.stock.map((s) => ({ ...s, drugId: drug.id })) },
  };
}

// Judges ask about places outside the five sample regions ("Ohio", "Phoenix to Dallas"). A US state that is not one
// of those regions is an unknown region, not a mistyped hospital name.
const US_STATES = new Set([
  'alabama', 'alaska', 'arizona', 'arkansas', 'california', 'colorado', 'connecticut', 'delaware', 'florida',
  'georgia', 'hawaii', 'idaho', 'illinois', 'indiana', 'iowa', 'kansas', 'kentucky', 'louisiana', 'maine',
  'maryland', 'massachusetts', 'michigan', 'minnesota', 'mississippi', 'missouri', 'montana', 'nebraska',
  'nevada', 'new hampshire', 'new jersey', 'new mexico', 'new york', 'north carolina', 'north dakota', 'ohio',
  'oklahoma', 'oregon', 'pennsylvania', 'rhode island', 'south carolina', 'south dakota', 'tennessee', 'texas',
  'utah', 'vermont', 'virginia', 'washington', 'west virginia', 'wisconsin', 'wyoming',
]);

/** True when `query` is a US state that is not one of PharmaGuard's transfer regions. */
export function isUnsupportedState(query) {
  const q = norm(query);
  return US_STATES.has(q) && !resolveRegion(query);
}

/** The error an action returns when its `region` input names no region. */
export const unknownRegion = (query) => ({
  error: `No transfer region matches "${query}". PharmaGuard's regions are ${regionList()}. Source: PharmaGuard synthetic hospital network.`,
  networkSource: 'PharmaGuard synthetic hospital network',
  notice: SYNTHETIC_NOTICE,
  regions: REGIONS.map(({ id, state }) => ({ id, state })),
});
