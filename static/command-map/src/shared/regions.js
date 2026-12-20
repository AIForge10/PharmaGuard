// Owner: P1 · 3D map
// The transfer regions the map can show (src/p2-rovo/network/regions.js has the data; tests/p1-map/regions.test.jsx
// fails if this list drifts from it). Arizona is the seeded demo network and the default.
export const DEFAULT_REGION = 'AZ';

// `center` (lon, lat) is the middle of the region's hospitals: the US relief is flat around it. Arizona's is the map's
// origin, where the relief is already flat.
export const MAP_REGIONS = Object.freeze([
  { id: 'AZ', state: 'Arizona', center: null },
  { id: 'TX', state: 'Texas', center: [-97.23, 32.11] },
  { id: 'FL', state: 'Florida', center: [-81.83, 28.68] },
  { id: 'NY', state: 'New York', center: [-74.97, 42.8] },
  { id: 'CA', state: 'California', center: [-121.17, 37.74] },
]);

export const regionName = (id) => MAP_REGIONS.find((r) => r.id === id)?.state ?? MAP_REGIONS[0].state;
