// Area: Rovo agents
// Where the agent's hospitals, stock and routes come from: the network the records module's "Seed demo hospital network" saved in
// Forge storage (P4_KEYS.network, shape { network, inventory, seededAt }), so Rovo, the solver and the map use the
// same numbers. Before the site is seeded (or if the saved data can't be read) it falls back to the built-in demo
// network and says so. Read-only: never writes the records module's keys.
//
// The app is installed twice on a site, in Jira and in Confluence, and each installation has its own Rovo agent and its
// own Forge storage (#82). The seed runs in one of them (usually Jira, from the map), so the other has no saved network.
// When the site's shortage project exists the site has been seeded, and the seed stores exactly the app's bundled seed
// data (the records module's seed-data.generated.js, written once and never changed), so that installation uses the same data and
// both agents give the same answers.
import { kvs } from '@forge/kvs';
import { P4_KEYS } from '../../shared/storage-keys.js';
import { DEMO_NETWORK } from '../spike/supply-view.js';
import { SEED_INVENTORY, SEED_NETWORK } from '../../p4-records/seed/seed-data.generated.js';
import { JIRA_PROJECT } from '../../p4-records/config.js';
import { forgeClient } from '../../p4-records/forge-client.js';
import { DEFAULT_REGION, regionInfo, regionSeed } from './regions.js';

const isNum = (n) => typeof n === 'number' && Number.isFinite(n);

/** Evidence-box and plan source: the same wording for every transfer region. */
export const sampleNetworkSource = (region = DEFAULT_REGION) => `PharmaGuard's sample ${regionInfo(region).state} network`;

// Turns the records module's saved seed into the network the actions use, or { error } naming the first thing that is wrong.
export function networkFromSeed(record) {
  const network = record?.network;
  const inventory = record?.inventory;
  if (!Array.isArray(network?.hospitals) || !Array.isArray(network?.routes)) return { error: 'it has no hospitals or routes' };
  if (!Array.isArray(inventory?.drugs) || !Array.isArray(inventory?.stock)) return { error: 'it has no drugs or stock' };
  if (!isNum(network.safetyStockDays)) return { error: 'it has no safety stock days' };

  const seedDrug = inventory.drugs.find((d) => d?.demoShortage) ?? inventory.drugs[0];
  if (!seedDrug?.id || !seedDrug?.name) return { error: 'it names no drug' };
  const drug = {
    id: seedDrug.id,
    name: seedDrug.name,
    temperatureClass: seedDrug.temperatureClass,
    controlled: Boolean(seedDrug.controlled),
  };

  const hospitals = [];
  for (const h of network.hospitals) {
    if (!h?.id) return { error: 'a network location is missing its ID' };
    if ((h.type ?? 'hospital') !== 'hospital') continue;
    const row = inventory.stock.find((s) => s?.hospitalId === h.id && s.drugId === drug.id);
    if (!row) return { error: `there is no stock row for ${h.name ?? h.id} and ${drug.name}` };
    if (!isNum(row.stockUnits) || row.stockUnits < 0 || !isNum(row.dailyUseUnits) || row.dailyUseUnits <= 0) {
      return { error: `the stock for ${h.name ?? h.id} is not a usable number` };
    }
    hospitals.push({ id: h.id, name: h.name ?? h.id, stockUnits: row.stockUnits, dailyUseUnits: row.dailyUseUnits });
  }
  if (!hospitals.length) return { error: `it has no stock of ${drug.name}` };

  if (network.routes.some((r) => !r?.from || !r.to || !isNum(r.transitHours) || r.transitHours < 0 || !r.vehicle)) {
    return { error: 'a route has invalid hospitals, hours or vehicle' };
  }
  const routes = network.routes.map(({ from, to, transitHours, vehicle, bothWays }) => ({ from, to, transitHours, vehicle, bothWays: Boolean(bothWays) }));

  const when = record.seededAt ? `, seeded ${String(record.seededAt).slice(0, 10)}` : '';
  return {
    drug,
    hospitals,
    routes,
    safetyStockDays: network.safetyStockDays,
    seeded: true,
    seededAt: record.seededAt,
    source: sampleNetworkSource(DEFAULT_REGION),
    summary: `Stock and routes from this site's seeded network${when}.`,
  };
}

const fallback = (why) => ({
  ...DEMO_NETWORK,
  seeded: false,
  note: why,
  summary: `Stock and routes from PharmaGuard's built-in demo network, because ${why}. Ask the PharmaGuard agent in Rovo to seed the demo network (or run "Seed demo hospital network" on the PharmaGuard map in Jira) to use this site's data.`,
});

/** True when the site has PharmaGuard's shortage project, which only the seed creates (from either installation). */
export async function siteHasSeed(client = forgeClient()) {
  const res = await client.jira(client.route`/rest/api/3/project/${JIRA_PROJECT.key}`);
  return res.ok;
}

/** The site's seeded network when the seed ran in the other installation: the same bundled data the seed stored. */
export function networkSeededElsewhere() {
  const net = networkFromSeed({ network: SEED_NETWORK, inventory: SEED_INVENTORY });
  return { ...net, source: sampleNetworkSource(DEFAULT_REGION), summary: "Stock and routes from this site's seeded network." };
}

/** A bundled sample region other than Arizona: the same synthetic data on every site, seeded or not. */
export function regionalNetwork(region) {
  const info = regionInfo(region);
  const net = networkFromSeed(regionSeed(region));
  return {
    ...net,
    region,
    seeded: false,
    source: sampleNetworkSource(region),
    summary: `Stock and routes from PharmaGuard's sample ${info.state} network (${info.networkName}).`,
  };
}

// `get` and `siteSeeded` are injectable for tests; production reads this installation's Forge storage and Jira.
// `region` picks a transfer region (regions.js); Arizona, the default, is the network the site's seed stored.
export async function loadNetwork({ get = (key) => kvs.get(key), siteSeeded = siteHasSeed, region = DEFAULT_REGION } = {}) {
  if (region && region !== DEFAULT_REGION) return regionalNetwork(region);
  return { ...(await loadSeededNetwork({ get, siteSeeded })), region: DEFAULT_REGION };
}

async function loadSeededNetwork({ get, siteSeeded }) {
  let record;
  try {
    record = await get(P4_KEYS.network);
  } catch (err) {
    return fallback(`Forge storage could not be read (${err.message})`);
  }
  if (!record) {
    let seeded = false;
    try {
      seeded = await siteSeeded();
    } catch {
      // Jira can't be read: say the site isn't seeded, as before.
    }
    return seeded ? networkSeededElsewhere() : fallback('this site has not been seeded yet');
  }
  const net = networkFromSeed(record);
  return net.error ? fallback(`the seeded network could not be used: ${net.error}`) : net;
}
