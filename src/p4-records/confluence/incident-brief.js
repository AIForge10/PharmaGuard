// Owner: P4 · Records and launch
// Writes the Confluence incident brief for an approved plan (PG-TR §5.3), under "PharmaGuard Incident Briefs" in the
// seeded space. Re-running for the same plan finds the existing page instead of making a second one.
import { BRIEF_PARENT_TITLE } from '../config.js';
import { ensurePage } from '../seed/seed-network.js';
import { pageUrl } from '../site.js';

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const tableHtml = (head, rows) =>
  `<table><tbody><tr>${head.map((h) => `<th>${esc(h)}</th>`).join('')}</tr>${rows
    .map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`)
    .join('')}</tbody></table>`;
const a = (href, label) => `<a href="${esc(href)}">${esc(label)}</a>`;

export const briefTitle = (approval, incident) => `Incident brief ${incident.key}: ${approval.drugName} (${approval.planId})`;

export function briefStorage({ approval, incident, tasks }) {
  const approver = approval.approvedBy ? `<ac:link><ri:user ri:account-id="${esc(approval.approvedBy)}" /></ac:link>` : 'a pharmacist';
  const legs = approval.legs.map((l, i) => [
    esc(`${l.fromName} → ${l.toName}`),
    esc(`${l.units} (${l.cases} cases)`),
    esc(`${l.transitHours} h`),
    esc(l.vehicle),
    tasks[i] ? a(tasks[i].url, tasks[i].key) : '',
  ]);
  const outcome = (approval.outcome ?? []).map((o) => [esc(o.hospitalName), esc(o.daysOfSupplyDoNothing), esc(o.daysOfSupplyWithPlan)]);
  const blocked = (approval.blockedMovesAvoided ?? []).map((b) => `<li>${esc(`${b.from} → ${b.to}`)}: blocked by <strong>${esc(b.citation)}</strong>. ${esc(b.reason)}</li>`);

  return [
    '<ac:structured-macro ac:name="info"><ac:rich-text-body><p>Written by PharmaGuard from an approved plan. ',
    'The hospital network is synthetic. PharmaGuard supports operations only and never makes clinical decisions.</p>',
    '</ac:rich-text-body></ac:structured-macro>',
    `<p><strong>Incident:</strong> ${a(incident.url, incident.key)} · <strong>Plan:</strong> ${esc(approval.planId)} · <strong>Drug:</strong> ${esc(approval.drugName)}</p>`,
    `<p><strong>Approved by</strong> ${approver} via ${approval.channel === 'map' ? 'the PharmaGuard map' : 'Rovo'} at ${esc(approval.approvedAt)}.</p>`,
    '<h2>Transfers</h2>',
    tableHtml(['Route', 'Bags', 'Transit', 'Vehicle', 'Jira task'], legs),
    '<h2>Days of supply: do nothing vs plan</h2>',
    outcome.length ? tableHtml(['Hospital', 'Do nothing', 'With plan'], outcome) : '<p>No outcome data.</p>',
    '<h2>Moves policy blocked</h2>',
    blocked.length ? `<ul>${blocked.join('')}</ul>` : '<p>None.</p>',
    '<h2>Approval rule</h2>',
    approval.approvalRule ? `<p><strong>${esc(approval.approvalRule.citation)}:</strong> ${esc(approval.approvalRule.quote)}</p>` : '<p>PG-TR §5.1</p>',
    `<p><em>Planner: ${esc(approval.planner ?? 'unknown')}</em></p>`,
  ].join('');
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
