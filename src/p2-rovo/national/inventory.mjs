// Synthetic monitoring sites. Only the transfer regions' hospitals have policy-approved routes.
// State, city, longitude, latitude, stock (bags), daily use (bags).
const sites = [
  ['AK','Anchorage',-149.9,61.2,330,55], ['AL','Birmingham',-86.8,33.5,180,60],
  ['AR','Little Rock',-92.3,34.7,510,60], ['CA','Sacramento',-121.5,38.6,192,96],
  ['CO','Denver',-105,39.7,560,80], ['CT','Hartford',-72.7,41.8,245,70],
  ['DE','Dover',-75.5,39.2,180,45], ['FL','Orlando',-81.4,28.5,190,95],
  ['GA','Atlanta',-84.4,33.7,405,90], ['HI','Honolulu',-157.9,21.3,420,70],
  ['IA','Des Moines',-93.6,41.6,225,50], ['ID','Boise',-116.2,43.6,360,45],
  ['IL','Peoria',-89.6,40.7,260,65], ['IN','Indianapolis',-86.2,39.8,240,80],
  ['KS','Wichita',-97.3,37.7,450,50], ['KY','Lexington',-84.5,38,135,60],
  ['LA','Baton Rouge',-91.1,30.5,320,80], ['MA','Boston',-71.1,42.4,600,100],
  ['MD','Frederick',-77.4,39.4,200,50], ['ME','Bangor',-68.8,44.8,350,50],
  ['MI','Lansing',-84.6,42.7,270,60], ['MN','Minneapolis',-93.3,45,200,80],
  ['MO','Columbia',-92.3,39,325,50], ['MS','Jackson',-90.2,32.3,165,55],
  ['MT','Helena',-112,46.6,280,40], ['NC','Raleigh',-78.6,35.8,100,80],
  ['ND','Bismarck',-100.8,46.8,225,45], ['NE','Lincoln',-96.7,40.8,270,60],
  ['NH','Concord',-71.5,43.2,180,40], ['NJ','Trenton',-74.7,40.2,150,75],
  ['NM','Albuquerque',-106.7,35.1,360,80], ['NV','Reno',-119.8,39.5,320,40],
  ['NY','Syracuse',-76.1,43,350,70], ['OH','Columbus',-83,40,135,90],
  ['OK','Oklahoma City',-97.5,35.5,210,60], ['OR','Salem',-123,44.9,360,60],
  ['PA','Harrisburg',-76.9,40.3,480,80], ['RI','Providence',-71.4,41.8,200,50],
  ['SC','Columbia',-81,34,225,50], ['SD','Pierre',-100.4,44.4,140,40],
  ['TN','Nashville',-86.8,36.2,640,80], ['TX','Austin',-97.7,30.3,225,100],
  ['UT','Salt Lake City',-111.9,40.8,375,75], ['VA','Richmond',-77.4,37.5,210,70],
  ['VT','Montpelier',-72.6,44.3,180,40], ['WA','Spokane',-117.4,47.7,360,60],
  ['WI','Madison',-89.4,43.1,195,65], ['WV','Charleston',-81.6,38.3,360,45],
  ['WY','Casper',-106.3,42.8,120,50],
];

// `regions` are the other transfer regions (SEED_REGIONS.regions): their hospitals replace that state's monitoring
// site. `region` on a row names the transfer region it belongs to; monitoring sites have none.
export function nationalInventory(network, inventory, placements, regions = []) {
  const drug = inventory.drugs.find((d) => d.demoShortage);
  const transfer = new Set(['AZ', ...regions.map((r) => r.id)]);
  const rows = sites.filter(([state]) => !transfer.has(state)).map(([state, city, lon, lat, stockUnits, dailyUseUnits]) => ({
    id: state, state, city, lon, lat, name: city + ' Demo Hospital', stockUnits, dailyUseUnits, region: null,
  }));
  for (const { id, name } of network.hospitals) {
    const { lon, lat, name: city } = placements[id];
    const { stockUnits, dailyUseUnits } = inventory.stock.find((s) => s.hospitalId === id && s.drugId === drug.id);
    rows.push({ id, state: 'AZ', city, lon, lat, name, stockUnits, dailyUseUnits, region: 'AZ' });
  }
  for (const region of regions) {
    for (const { id, name, city, lon, lat } of region.network.hospitals) {
      const { stockUnits, dailyUseUnits } = region.stock.find((s) => s.hospitalId === id);
      rows.push({ id, state: region.id, city, lon, lat, name, stockUnits, dailyUseUnits, region: region.id });
    }
  }
  return rows.map((row) => ({ ...row, days: row.stockUnits / row.dailyUseUnits }));
}

// Supply, policy and plan still come from the resolver. Never hide storage errors.
export function previewApi(api, network, inventory) {
  return {
    ...api,
    async getNetwork(opts) {
      const response = await api.getNetwork(opts);
      return response?.ok === true && !response.network
        ? { ...response, preview: true, network, inventory }
        : response;
    },
  };
}
