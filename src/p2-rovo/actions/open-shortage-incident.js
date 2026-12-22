// Area: Rovo agents
// The FDA → JSM step, from Rovo:
//   fda-shortage-status    (actionVerb GET) what the latest openFDA snapshot says about the shortage drug. Read-only.
//   open-shortage-incident (actionVerb CREATE: Rovo asks the user to confirm before it runs) opens the drug's JSM
//                          shortage incident, or returns the one already open, citing that FDA record.
// The FDA record comes from the data module's Scout snapshot in Forge storage (refreshed hourly), never from a call to openFDA
// during the action; without a usable snapshot it uses the data module's bundled offline copy and says so. That copy is historical:
// FDA shortage pages as archived on one date (Backfill, from Internet Archive captures), so answers built on it say
// "archived" and never present it as today's list. The incident is
// opened by the records module's "Trigger shortage", which first checks that the signed-in user may browse and create issues in the
// shortage project (fails closed). The user always comes from Forge's context, never from the inputs.
import { kvs } from '@forge/kvs';
import { P3_KEYS } from '../../shared/storage-keys.js';
import { matchRecords } from '../../p3-data-solver/scout/formulary-match.js';
import { CACHED_RESULTS, CACHED_SNAPSHOT } from '../../p3-data-solver/scout/cached-snapshot.js';
import { triggerShortage } from '../../p4-records/handlers.js';
import { SEED_INVENTORY } from '../../p4-records/seed/seed-data.generated.js';
import { SYNTHETIC_NOTICE } from '../safety.js';

const OPENFDA_SHORTAGES = 'https://api.fda.gov/drug/shortages.json';
// Most pressing first; "Resolved" records are not a shortage and are never cited.
const STATUS_RANK = { current: 0, 'to be discontinued': 1 };

const norm = (s) => (s ?? '').toString().trim().toLowerCase();
const day = (d) => d?.slice(0, 10);
// Refresh times are stored in UTC; say so, or an evening refresh in the Americas reads as tomorrow's date.
const utcDay = (d) => (d ? `${day(d)} (UTC)` : d);

// How the bundled offline copy is named on screen. Data rebuilds it from Backfill's archive (data/fda-snapshot/).
export const archivedCopy = (bundledAt = CACHED_SNAPSHOT?.bundledAt) =>
  `PharmaGuard's offline copy of the FDA shortage list as archived on ${day(bundledAt) ?? 'an earlier date'} (Backfill, from Internet Archive captures), not today's list`;

/** The seeded drug the user means (ID, name, short name or FDA generic name), or the demo shortage drug. */
export function findDrug(query, drugs = SEED_INVENTORY.drugs) {
  const q = norm(query);
  if (!q) return drugs.find((d) => d.demoShortage) ?? drugs[0];
  const names = (d) => [d.id, d.name, d.shortName, d.fdaGenericName].map(norm).filter(Boolean);
  return drugs.find((d) => names(d).includes(q)) ?? drugs.find((d) => names(d).some((n) => n.includes(q) || q.includes(n)));
}

/**
 * The FDA snapshot to cite: the data module's latest refresh from Forge storage, else the data module's bundled offline snapshot.
 * The snapshot itself is only rewritten when its content changes, so the separate tiny last-refresh key gives the
 * time of the latest successful hourly check.
 * @returns { source: 'live'|'cached', asOf, matches: [{ drug, record }], summary }
 */
export async function loadFdaSnapshot({ get = (key) => kvs.get(key) } = {}) {
  let why = 'the hourly openFDA refresh has not run on this site yet';
  try {
    const snap = await get(P3_KEYS.fdaSnapshot);
    if (Array.isArray(snap?.matches) && snap.asOf) {
      let asOf = snap.asOf;
      try {
        const lastRefresh = await get(P3_KEYS.fdaLastRefresh);
        if (typeof lastRefresh === 'string' && lastRefresh) asOf = lastRefresh;
      } catch {
        // Keep the snapshot's own timestamp if the small key can't be read.
      }
      const live = snap.sourceKind === 'openfda-live';
      return {
        source: live ? 'live' : 'cached',
        asOf,
        matches: snap.matches,
        summary: live
          ? `the live openFDA drug shortages feed, refreshed ${utcDay(asOf)}`
          : `${archivedCopy(snap.cachedBundledAt)}, because the live openFDA feed could not be read at the ${utcDay(asOf)} refresh`,
      };
    }
    if (snap) why = 'the saved openFDA snapshot is unreadable';
  } catch (err) {
    why = `Forge storage could not be read (${err?.message ?? err})`;
  }
  return {
    source: 'cached',
    asOf: CACHED_SNAPSHOT?.bundledAt,
    matches: matchRecords(CACHED_RESULTS),
    summary: `${archivedCopy()}, because ${why}`,
  };
}

// openFDA dates are MM/DD/YYYY. Returns YYYY-MM-DD, or the text as given.
export function isoDate(us) {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(us ?? '');
  return m ? `${m[3]}-${m[1]}-${m[2]}` : us;
}

/**
 * Manufacturer names never leave this module: the plan shows suppliers only as "Supplier A/B/C". Letters follow the
 * alphabetical order of the companies listed for the drug, so the same snapshot always gives the same labels.
 * The presentation text is left out too, because it can carry a brand name.
 */
export function supplierLabels(records) {
  const companies = [...new Set(records.map((r) => (r.company_name ?? '').trim()).filter(Boolean))].sort();
  return new Map(companies.map((c, i) => [c, `Supplier ${i < 26 ? String.fromCharCode(65 + i) : i + 1}`]));
}

/** The FDA record to cite for a drug: the most pressing status, then the most recently updated. Null if none. */
export function pickFdaRecord(matches, drugId) {
  const records = (matches ?? [])
    .filter((m) => m?.drug?.id === drugId && norm(m.record?.status) in STATUS_RANK)
    .map((m) => m.record)
    .sort((a, b) => STATUS_RANK[norm(a.status)] - STATUS_RANK[norm(b.status)] || String(isoDate(b.update_date)).localeCompare(String(isoDate(a.update_date))));
  const r = records[0];
  if (!r) return null;
  return {
    status: r.status,
    availability: r.availability,
    supplier: supplierLabels(records).get((r.company_name ?? '').trim()),
    genericName: r.generic_name,
    updated: isoDate(r.update_date),
    firstPosted: isoDate(r.initial_posting_date),
    // A query anyone can open to see the same record on openFDA.
    url: r.package_ndc ? `${OPENFDA_SHORTAGES}?search=${encodeURIComponent(`package_ndc:"${r.package_ndc}"`)}` : undefined,
    otherRecords: records.length - 1,
  };
}

function fdaSentence(drug, fda, snap) {
  // The archived copy is history, so it gets the past tense.
  const lists = snap.source === 'live' ? 'openFDA lists' : 'The archived FDA list showed';
  if (!fda) return `${lists} no current shortage for ${drug.name}, from ${snap.summary}. No supplier label is available because no matching shortage record was found. The map shows a simulated shortage.`;
  const detail = [fda.supplier, fda.updated && `updated ${fda.updated}`].filter(Boolean).join(', ');
  const others = fda.otherRecords ? ` ${fda.otherRecords} other record(s) also match this drug.` : '';
  return `${lists} ${fda.genericName} as "${fda.status}"${detail ? ` (${detail})` : ''}, from ${snap.summary}.${others}`;
}

async function lookUp(query, getSnapshot) {
  const drug = findDrug(query);
  if (!drug) return { error: `"${query}" is not on PharmaGuard's formulary.`, drugs: SEED_INVENTORY.drugs.map((d) => d.name) };
  const snap = await getSnapshot();
  return { drug, snap, fda: pickFdaRecord(snap.matches, drug.id) };
}

export async function fdaShortageStatus(payload = {}, context, { getSnapshot = loadFdaSnapshot } = {}) {
  const found = await lookUp(payload.drug, getSnapshot);
  if (found.error) return found;
  const { drug, snap, fda } = found;
  return {
    answer: fdaSentence(drug, fda, snap),
    drug: drug.name,
    shortageListed: Boolean(fda),
    fda,
    fdaSource: snap.summary,
    notice: SYNTHETIC_NOTICE,
  };
}

export async function openShortageIncident(payload = {}, context, { getSnapshot = loadFdaSnapshot, trigger = triggerShortage } = {}) {
  const found = await lookUp(payload.drug, getSnapshot);
  if (found.error) return found;
  const { drug, snap, fda } = found;

  // Records shows an FDA status only for 'live' | 'cached' records; without one the incident is labelled a demo trigger.
  const shortage = fda
    ? { drugId: drug.id, source: snap.source, fdaStatus: fda.status, recordDate: fda.updated, fdaUrl: fda.url }
    : { drugId: drug.id };
  const result = await trigger({ payload: shortage, context });
  if (!result?.ok || !result.incident?.key) {
    const error = result?.error ?? 'The shortage incident could not be opened.';
    return { error, answer: `No shortage incident was opened: ${error}`, fda, fdaSource: snap.summary };
  }

  const { created, key, url, summary } = result.incident;
  const opened = created
    ? `Opened shortage incident ${key}: ${summary}.`
    : `Shortage incident ${key} is already open for this drug (${summary}), so no new incident was opened.`;
  // A fresh lookup cannot establish which record was cited when an older incident was opened.
  const cites = !created
    ? `Latest lookup for this simulation: ${fdaSentence(drug, fda, snap)} The existing incident was left unchanged.`
    : fda
    ? `It cites this FDA record: ${fdaSentence(drug, fda, snap)}`
    : `${fdaSentence(drug, fda, snap)} The incident is labelled a demo trigger, with no FDA status.`;
  return {
    answer: `${opened} ${cites}`,
    incident: { key, url, created: Boolean(created), summary },
    drug: drug.name,
    fda,
    fdaSource: snap.summary,
    notice: SYNTHETIC_NOTICE,
  };
}
