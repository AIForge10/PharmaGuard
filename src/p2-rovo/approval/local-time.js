// Owner: P2 · Rovo agents
// Times people read: an approval, a pick-up deadline. Shown in the reader's time zone from their Jira profile, with
// the zone named because Jira comments and Confluence pages are read by people in other zones too, for example
// "19 Dec 2026, 13:22 GMT+5:30". A missing or unknown zone shows UTC. Stored times stay ISO (UTC).

const OPTIONS = { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZoneName: 'short' };

export function formatLocalTime(iso, timeZone) {
  const d = new Date(iso);
  if (!iso || Number.isNaN(d.getTime())) return String(iso ?? '');
  const format = (tz) => new Intl.DateTimeFormat('en-GB', { ...OPTIONS, timeZone: tz }).format(d);
  try {
    return format(timeZone || 'UTC');
  } catch {
    return format('UTC'); // not a time zone Intl knows
  }
}

/** The user's time zone from Jira (GET /rest/api/3/user, scope read:jira-user), or null when Jira doesn't say. */
export async function userTimeZone(client, accountId) {
  if (!accountId) return null;
  try {
    const res = await client.jira(client.route`/rest/api/3/user?accountId=${accountId}`);
    const tz = res.ok ? res.data?.timeZone : null;
    return typeof tz === 'string' && tz ? tz : null;
  } catch {
    return null;
  }
}
