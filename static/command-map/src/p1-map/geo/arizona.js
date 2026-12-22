// Area: 3D map
// Arizona as the stage for the synthetic network: a simplified state outline, real city and interstate coordinates
// (public geography, bundled, nothing fetched), and where each synthetic hospital sits.
//
// The hospitals, their stock and their names stay synthetic (plan safety rule). Only the backdrop is real: each
// synthetic hospital is placed in a real city whose drive times roughly match the policy route table (PG-CC App. A):
//   H1 Northside General      north Phoenix
//   H2 Riverside Medical      Casa Grande      (H1↔H2 ~1 h)
//   H3 Lakeview Community     Prescott         (→H1 ~1.5 h, →H2 ~2.5 h)
//   H4 Hillcrest Regional     Flagstaff        (→H3 ~2 h, →H1 ~3 h, →H2 ~4 h)
//   H5 Eastbrook Children's   Apache Junction  (→H1 ~1 h, →H2 ~1.5 h)

export const PROJECTION = Object.freeze({ lon0: -111.9, lat0: 34.2, scale: 14 });
const COS_LAT0 = Math.cos((PROJECTION.lat0 * Math.PI) / 180);
const round3 = (n) => Math.round(n * 1000) / 1000 + 0; // + 0 turns -0 into 0

// Equirectangular projection to scene units: x east, z south (three.js looks down -z for "north").
export function project(lon, lat) {
  return [round3((lon - PROJECTION.lon0) * COS_LAT0 * PROJECTION.scale), round3(-(lat - PROJECTION.lat0) * PROJECTION.scale)];
}

// Simplified outline (lon, lat), clockwise from the Four Corners. Straight borders are exact; the Colorado River
// edge in the west is approximated with ~20 points.
export const ARIZONA_OUTLINE = Object.freeze([
  [-109.045, 37.0], [-109.045, 31.332], [-111.075, 31.332], [-114.815, 32.494], [-114.72, 32.72], [-114.47, 32.84],
  [-114.53, 33.03], [-114.7, 33.41], [-114.73, 33.7], [-114.5, 33.97], [-114.43, 34.08], [-114.13, 34.31],
  [-114.38, 34.47], [-114.63, 34.87], [-114.57, 35.17], [-114.68, 35.51], [-114.65, 35.85], [-114.74, 36.01],
  [-114.37, 36.14], [-114.05, 36.19], [-114.05, 37.0],
]);

export const CITIES = Object.freeze({
  phoenixNorth: { name: 'Phoenix', lon: -112.07, lat: 33.65 },
  casaGrande: { name: 'Casa Grande', lon: -111.76, lat: 32.88 },
  prescott: { name: 'Prescott', lon: -112.47, lat: 34.54 },
  flagstaff: { name: 'Flagstaff', lon: -111.65, lat: 35.2 },
  apacheJunction: { name: 'Apache Junction', lon: -111.55, lat: 33.41 },
  buckeye: { name: 'Buckeye', lon: -112.58, lat: 33.37 },
});

// Where the active network sits. Suppliers are out of state, on the edges of the map: supply comes in from outside.
export const PLACEMENTS = Object.freeze({
  H1: CITIES.phoenixNorth,
  H2: CITIES.casaGrande,
  H3: CITIES.prescott,
  H4: CITIES.flagstaff,
  H5: CITIES.apacheJunction,
  D1: CITIES.buckeye, // west of Phoenix: in Chandler its label covered Eastbrook's ring in Apache Junction
  S1: { name: 'from California', lon: -115.7, lat: 34.1 },
  S2: { name: 'from New Mexico', lon: -108.2, lat: 33.6 },
  S3: { name: 'from Utah', lon: -112.1, lat: 37.7 },
});

// Other Arizona hospitals for scale: dimmed dots with no data behind them (not part of this synthetic network).
export const CONTEXT_CITIES = Object.freeze([
  { name: 'Tucson', lon: -110.97, lat: 32.22, label: true },
  { name: 'Yuma', lon: -114.62, lat: 32.69, label: true },
  { name: 'Kingman', lon: -114.05, lat: 35.19, label: true },
  { name: 'Lake Havasu City', lon: -114.32, lat: 34.48, label: true },
  { name: 'Sierra Vista', lon: -110.3, lat: 31.55, label: true },
  { name: 'Show Low', lon: -110.03, lat: 34.25, label: true },
  { name: 'Page', lon: -111.46, lat: 36.91, label: true },
  { name: 'Nogales', lon: -110.94, lat: 31.34 },
  { name: 'Payson', lon: -111.33, lat: 34.23 },
  { name: 'Globe', lon: -110.79, lat: 33.39 },
  { name: 'Winslow', lon: -110.7, lat: 35.02 },
  { name: 'Safford', lon: -109.71, lat: 32.83 },
  { name: 'Douglas', lon: -109.55, lat: 31.34 },
  { name: 'Bullhead City', lon: -114.57, lat: 35.15 },
  { name: 'Sedona', lon: -111.76, lat: 34.87 },
  { name: 'Cottonwood', lon: -112.02, lat: 34.74 },
  { name: 'Wickenburg', lon: -112.73, lat: 33.97 },
  { name: 'Holbrook', lon: -110.16, lat: 34.9 },
  { name: 'Mesa', lon: -111.83, lat: 33.42 },
  { name: 'Scottsdale', lon: -111.93, lat: 33.49 },
  { name: 'Glendale', lon: -112.19, lat: 33.54 },
  { name: 'Marana', lon: -111.22, lat: 32.44 },
  { name: 'Gila Bend', lon: -112.72, lat: 32.95 },
]);

// Interstates as rough polylines through the cities they serve.
export const HIGHWAYS = Object.freeze([
  { name: 'I-10', points: [[-114.52, 33.6], [-113.3, 33.67], [-112.07, 33.45], [-111.76, 32.88], [-110.97, 32.22], [-110.3, 32.0], [-109.05, 32.33]] },
  { name: 'I-17', points: [[-112.07, 33.45], [-112.12, 34.3], [-111.85, 34.62], [-111.65, 35.2]] },
  { name: 'I-40', points: [[-114.49, 34.72], [-114.05, 35.19], [-112.9, 35.3], [-111.65, 35.2], [-110.7, 35.02], [-110.16, 34.9], [-109.05, 35.35]] },
  { name: 'I-8', points: [[-114.62, 32.69], [-112.72, 32.95], [-111.76, 32.88]] },
  { name: 'I-19', points: [[-110.97, 32.22], [-110.94, 31.34]] },
]);

const projectAll = (points) => points.map(([lon, lat]) => project(lon, lat));
export const outlinePoints = () => projectAll(ARIZONA_OUTLINE);
export const highwayPaths = () => HIGHWAYS.map((h) => ({ name: h.name, points: projectAll(h.points) }));
export const contextDots = () => CONTEXT_CITIES.map((c) => ({ ...c, pos: project(c.lon, c.lat) }));

// The network with every placed node moved onto the map (pos in scene units) and its city attached: Arizona's
// hospitals by PLACEMENTS, the other regions' hospitals by the city they carry (lon, lat). Nodes with neither keep
// The records module's position; the input is never mutated.
export function placeOnArizona(response) {
  const inner = response?.network;
  if (!inner) return response;
  const own = (node) => (Number.isFinite(node?.lon) && Number.isFinite(node?.lat) ? { name: node.city ?? node.name, lon: node.lon, lat: node.lat } : null);
  const place = (node) => {
    const p = node && (PLACEMENTS[node.id] ?? own(node));
    if (!p) return node;
    const [x, z] = project(p.lon, p.lat);
    return { ...node, city: p.name, pos: { x, z } };
  };
  return {
    ...response,
    network: {
      ...inner,
      hospitals: (inner.hospitals ?? []).map(place),
      depot: inner.depot ? place(inner.depot) : inner.depot,
      suppliers: (inner.suppliers ?? []).map(place),
    },
  };
}
