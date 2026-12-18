// Owner: P4 · Records and launch
// Opens the JSM shortage incident for a drug. One open incident per drug: triggering the same shortage again while
// its incident is open returns that incident; once it is resolved, the next trigger opens a new one.
// Created through the Jira issue API in the seeded project, so it lands in the JSM queue (no portal request type).
import { P4_KEYS } from '../../shared/storage-keys.js';
import { errorMessage, expectOk } from '../http.js';
import { doc, em, heading, link, para, strong, table, text } from '../adf.js';
import { LABELS } from '../config.js';
import { resolveSite } from '../seed/seed-network.js';
import { SEED_INVENTORY, SEED_NETWORK } from '../seed/seed-data.generated.js';
import { issueUrl, siteBaseUrl } from '../site.js';

const SOURCE_LABEL = {
  live: 'Live openFDA record',
  cached: 'Cached openFDA snapshot',
  archive: 'Archived FDA record (Time Machine replay)',
  approval: 'Opened when a transfer plan was approved (no FDA record read)',
  demo: 'Demo trigger (no FDA record read)',
};

/** Days of supply per hospital from the seeded inventory, lowest first. Red = below safety stock (same as P2). */
export function seededSupply(drugId) {
  const safety = SEED_NETWORK.safetyStockDays;
  return SEED_INVENTORY.stock
    .filter((s) => s.drugId === drugId)
    .map((s) => {
      const hospital = SEED_NETWORK.hospitals.find((h) => h.id === s.hospitalId);
      const days = s.dailyUseUnits > 0 ? Math.round((s.stockUnits / s.dailyUseUnits) * 10) / 10 : Infinity;
      return {
        hospitalId: s.hospitalId,
        hospitalName: hospital?.name ?? s.hospitalId,
        stockUnits: s.stockUnits,
        dailyUseUnits: s.dailyUseUnits,
        daysOfSupply: days,
        status: days < safety ? 'red' : days < safety * 2 ? 'amber' : 'green',
      };
    })
    .sort((a, b) => a.daysOfSupply - b.daysOfSupply);
}

export function incidentSummary(drug, belowSafety) {
  const tail = belowSafety > 0 ? `${belowSafety} hospital${belowSafety === 1 ? '' : 's'} below safety stock` : 'no hospital below safety stock yet';
  return `Drug shortage: ${drug.shortName ?? drug.name} (${tail})`;
}

/**
 * @param shortage { drugId, source: 'live'|'cached'|'archive'|'demo'|'approval', fdaStatus?, recordDate?, fdaUrl?, supply? }
 *   'live' | 'cached' | 'archive' mean an FDA record was read; 'demo' and 'approval' mean it was not.
 * `site` (optional) is resolveSite()'s result, so callers that already looked it up don't repeat it.
 * @returns { created, key, id, url, drugId, summary }
 */
export async function ensureShortageIncident({ client, kv, shortage, site }) {
  const drug = SEED_INVENTORY.drugs.find((d) => d.id === shortage?.drugId);
  if (!drug) throw new Error(`"${shortage?.drugId}" is not on the seeded formulary.`);
  const seed = site ?? (await resolveSite({ client, kv }));

  const base = await siteBaseUrl(client);
  const open = (await findOpenIncident({ client, kv, drugId: drug.id })) ?? (await findOpenIncidentInJira({ client, kv, drug, project: seed.project }));
  if (open) return { created: false, ...open, url: issueUrl(base, open.key) };

  const supply = shortage.supply ?? seededSupply(drug.id);
  const belowSafety = supply.filter((r) => r.status === 'red').length;
  const summary = incidentSummary(drug, belowSafety);
  const source = shortage.source ?? 'demo';
  const fields = {
    project: { key: seed.project.key },
    issuetype: { id: seed.issueTypes.incident.id },
    summary,
    description: incidentDescription({ drug, shortage: { ...shortage, source }, supply }),
    labels: [LABELS.app, LABELS.incident, drugLabel(drug), `source-${source}`],
  };

  let res = await client.jira(client.route`/rest/api/3/issue`, { method: 'POST', body: { fields } });
  if (!res.ok && res.status === 400 && res.data?.errors?.labels) {
    delete fields.labels; // some JSM screens hide labels
    res = await client.jira(client.route`/rest/api/3/issue`, { method: 'POST', body: { fields } });
  }
  const issue = expectOk(res, 'Create the shortage incident');
  const record = { key: issue.key, id: String(issue.id), drugId: drug.id, summary, source, createdAt: new Date().toISOString() };
  await kv.set(P4_KEYS.incident(drug.id), record);
  return { created: true, ...record, url: issueUrl(base, issue.key) };
}

const drugLabel = (drug) => `drug-${drug.id}`;

/**
 * The other PharmaGuard installation (Jira vs Confluence) has its own storage, so it may have opened the incident.
 * Ask Jira for an open incident with this drug's label before creating one; remember it here if found.
 */
async function findOpenIncidentInJira({ client, kv, drug, project }) {
  const jql = `project = "${project.key}" AND labels = "${drugLabel(drug)}" AND statusCategory != Done ORDER BY created DESC`;
  const res = await client.jira(client.route`/rest/api/3/search/jql?jql=${jql}&fields=summary&maxResults=1`);
  if (!res.ok) throw new Error(`Could not check Jira for an open shortage incident (${errorMessage(res)}). Try again.`);
  const issue = res.data?.issues?.[0];
  if (!issue) return null;
  const record = { key: issue.key, id: String(issue.id), drugId: drug.id, summary: issue.fields?.summary ?? '', source: 'found-in-jira', createdAt: new Date().toISOString() };
  await kv.set(P4_KEYS.incident(drug.id), record);
  return record;
}

async function findOpenIncident({ client, kv, drugId }) {
  const rec = await kv.get(P4_KEYS.incident(drugId));
  if (!rec) return null;
  const res = await client.jira(client.route`/rest/api/3/issue/${rec.key}?fields=status`);
  // Forget the saved incident only when Jira says it is gone (404) or resolved. Any other error (rate limit, outage,
  // permission blip) must not open a second incident, so it stops here instead.
  if (res.status === 404 || (res.ok && res.data?.fields?.status?.statusCategory?.key === 'done')) {
    await kv.delete(P4_KEYS.incident(drugId));
    return null;
  }
  if (!res.ok) throw new Error(`Could not check shortage incident ${rec.key} (${errorMessage(res)}). Try again.`);
  return rec;
}

export function incidentDescription({ drug, shortage, supply }) {
  const label = SOURCE_LABEL[shortage.source] ?? shortage.source;
  const src = [strong('Source: '), shortage.fdaUrl ? link(label, shortage.fdaUrl) : text(label)];
  // Show an FDA status only when an FDA record was read (live, cached or archive) and it gave one.
  const fdaRead = ['live', 'cached', 'archive'].includes(shortage.source);
  const fda = fdaRead && shortage.fdaStatus ? [strong('FDA status: '), text(shortage.fdaStatus)] : null;
  if (fda && shortage.recordDate) fda.push(text(` · record date ${shortage.recordDate}`));
  const fmt = (d) => (Number.isFinite(d) ? d.toFixed(1) : '∞');
  return doc(
    para(em('Opened by PharmaGuard. The hospital network and stock levels are synthetic demo data.')),
    heading(3, drug.name),
    ...(fda ? [para(...fda)] : []),
    para(...src),
    heading(3, 'Days of supply'),
    table(
      ['Hospital', 'On hand', 'Daily use', 'Days of supply', 'Status'],
      supply.map((r) => [r.hospitalName, `${r.stockUnits} ${drug.unit}s`, String(r.dailyUseUnits), fmt(r.daysOfSupply), r.status.toUpperCase()])
    ),
    para(
      text(
        'Red = below the 3-day safety stock (PG-TR §2.1). Next: PharmaGuard proposes transfers that policy allows; ' +
          'a pharmacist approves before any stock moves (PG-TR §5.1).'
      )
    )
  );
}
