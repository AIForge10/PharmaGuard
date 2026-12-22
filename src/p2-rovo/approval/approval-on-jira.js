// Area: Rovo agents
// A plan approved from the other PharmaGuard installation on the site (#82). The app is installed twice, in Jira and in
// Confluence, and each installation has its own Rovo agent and its own Forge storage, so this installation may have no
// saved approval of a plan the other one approved. Jira has the records either way: the plan's transfer tasks on the
// drug's open shortage incident. find-transfer reads them when there is no saved approval here, so both agents (and the
// map) say "approved" for the same plan. Read-only.
import { findEarlierPlan, findPlanTasks } from '../../p4-records/jira/earlier-plans.js';
import { CONFLUENCE_SPACE } from '../../p4-records/config.js';
import { briefTitle } from '../../p4-records/confluence/incident-brief.js';
import { findPage, lookupSpace } from '../../p4-records/seed/seed-network.js';
import { issueUrl, pageUrl, siteBaseUrl } from '../../p4-records/site.js';
import { regionHospitalIds } from '../network/regions.js';
import { forgeClient, kvStore } from '../../p4-records/forge-client.js';

// The records module's task summary: "Transfer 444 bags (37 cases): Hillcrest Regional → Northside General" (transfer-tasks.js).
const SUMMARY = /^Transfer \d+ bags \(\d+ cases\): (.+) → (.+)$/;

/** Jira's "2026-12-19T09:30:12.345+0000" as ISO 8601, or null. */
export function isoFromJira(created) {
  if (!created) return null;
  const d = new Date(String(created).replace(/([+-]\d\d)(\d\d)$/, '$1:$2'));
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/**
 * The approval record find-transfer shows, built from the plan's tasks in Jira. Approved at: when its first task was
 * created (the Coordinator writes them right after the approval). The channel and the approver aren't known here.
 */
export function approvalFromJira({ planId, found, base, legs = [] }) {
  const tasks = found.tasks.map((t) => {
    const m = String(t.summary ?? '').match(SUMMARY);
    const leg = m ? legs.find((l) => l.fromName === m[1] && l.toName === m[2]) : null;
    return { key: t.key, url: issueUrl(base, t.key), from: leg?.from, to: leg?.to, fromName: m?.[1], toName: m?.[2] };
  });
  const times = found.tasks.map((t) => isoFromJira(t.created)).filter(Boolean).sort();
  return {
    planId,
    status: 'approved',
    approvedAt: times[0] ?? null,
    timeZone: null,
    channel: null,
    legs,
    records: { status: 'written', incident: { key: found.incidentKey, url: issueUrl(base, found.incidentKey) }, tasks, brief: null },
  };
}

/** The plan's approval as Jira records it, or null. Throws when Jira can't answer. */
export async function approvalOnJira({ planId, drugId, drugName, legs, client = forgeClient(), kv = kvStore }) {
  const found = await findPlanTasks({ client, kv, drugId, planId });
  if (!found) return null;
  const base = await siteBaseUrl(client);
  const record = approvalFromJira({ planId, found, base, legs });
  // The approval may outlive the installation that wrote it. Use the writer's
  // exact title so a previous plan on the same incident cannot supply its brief.
  if (drugName) {
    try {
      const { space } = await lookupSpace(client, CONFLUENCE_SPACE.key);
      if (space?.id) {
        const title = briefTitle({ drugName, planId }, record.records.incident);
        const page = await findPage(client, { spaceId: space.id, title });
        if (page?.id && page.title === title) {
          record.records.brief = { id: String(page.id), url: pageUrl(base, page) };
        }
      }
    } catch {
      // Optional Confluence access must never hide a confirmed Jira approval.
    }
  }
  if (!record.records.brief) {
    record.records.message = 'Jira tasks confirmed. No matching Confluence brief was found or accessible for this plan.';
  }
  // Closed tasks alone can mean completion. Only flag a conflicting plan when
  // another identified plan actually has open work on this incident.
  if (found.tasks.every((task) => task.done)) {
    const live = await findEarlierPlan({ client, kv, drugId, planId: null, hospitalIds: regionHospitalIds(legs) });
    if (live?.openTasks.length && live.planIds.length) {
      record.status = 'superseded';
      record.supersededBy = live.planIds.join(', ');
    }
  }
  return record;
}

/**
 * What approving `planId` does to a plan already on the drug's open shortage incident: a warning for the map and
 * Rovo, or null. Read-only. Throws when Jira can't answer.
 */
export async function earlierPlanOnJira({ planId, drugId, legs, client = forgeClient(), kv = kvStore }) {
  return findEarlierPlan({ client, kv, drugId, planId, hospitalIds: regionHospitalIds(legs) });
}
