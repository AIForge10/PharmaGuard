// Area: Rovo agents
// Dev helper: publishes the four sample policies (data/policies/*.md) to a Confluence space, so the Policy Verifier
// can read them from Confluence. Safe to re-run: existing pages with the same title are updated, not duplicated.
// The records module's seed button does the same for judges; this is for testing before the seed exists.
//
// Run it yourself: `npm run publish:policies`. It asks for the site, space key, your Atlassian email and an API token
// (hidden while you paste). The token is only used for these requests; it never goes into git or chat.
import { POLICY_PAGES } from '../src/p2-rovo/verifier/policy-pages.generated.js';
import { createInterface } from 'node:readline';
import { markdownToStorage } from '../src/p2-rovo/verifier/storage-format.js';

const PARENT_TITLE = 'PharmaGuard Sample Policies';
const PARENT_BODY =
  '<p><strong>Sample policies for the PharmaGuard demo.</strong> Synthetic content for a fictional health network; ' +
  'not real clinical, legal or regulatory guidance. PharmaGuard’s Policy Verifier reads the pages below and cites ' +
  'their sections. Edit a Rules table and PharmaGuard follows the change.</p>';

// Anything not set in the environment is asked for; the token is read without echoing it.
// One reader for every question, consumed line by line, so answers typed (or piped) early are never lost.
let rl;
let lines;
let hiding = false;
let currentPrompt = '';
async function ask(question, { hidden = false, fallback = '' } = {}) {
  if (!rl) {
    rl = createInterface({ input: process.stdin, output: process.stdout, terminal: Boolean(process.stdin.isTTY) });
    const write = rl._writeToOutput.bind(rl);
    // While hiding, show only the prompt itself, never the characters typed after it.
    rl._writeToOutput = (s) => write(hiding ? (s.includes(currentPrompt) ? currentPrompt : '') : s);
    lines = rl[Symbol.asyncIterator]();
  }
  currentPrompt = fallback ? `${question}[${fallback}] ` : question;
  hiding = hidden;
  rl.setPrompt(currentPrompt);
  rl.prompt();
  const { value = '' } = await lines.next();
  if (hidden) {
    hiding = false;
    process.stdout.write('\n');
  }
  return value.trim() || fallback;
}

const env = process.env;
const CONFLUENCE_SITE = env.CONFLUENCE_SITE || (await ask('Site address: ', { fallback: 'one-atlas-gkxd.atlassian.net' }));
// The app reads policies only from its trusted space: POLICY_SPACE_KEY (development: PG) or the records module's seeded PGPOL.
const CONFLUENCE_SPACE_KEY = env.CONFLUENCE_SPACE_KEY || (await ask('Confluence space key: ', { fallback: 'PG' }));
const CONFLUENCE_EMAIL = env.CONFLUENCE_EMAIL || (await ask('Your Atlassian email: '));
const CONFLUENCE_API_TOKEN = env.CONFLUENCE_API_TOKEN || (await ask('Your API token (hidden while you paste): ', { hidden: true }));
rl?.close();
if (!CONFLUENCE_SITE || !CONFLUENCE_SPACE_KEY || !CONFLUENCE_EMAIL || !CONFLUENCE_API_TOKEN) {
  console.error('Site, space key, email and API token are all needed.');
  process.exit(1);
}

const base = `https://${CONFLUENCE_SITE.replace(/^https?:\/\//, '').replace(/\/.*$/, '')}/wiki/api/v2`;
const auth = `Basic ${Buffer.from(`${CONFLUENCE_EMAIL}:${CONFLUENCE_API_TOKEN}`).toString('base64')}`;

async function call(method, path, body) {
  const res = await fetch(`${base}${path}`, {
    method,
    headers: { Authorization: auth, Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error(`${method} ${path} → HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
  return res.status === 204 ? null : res.json();
}

async function upsert(spaceId, title, value, parentId) {
  const q = new URLSearchParams({ 'space-id': spaceId, title, status: 'current' });
  const existing = (await call('GET', `/pages?${q}`)).results?.find((p) => p.title === title);
  const body = { representation: 'storage', value };
  if (existing) {
    await call('PUT', `/pages/${existing.id}`, {
      id: existing.id,
      status: 'current',
      title,
      body,
      version: { number: existing.version.number + 1, message: 'Updated by scripts/publish-sample-policies.mjs' },
    });
    console.log(`  updated  ${title}`);
    return existing.id;
  }
  const created = await call('POST', '/pages', { spaceId, status: 'current', title, body, ...(parentId ? { parentId } : {}) });
  console.log(`  created  ${title}`);
  return created.id;
}

try {
  const space = (await call('GET', `/spaces?keys=${encodeURIComponent(CONFLUENCE_SPACE_KEY)}`)).results?.[0];
  if (!space) throw new Error(`No Confluence space with key "${CONFLUENCE_SPACE_KEY}" on ${CONFLUENCE_SITE}.`);
  console.log(`Publishing to space ${space.name} (${CONFLUENCE_SPACE_KEY}) on ${CONFLUENCE_SITE}`);
  const parentId = await upsert(space.id, PARENT_TITLE, PARENT_BODY);
  for (const { markdown } of POLICY_PAGES) {
    const title = markdown.match(/^# (.+)$/m)[1].trim();
    await upsert(space.id, title, markdownToStorage(markdown), parentId);
  }
  console.log('Done. Ask PharmaGuard "What do our policies block?" and check that the sources say Confluence.');
} catch (err) {
  console.error(`Failed: ${err.message}`);
  if (/HTTP (401|403|404)/.test(err.message)) {
    console.error('Check that the email and API token are right (Atlassian answers 404 for a wrong login), and that the space key exists.');
  }
  process.exit(1);
}
