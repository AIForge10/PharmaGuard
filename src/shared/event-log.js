// Owner: Shared (Rovo+data)
// Append-only log of agent events (shape: src/shared/contracts/agent-event.schema.json), written by every worker
// through src/p4-records/realtime/publish-event.js and read by the live feed when the map opens.
// Realtime only reaches pages that are open right now; this log lets a page opened later show what already happened.
//
// One Forge storage entry per event, so two workers writing at once never overwrite each other. Keys sort newest first
// (inverted timestamp), so "the last N events" is a single prefix query. Entries expire after EVENT_TTL_DAYS.
//
// `store` is injected ({ set(key, value, options), list(prefix, limit) }) so tests run without Forge; production uses
// forgeEventStore below.
import { EVENT_LOG } from './storage-keys.js';

export const EVENT_TTL_DAYS = 7;
export const MAX_RECENT = 50;
const MAX_MS = 9_999_999_999_999; // 13 digits: covers every date until the year 2286

/** Storage key for one event: newest events sort first. */
export function eventKey(event) {
  const ms = Date.parse(event.at);
  const inverted = String(MAX_MS - (Number.isFinite(ms) ? ms : 0)).padStart(13, '0');
  const id = String(event.id).replace(/[^A-Za-z0-9_.:-]/g, '_').slice(0, 80);
  return `${EVENT_LOG.prefix}${inverted}:${id}`;
}

export function makeEventLog(store) {
  return {
    async append(event) {
      await store.set(eventKey(event), event, { ttl: { value: EVENT_TTL_DAYS, unit: 'DAYS' } });
    },
    /** The most recent events, newest first. */
    async recent(limit = 20) {
      const n = Math.max(1, Math.min(MAX_RECENT, Number(limit) || 20));
      const events = await store.list(EVENT_LOG.prefix, n);
      return events.sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, n);
    },
  };
}

/** Forge storage adapter. Imported lazily so modules that only build events never load @forge/kvs. */
export const forgeEventStore = {
  async set(key, value, options) {
    const { kvs } = await import('@forge/kvs');
    return kvs.set(key, value, options);
  },
  async list(prefix, limit) {
    const { kvs, WhereConditions } = await import('@forge/kvs');
    const { results } = await kvs.query().where('key', WhereConditions.beginsWith(prefix)).limit(limit).getMany();
    return results.map((r) => r.value);
  },
};

/** In-memory store with the same interface, for tests and local runs. */
export function memoryEventStore() {
  const data = new Map();
  return {
    data,
    async set(key, value) {
      data.set(key, structuredClone(value));
    },
    async list(prefix, limit) {
      return [...data.keys()]
        .filter((k) => k.startsWith(prefix))
        .sort()
        .slice(0, limit)
        .map((k) => structuredClone(data.get(k)));
    },
  };
}
