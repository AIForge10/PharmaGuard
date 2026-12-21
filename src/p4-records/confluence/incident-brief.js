// Owner: P4 · Records and launch
// Writes the Confluence incident brief for an approved plan (PG-TR §5.3), under "PharmaGuard Incident Briefs" in the
// seeded space. Re-running for the same plan finds the existing page instead of making a second one.
import { BRIEF_PARENT_TITLE } from '../config.js';
import { ensurePage, findPage } from '../seed/seed-network.js';
import { expectOk } from '../http.js';
import { pageUrl } from '../site.js';
import { formatLocalTime } from '../../p2-rovo/approval/local-time.js';
import { vehicleLabel } from '../../p2-rovo/verifier/policy-verifier.js';

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const tableHtml = (head, rows) =>
  `<table><tbody><tr>${head.map((h) => `<th>${esc(h)}</th>`).join('')}</tr>${rows
    .map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`)
    .join('')}</tbody></table>`;
const a = (href, label) => `<a href="${esc(href)}">${esc(label)}</a>`;

// A brief rebuilt from Jira (repair-brief.js) doesn't know how the plan was approved, so it names no channel.
const channelText = (channel) => (channel === 'map' ? ' via the PharmaGuard map' : channel === 'rovo' ? ' via Rovo' : '');

export const briefTitle = (approval, incident) => `Incident brief ${incident.key}: ${approval.drugName} (${approval.planId})`;

export function briefStorage({ approval, incident, tasks }) {
  const approver = approval.approvedBy ? `<ac:link><ri:user ri:account-id="${esc(approval.approvedBy)}" /></ac:link>` : 'a pharmacist';
  const legs = approval.legs.map((l, i) => [
    esc(`${l.fromName} → ${l.toName}`),
    esc(`${l.units} (${l.cases} cases)`),
    esc(`${l.transitHours} h`),
    esc(l.vehicleLabel ?? vehicleLabel(l.vehicle)), // plain words, never IDs like "tc-van"
    tasks[i] ? a(tasks[i].url, tasks[i].key) : '',
  ]);
  const outcome = (approval.outcome ?? []).map((o) => [esc(o.hospitalName), esc(o.daysOfSupplyDoNothing), esc(o.daysOfSupplyWithPlan)]);
  // Hospital names for the policy lists, whose entries carry only IDs (never show "H4 → H2" to a reader).
  const names = new Map();
  for (const l of approval.legs) names.set(l.from, l.fromName).set(l.to, l.toName);
  for (const o of approval.outcome ?? []) if (o.hospitalId && o.hospitalName) names.set(o.hospitalId, o.hospitalName);
  const route = (from, to) => `${names.get(from) ?? from} → ${names.get(to) ?? to}`;
  const blocked = (approval.blockedMovesAvoided ?? []).map((b) => `<li>${esc(route(b.from, b.to))}: blocked by <strong>${esc(b.citation)}</strong>. ${esc(b.reason)}</li>`);
  const vans = (approval.vehicleRules ?? []).map((v) => `<li>${esc(route(v.from, v.to))}: temperature-controlled van only, by <strong>${esc(v.citation)}</strong>. ${esc(v.reason)}</li>`);

  return [
    '<ac:structured-macro ac:name="info"><ac:rich-text-body><p>Written by PharmaGuard from an approved plan. ',
    'The hospital network is synthetic. PharmaGuard supports operations only and never makes clinical decisions.</p>',
    '</ac:rich-text-body></ac:structured-macro>',
    `<p><strong>Incident:</strong> ${a(incident.url, incident.key)} · <strong>Plan:</strong> ${esc(approval.planId)} · <strong>Drug:</strong> ${esc(approval.drugName)}</p>`,
    `<p><strong>Approved by</strong> ${approver}${channelText(approval.channel)} at ${esc(formatLocalTime(approval.approvedAt, approval.timeZone))}.</p>`,
    supersedesHtml(approval.supersedes),
    '<h2>Transfers</h2>',
    tableHtml(['Route', 'Bags', 'Transit', 'Vehicle', 'Jira task'], legs),
    '<h2>Days of supply: do nothing vs plan</h2>',
    outcome.length ? tableHtml(['Hospital', 'Do nothing', 'With plan'], outcome) : '<p>No outcome data.</p>',
    '<h2>Moves policy blocked</h2>',
    blocked.length ? `<ul>${blocked.join('')}</ul>` : '<p>None.</p>',
    ...(vans.length ? ['<h2>Vehicle policy requires</h2>', `<ul>${vans.join('')}</ul>`] : []),
    '<h2>Approval rule</h2>',
    approval.approvalRule ? `<p><strong>${esc(approval.approvalRule.citation)}:</strong> ${esc(approval.approvalRule.quote)}</p>` : '<p>PG-TR §5.1</p>',
    `<p><em>Planner: ${esc(approval.planner ?? 'unknown')}</em></p>`,
  ].join('');
}

function supersedesHtml(supersedes) {
  if (!supersedes?.planIds?.length) return '';
  const keys = (supersedes.tasks ?? []).map((t) => t.key).join(', ');
  return `<p><strong>Supersedes:</strong> ${esc(supersedes.planIds.join(', '))}${keys ? `. Its open transfer tasks (${esc(keys)}) were closed, so stock moves only once.` : '.'}</p>`;
}

/**
 * Puts a "superseded" banner at the top of an earlier plan's brief on the same incident. Re-running is harmless: a
 * page that already has the banner is left alone. Returns false when there is no such brief.
 */
export async function markBriefSuperseded({ client, seed, approval, incident, planId }) {
  const found = await findPage(client, { spaceId: seed.space.id, title: briefTitle({ ...approval, planId }, incident) });
  if (!found) return false;
  const page = expectOk(await client.confluence(client.route`/wiki/api/v2/pages/${found.id}?body-format=storage`), `Read brief ${found.id}`);
  const value = page.body?.storage?.value ?? '';
  const said = `Plan ${esc(planId)} was replaced by plan`;
  if (value.includes(said)) return true; // Confluence drops HTML comments, so look for the banner text itself
  const banner =
    `<ac:structured-macro ac:name="warning"><ac:parameter ac:name="title">Superseded</ac:parameter><ac:rich-text-body>` +
    `<p>${said} ${esc(approval.planId)}, approved at ${esc(formatLocalTime(approval.approvedAt, approval.timeZone))}. ` +
    `Its transfer tasks were closed before any stock moved. See the brief for ${esc(approval.planId)}.</p></ac:rich-text-body></ac:structured-macro>`;
  expectOk(
    await client.confluence(client.route`/wiki/api/v2/pages/${found.id}`, {
      method: 'PUT',
      body: {
        id: String(found.id),
        status: 'current',
        title: page.title,
        body: { representation: 'storage', value: banner + value },
        version: { number: (page.version?.number ?? 1) + 1, message: `Superseded by ${approval.planId}` },
      },
    }),
    `Mark brief ${found.id} superseded`
  );
  return true;
}

export async function writeIncidentBrief({ client, seed, base, approval, incident, tasks }) {
  const parent = await ensurePage(client, {
    spaceId: seed.space.id,
    parentId: seed.space.homepageId,
    title: BRIEF_PARENT_TITLE,
    storage: '<p>Incident briefs written by PharmaGuard after each approved transfer plan (PG-TR §5.3).</p><ac:structured-macro ac:name="children" />',
  });
  const page = await ensurePage(client, {
    spaceId: seed.space.id,
    parentId: String(parent.id),
    title: briefTitle(approval, incident),
    storage: briefStorage({ approval, incident, tasks }),
  });
  return { id: String(page.id), title: page.title, url: pageUrl(base, page) };
}
