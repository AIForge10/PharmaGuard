// Area: Rovo agents
// Where the Verifier gets its policy pages.
//   1. Confluence first, from ONE trusted space only: the space the records module's seed creates (PGPOL, src/p4-records/config.js),
//      or the space named by the Forge variable POLICY_SPACE_KEY. Pages with the same title in any other space are
//      ignored, so a copy in a personal or test space can't change what PharmaGuard blocks.
//   2. A Confluence page is used only if it is complete: it is the right policy, still has every rule the bundled
//      sample has, and every number PharmaGuard enforces can be read (policyPageIssues). Otherwise that policy fails
//      closed to the bundled sample, and the summary carries a warning saying why.
//   3. Bundled fallback, per policy, when the page is missing or Confluence can't be reached.
// So a hospital that edits its Confluence policy page changes what PharmaGuard blocks, but a broken edit can't
// silently switch a safety rule off.
import api, { route } from '@forge/api';
import { POLICY_PAGES } from './policy-pages.generated.js';
import { parsePolicyMarkdown } from './parse-policy.js';
import { storageToMarkdown } from './storage-format.js';
import { policyPageIssues } from './policy-verifier.js';
import { CONFLUENCE_SPACE } from '../../p4-records/config.js';

const CONFLUENCE_TIMEOUT_MS = 3000; // Rovo actions must finish in ~10 s

export const policySpaceKey = () => process.env.POLICY_SPACE_KEY || CONFLUENCE_SPACE.key;

let bundled;

export function loadBundledPolicyPages() {
  bundled ??= POLICY_PAGES.map(({ markdown }) => {
    const page = parsePolicyMarkdown(markdown);
    return { ...page, source: `Sample policy page "${page.title}" (${page.policyId})` };
  });
  return bundled;
}

async function asAppRequest(path) {
  const res = await api.asApp().requestConfluence(path, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`Confluence returned HTTP ${res.status}`);
  return res.json();
}

// Returns fetchPage(title) → the current page with exactly this title in the trusted space, or null.
// The space is looked up once per fetcher. `request` is injectable for tests.
export function confluencePageFetcher({ spaceKey = policySpaceKey(), request = asAppRequest } = {}) {
  let spaceId;
  const space = () => {
    spaceId ??= request(route`/wiki/api/v2/spaces?keys=${spaceKey}`).then((data) => {
      const found = (data.results ?? []).find((s) => s.key === spaceKey);
      if (!found) throw new Error(`no Confluence space with key ${spaceKey}`);
      return String(found.id);
    });
    return spaceId;
  };
  return async (title) => {
    const id = await space();
    const data = await request(route`/wiki/api/v2/pages?space-id=${id}&title=${title}&body-format=storage&status=current&limit=10`);
    // Belt and braces: never trust a page from another space, even if the API returned one.
    const page = (data.results ?? []).find((p) => p.title === title && String(p.spaceId) === id);
    if (!page) return null;
    const base = data._links?.base ?? '';
    return {
      id: page.id,
      title: page.title,
      spaceKey,
      body: page.body?.storage?.value ?? '',
      version: page.version?.number,
      url: page._links?.webui ? `${base}${page._links.webui}` : undefined,
    };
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

export async function loadPolicies({ fetchPage = confluencePageFetcher(), timeoutMs = CONFLUENCE_TIMEOUT_MS } = {}) {
  const results = await Promise.all(
    loadBundledPolicyPages().map(async (fallback) => {
      const use = (note, warning) => ({ page: fallback, from: 'bundled', note, warning });
      try {
        const found = await withTimeout(fetchPage(fallback.title), timeoutMs);
        if (!found) return use('No Confluence page with this title in the policy space; using the bundled sample page.');
        const parsed = parsePolicyMarkdown(storageToMarkdown(found.body, found.title));
        const issues = policyPageIssues(parsed, fallback);
        if (issues.length) {
          const why = `Confluence page "${found.title}" ${issues.join('; ')}, so PharmaGuard used the bundled sample ${fallback.policyId} instead. Fix the page to use it.`;
          return use(why, why);
        }
        // The Dec 17 sample still passes schema validation. Respect its restriction,
        // but make the difference visible even when every page was readable.
        const legacyCourier = parsed.policyId === 'PG-CC' && parsed.rules.some(
          (rule) => rule.ruleId === 'CC-3.2' && /^block the route/i.test(rule.effect)
        );
        const where = found.url ? ` ${found.url}` : '';
        const space = found.spaceKey ? ` in space ${found.spaceKey}` : '';
        return {
          page: { ...parsed, source: `Confluence page "${found.title}"${space} (version ${found.version ?? '?'})${where}` },
          from: 'confluence',
          warning: legacyCourier
            ? 'PG-CC §3.2 blocks the route, unlike the current van-only sample. Review the site policy. For an outdated demo, run Update sample policy pages.'
            : undefined,
        };
      } catch (err) {
        return use(`Confluence not reachable (${err.message}); using the bundled sample page.`);
      }
    }),
  );
  const pages = results.map((r) => r.page);
  const sources = results.map((r) => ({
    policyId: r.page.policyId,
    from: r.from,
    source: r.page.source,
    ...(r.note ? { note: r.note } : {}),
    ...(r.warning ? { warning: r.warning } : {}),
  }));
  const fromConfluence = sources.filter((s) => s.from === 'confluence').length;
  const warnings = sources.filter((s) => s.warning).map((s) => s.warning);
  const base =
    fromConfluence === sources.length
      ? 'All policies read from Confluence.'
      : fromConfluence === 0
        ? 'Policies read from the bundled sample pages (none usable in Confluence).'
        : `${fromConfluence} of ${sources.length} policies read from Confluence; the rest from the bundled sample pages.`;
  const summary = warnings.length ? `${base} Warning: ${warnings.join(' ')}` : base;
  return { pages, sources, summary, warnings };
}
