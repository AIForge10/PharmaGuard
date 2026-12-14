// Owner: P2 · Rovo agents
// Where the Verifier gets its policy pages.
//   1. Confluence first: for each policy, the page with the same title as the sample page (for example
//      "Cold-Chain and Temperature Limits for Drug Transport"), read as the app (scope read:page:confluence).
//      P4's seed and scripts/publish-sample-policies.mjs publish pages with these titles.
//   2. Bundled fallback, per policy: the sample page from data/policies/ when the Confluence page is missing,
//      unreadable or has no Rules table for that policy ID. Every result says which source each policy came from.
// So a hospital that edits its Confluence policy page changes what PharmaGuard blocks.
import api, { route } from '@forge/api';
import { POLICY_PAGES } from './policy-pages.generated.js';
import { parsePolicyMarkdown } from './parse-policy.js';
import { storageToMarkdown } from './storage-format.js';

const CONFLUENCE_TIMEOUT_MS = 3000; // Rovo actions must finish in ~10 s

let bundled;

export function loadBundledPolicyPages() {
  bundled ??= POLICY_PAGES.map(({ file, markdown }) => ({
    ...parsePolicyMarkdown(markdown),
    source: `Sample policy page data/policies/${file}`,
  }));
  return bundled;
}

// Latest current page with this exact title, or null.
export async function fetchConfluencePage(title) {
  const res = await api
    .asApp()
    .requestConfluence(route`/wiki/api/v2/pages?title=${title}&body-format=storage&status=current&limit=10`, {
      headers: { Accept: 'application/json' },
    });
  if (!res.ok) throw new Error(`Confluence returned HTTP ${res.status}`);
  const data = await res.json();
  const page = (data.results ?? [])
    .filter((p) => p.title === title)
    .sort((a, b) => String(b.version?.createdAt ?? '').localeCompare(String(a.version?.createdAt ?? '')))[0];
  if (!page) return null;
  const base = data._links?.base ?? '';
  return {
    id: page.id,
    title: page.title,
    body: page.body?.storage?.value ?? '',
    version: page.version?.number,
    url: page._links?.webui ? `${base}${page._links.webui}` : undefined,
  };
}

async function withTimeout(promise, ms) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`no answer within ${ms / 1000} s`)), ms);
  });
  try {
    return await Promise.race([promise, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

export async function loadPolicies({ fetchPage = fetchConfluencePage, timeoutMs = CONFLUENCE_TIMEOUT_MS } = {}) {
  const results = await Promise.all(
    loadBundledPolicyPages().map(async (fallback) => {
      const use = (note) => ({ page: fallback, from: 'bundled', note });
      try {
        const found = await withTimeout(fetchPage(fallback.title), timeoutMs);
        if (!found) return use('No Confluence page with this title; using the bundled sample page.');
        const parsed = parsePolicyMarkdown(storageToMarkdown(found.body, found.title));
        if (parsed.policyId !== fallback.policyId || parsed.rules.length === 0) {
          return use(`Confluence page "${found.title}" has no ${fallback.policyId} Rules table; using the bundled sample page.`);
        }
        const where = found.url ? ` ${found.url}` : '';
        return {
          page: { ...parsed, source: `Confluence page "${found.title}" (version ${found.version ?? '?'})${where}` },
          from: 'confluence',
        };
      } catch (err) {
        return use(`Confluence not reachable (${err.message}); using the bundled sample page.`);
      }
    }),
  );
  const pages = results.map((r) => r.page);
  const sources = results.map((r) => ({ policyId: r.page.policyId, from: r.from, source: r.page.source, ...(r.note ? { note: r.note } : {}) }));
  const fromConfluence = sources.filter((s) => s.from === 'confluence').length;
  const summary =
    fromConfluence === sources.length
      ? 'All policies read from Confluence.'
      : fromConfluence === 0
        ? 'Policies read from the bundled sample pages (none found in Confluence).'
        : `${fromConfluence} of ${sources.length} policies read from Confluence; the rest from the bundled sample pages.`;
  return { pages, sources, summary };
}
