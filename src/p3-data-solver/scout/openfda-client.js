// Owner: P3 · data and solver
// Thin client for openFDA drug shortages. In Forge we call via @forge/api's fetch (backend fetch, api.fda.gov
// declared in manifest with inScopeEUD: false). In Node (tests / scripts) we use the global fetch. No customer
// data is ever sent; the only query parameter is our API key and the search filter.
//
// Docs: https://open.fda.gov/apis/drug/shortages/
// Key : Forge env variable OPENFDA_API_KEY (encrypted in production).

const BASE = 'https://api.fda.gov/drug/shortages.json';

/** @param {{apiKey: string, search?: string, limit?: number, skip?: number, fetchFn?: typeof fetch}} opts */
export async function fetchShortages({ apiKey, search, limit = 100, skip = 0, fetchFn } = {}) {
  if (!apiKey) throw new Error('OPENFDA_API_KEY missing');
  const qs = new URLSearchParams({ api_key: apiKey, limit: String(limit), skip: String(skip) });
  if (search) qs.set('search', search);
  const url = `${BASE}?${qs.toString()}`;

  const f = fetchFn ?? (globalThis.fetch?.bind(globalThis));
  if (!f) throw new Error('fetch is not available; pass fetchFn');
  const res = await f(url);

  if (res.status === 404) return { meta: { total: 0 }, results: [] }; // openFDA returns 404 when no rows match
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`openFDA ${res.status}: ${body.slice(0, 200)}`);
  }
  return res.json();
}

/**
 * High-level: fetch everything currently in shortage for our formulary's generic names.
 * Returns the raw openFDA results array; formulary-match.js narrows it down.
 */
export async function fetchCurrentShortagesForGenerics(genericNames, { apiKey, fetchFn } = {}) {
  const terms = genericNames.map((g) => `generic_name:"${g}"`).join('+');
  // openFDA uses + for AND, | for OR. We want OR across generics.
  const search = genericNames.map((g) => `generic_name:"${g}"`).join(' ');
  const out = [];
  let skip = 0;
  // openFDA max limit per request is 1000; a single page is plenty for a handful of generics.
  // Loop just in case.
  for (;;) {
    const page = await fetchShortages({ apiKey, search, limit: 100, skip, fetchFn });
    const results = page.results ?? [];
    out.push(...results);
    if (results.length < 100) break;
    skip += 100;
    if (skip >= 1000) break; // safety cap
  }
  return out;
}
