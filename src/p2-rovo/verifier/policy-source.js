// Owner: P2 · Rovo agents
// Where the Verifier gets its policy pages. Today: the sample pages in data/policies/, bundled at build time.
// TODO(P2, after P4's seed lands): read the seeded Confluence pages instead (read:page:confluence), so a hospital that
// edits its policy page changes what PharmaGuard blocks. Keep the same output shape.
import { POLICY_PAGES } from './policy-pages.generated.js';
import { parsePolicyMarkdown } from './parse-policy.js';

let cached;

export function loadPolicyPages() {
  cached ??= POLICY_PAGES.map(({ file, markdown }) => ({
    ...parsePolicyMarkdown(markdown),
    source: `Sample policy page data/policies/${file}`,
  }));
  return cached;
}
