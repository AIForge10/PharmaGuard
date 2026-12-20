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
 * `base` (optional) is siteBaseUrl()'s result, for the same reason.
 * @returns { created, key, id, url, drugId, summary }
 */
export async function ensureShortageIncident({ client, kv, shortage, site, base: knownBase }) {
  const drug = SEED_INVENTORY.drugs.find((d) => d.id === shortage?.drugId);
  if (!drug) throw new Error(`"${shortage?.drugId}" is not on the seeded formulary.`);
  const seed = site ?? (await resolveSite({ client, kv, includeSpace: false }));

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

  const base = knownBase ?? (await siteBaseUrl(client));
  const project = seed.project;
  const propertyKey = `pharmaguard.incident.${drug.id}`;
  const property = (key) => client.route`/rest/api/3/project/${project.id}/properties/${key}`;
  const readLatest = async () => {
    const res = await client.jira(property(propertyKey));
    if (res.status === 404) return null;
    const record = expectOk(res, 'Read the shared shortage incident').value;
    if (!record?.id || !record.key || record.drugId !== drug.id) throw new Error('The shared shortage incident record is unreadable.');
    return record;
  };
  const save = async (record) => {
    await kv.set(P4_KEYS.incident(drug.id), record);
    expectOk(await client.jira(property(propertyKey), { method: 'PUT', body: record }), 'Save the shared shortage incident');
  };
  const result = (record, created = false) => ({ created, ...record, url: issueUrl(base, record.key) });

  const previous = await readLatest();
  if (await incidentIsOpen(client, project, previous)) return result(previous);

  // Each Jira and Confluence installation sees the same Jira project properties.
  // Use the previous incident's ID as the generation of the next creation claim.
  // Jira returns 201 when a property is first created and 200 when it is updated.
  // Only the creator of this claim may issue a new POST /issue. A separate
  // property stores the incident itself, so a competing PUT cannot erase it.
  const claimPath = property(`${propertyKey}.after.${previous?.id ?? 'first'}`);
  const claim = await client.jira(claimPath, { method: 'PUT', body: { claimed: true } });
  expectOk(claim, 'Claim shortage incident creation');
  if (![200, 201].includes(claim.status)) throw new Error('Jira did not confirm the shortage incident creation claim.');
  const ownsClaim = claim.status === 201;
  let retainClaim = !ownsClaim;

  try {
    // A preceding request may have finished while this request was claiming.
    const current = await readLatest();
    if (await incidentIsOpen(client, project, current)) return result(current);
    if (current?.id !== previous?.id) throw new Error('The shortage incident changed. Try again.');

    // Migrate older installation-local incidents and recover a creation whose
    // response was lost. Search is eventually consistent, so absence from
    // search alone never authorizes a competing request to create an issue.
    const cached = await kv.get(P4_KEYS.incident(drug.id));
    const existing = await incidentIsOpen(client, project, cached)
      ? cached
      : await findOpenIncidentInJira({ client, drug, project });
    if (existing) {
      const latest = await readLatest();
      if (latest?.id !== previous?.id) {
        if (await incidentIsOpen(client, project, latest)) return result(latest);
        throw new Error('The shortage incident changed. Try again.');
      }
      retainClaim = true;
      await save(existing);
      return result(existing);
    }
    if (!ownsClaim) {
      throw new Error('Shortage incident creation is in progress or its result is unconfirmed. Try again after Jira finishes checking. If it persists, ask a project admin to verify the previous creation.');
    }
    const latest = await readLatest();
    if (latest?.id !== previous?.id) {
      if (await incidentIsOpen(client, project, latest)) return result(latest);
      throw new Error('The shortage incident changed. Try again.');
    }

    // A transport error or a server error may leave a successfully created
    // issue. Retain the claim in that case; a retry can recover it from Jira
    // when the issue becomes searchable. Release only for a definite rejection.
    const create = async () => {
      retainClaim = true;
      const res = await client.jira(client.route`/rest/api/3/issue`, { method: 'POST', body: { fields } });
      if (!res.ok && [400, 401, 403, 404, 422, 429].includes(res.status)) retainClaim = false;
      return res;
    };
    let res = await create();
    if (res.status === 400 && res.data?.errors?.labels) {
      delete fields.labels; // some JSM screens hide labels
      res = await create();
    }
    const issue = expectOk(res, 'Create the shortage incident');
    if (!issue?.id || !issue.key) throw new Error('Jira did not return the created incident ID.');
    const record = { key: issue.key, id: String(issue.id), drugId: drug.id, summary, source, createdAt: new Date().toISOString() };
    // Remember the ID locally before the shared write, so this installation
    // can recover by ID even if Jira search has not indexed the issue yet.
    await save(record);
    return result(record, true);
  } finally {
    if (ownsClaim && !retainClaim) {
      const released = await client.jira(claimPath, { method: 'DELETE' });
      if (released.status !== 404) expectOk(released, 'Release the shortage incident creation claim');
    }
  }
}

const drugLabel = (drug) => `drug-${drug.id}`;

/**
 * Finds incidents created before the shared record existed, including ones
 * created on screens that did not accept labels. Verify search results by ID
 * before using them, since even resolved issues can remain in the search index.
 */
async function findOpenIncidentInJira({ client, drug, project }) {
  const prefix = `Drug shortage: ${drug.shortName ?? drug.name} (`;
  const jql = `project = "${project.key}" AND (labels = "${drugLabel(drug)}" OR summary ~ "Drug shortage") AND statusCategory != Done ORDER BY created DESC`;
  let nextPageToken;
  do {
    const query = new URLSearchParams({ jql, fields: 'summary,labels', maxResults: '50' });
    if (nextPageToken) query.set('nextPageToken', nextPageToken);
    const res = await client.jira(client.route`/rest/api/3/search/jql?${query}`);
    if (!res.ok) throw new Error(`Could not check Jira for an open shortage incident (${errorMessage(res)}). Try again.`);
    if (!Array.isArray(res.data?.issues)) throw new Error('Jira returned an unreadable shortage incident search.');
    for (const issue of res.data.issues) {
      if (!issue.fields?.labels?.includes(drugLabel(drug)) && !issue.fields?.summary?.startsWith(prefix)) continue;
      const record = { key: issue.key, id: String(issue.id), drugId: drug.id, summary: issue.fields?.summary ?? '', source: 'found-in-jira', createdAt: new Date().toISOString() };
      if (await incidentIsOpen(client, project, record)) return record;
    }
    nextPageToken = res.data.nextPageToken;
  } while (nextPageToken);
  return null;
}

async function incidentIsOpen(client, project, record) {
  if (!record) return false;
  const res = await client.jira(client.route`/rest/api/3/issue/${record.key}?fields=status,project`);
  if (res.status === 404) return false;
  if (!res.ok) throw new Error(`Could not check shortage incident ${record.key} (${errorMessage(res)}). Try again.`);
  if (String(res.data?.id) !== String(record.id) || String(res.data?.fields?.project?.id) !== String(project.id)) {
    throw new Error(`Shortage incident ${record.key} does not match the saved incident in ${project.key}.`);
  }
  const category = res.data?.fields?.status?.statusCategory?.key;
  if (!category) throw new Error(`Could not read the status of shortage incident ${record.key}. Try again.`);
  return category !== 'done';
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
    para(em('Opened by PharmaGuard as a simulated shortage scenario. The hospital network and stock levels are synthetic demo data.')),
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
