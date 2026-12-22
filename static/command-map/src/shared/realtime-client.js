// Owner: Shared (map+records)
// Subscribes to the agent events PharmaGuard publishes over Forge Realtime (backend: src/p4-records/realtime/).
//
//   const stop = await subscribeAgentEvents(onEvent, { channel, onError });
//   ...
//   stop();
//
// Events follow src/shared/contracts/agent-event.schema.json. The channel name comes from the p4.agentEvents resolver
// (so it is defined in one place); AGENT_EVENTS_CHANNEL is the fallback if that call failed.
// The global channel needs the read:app-global-channel:realtime scope (already in manifest.yml).
import { realtime } from '@forge/bridge';

export const AGENT_EVENTS_CHANNEL = 'pharmaguard-agent-events';

/** Payloads arrive as a JSON string (the backend stringifies) or, on some hosts, as an object. */
export function parseAgentEvent(payload) {
  let event = payload;
  if (typeof payload === 'string') {
    try {
      event = JSON.parse(payload);
    } catch {
      return null;
    }
  }
  return event && typeof event === 'object' && event.id && event.kind ? event : null;
}

/**
 * Calls onEvent(event) for every agent event published while the page is open. Returns a function that stops the
 * subscription. Never throws: a failed subscribe is reported through onError and returns a no-op stop.
 */
export async function subscribeAgentEvents(onEvent, { channel = AGENT_EVENTS_CHANNEL, onError, replaySeconds } = {}) {
  try {
    const options = replaySeconds ? { replaySeconds } : undefined;
    const subscription = await realtime.subscribeGlobal(
      channel,
      (payload, error) => {
        if (error) return onError?.(error);
        const event = parseAgentEvent(payload);
        if (event) onEvent(event);
      },
      options,
    );
    return () => {
      Promise.resolve(subscription?.unsubscribe?.()).catch(() => {});
    };
  } catch (err) {
    onError?.(err);
    return () => {};
  }
}
