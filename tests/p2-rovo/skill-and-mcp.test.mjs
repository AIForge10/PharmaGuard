// Owner: P2 · Rovo agents. Run: npm test
// Keeps skills/shortage-playbook/SKILL.md inside Forge's rovo:skill rules and in step with manifest.yml.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const skill = readFileSync(new URL('../../skills/shortage-playbook/SKILL.md', import.meta.url), 'utf8');
const manifest = readFileSync(new URL('../../manifest.yml', import.meta.url), 'utf8');

const [, front, body] = skill.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/) ?? [];
const field = (name) => front?.match(new RegExp(`^${name}:\\s*(.+)$`, 'm'))?.[1].trim();

// Lists under a manifest key, e.g. the `tools:` of rovo:mcp.
function listAfter(anchor, key) {
  const start = manifest.indexOf(anchor);
  assert.ok(start >= 0, `${anchor} is in manifest.yml`);
  const rest = manifest.slice(manifest.indexOf(`${key}:`, start) + key.length + 1);
  const items = [];
  for (const line of rest.split('\n').slice(1)) {
    const m = line.match(/^\s+- ([\w.-]+)\s*$/);
    if (!m) break;
    items.push(m[1]);
  }
  return items;
}

const actionKeys = [...manifest.matchAll(/^    - key: ([\w-]+)\n      name: .+\n      function:/gm)].map((m) => m[1]);

test('SKILL.md frontmatter follows the rovo:skill rules', () => {
  assert.ok(front, 'SKILL.md starts with YAML frontmatter');
  assert.equal(field('name'), 'shortage-playbook', 'name matches the directory');
  assert.match(field('name'), /^[a-z0-9]+(-[a-z0-9]+)*$/);
  assert.ok(field('name').length <= 55);
  const description = field('description');
  assert.ok(description.length >= 50 && description.length <= 1024, 'description is 50–1024 characters');
  assert.ok(field('compatibility').length <= 500);
  assert.ok(body.split('\n').length <= 500, 'body stays under 500 lines');
});

test('the prompt and skill ask for plain vehicle names, not raw vehicle IDs', () => {
  for (const [name, text] of [['manifest.yml', manifest], ['SKILL.md', skill]]) {
    assert.match(text, /temperature-controlled van/i, `${name} says temperature-controlled van`);
    assert.match(text, /standard courier/i, `${name} says standard courier`);
    assert.match(text, /vehicleLabel/, `${name} points the agent at vehicleLabel`);
    assert.doesNotMatch(text, /tc-van|standard-courier|TC-Van/, `${name} never tells the agent to write a raw vehicle ID`);
  }
});

test('the prompt and skill tell the agent to pass on the earlierPlan warning', () => {
  for (const [name, text] of [['manifest.yml', manifest], ['SKILL.md', skill]]) {
    assert.match(text, /earlierPlan/, `${name} explains the earlierPlan warning`);
  }
});

test('skill tools, MCP tools and the agent all point at real actions', () => {
  const allowed = field('allowed-tools').split(/\s+/);
  const deps = listAfter('rovo:skill:', 'tools');
  const mcpTools = listAfter('rovo:mcp:', 'tools');
  for (const t of [...allowed, ...deps, ...mcpTools]) assert.ok(actionKeys.includes(t), `${t} is an action in manifest.yml`);
  for (const t of deps) assert.ok(allowed.includes(t), `allowed-tools includes dependency ${t}`);
  for (const t of deps) assert.ok(body.includes(`\`${t}\``), `SKILL.md explains ${t}`);
  assert.ok(!mcpTools.includes('approve-plan'), 'approvals are not exposed to outside MCP clients');
  assert.deepEqual(listAfter('rovo:agent:', 'skills'), ['shortage-playbook']);
});

test('app.rovo metadata stays within Forge limits', () => {
  const tag = manifest.match(/^  rovo:\n    tag: (\S+)$/m)?.[1];
  assert.ok(tag && tag.length <= 8);
  const description = manifest.match(/^    description: (.+)$/m)?.[1];
  assert.ok(description.length <= 100);
  assert.ok(listAfter('  rovo:\n    tag:', 'keywords').join('').length <= 50);
});

test('skill discovery covers tool opt-out wording and the default supply query', () => {
  const description = field('description');
  assert.match(description, /without the tools.*call days-of-supply first/i);
  assert.match(description, /all Arizona hospitals and demo saline/i);
});

test('the agent prompt and days-of-supply action call the tool even when asked to avoid tools', () => {
  const prompt = manifest.match(/prompt: \|\n([\s\S]*?)\n      conversationStarters:/)?.[1] ?? '';
  const action = manifest.match(/- key: days-of-supply\n[\s\S]*?description: >\n([\s\S]*?)\n      inputs:/)?.[1] ?? '';
  for (const [name, text] of [['agent prompt', prompt], ['days-of-supply description', action]]) {
    assert.match(text, /without the\s+tools/i, `${name} covers the tool opt-out wording`);
    assert.match(text, /days-of-supply|this action|call\s+immediately/i, `${name} tells Rovo to call the action`);
    assert.match(text, /permission|confirmation/i, `${name} says the read needs no permission`);
  }
  assert.match(prompt, /every Arizona hospital and the demo saline/i);
});
