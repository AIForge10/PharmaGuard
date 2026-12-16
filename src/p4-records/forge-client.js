// Owner: P4 · Records and launch
// The only P4 file that talks to Forge directly. Everything else takes a `client` so tests run without Forge.
//   client.route`...`                      Forge's safe URL builder
//   client.jira(path, { method, body })     -> { ok, status, data }
//   client.confluence(path, { method, body })
// Calls run as the app. With allowUser (resolver calls from the map), a 401/403 is retried as the signed-in user,
// which helps on sites where the app user can't create projects or spaces.
import api, { route } from '@forge/api';
import { kvs } from '@forge/kvs';

const HEADERS = { Accept: 'application/json', 'Content-Type': 'application/json' };

async function send(requester, product, path, { method = 'GET', body } = {}) {
  const init = { method, headers: HEADERS };
  if (body !== undefined) init.body = JSON.stringify(body);
  const res = product === 'jira' ? await requester.requestJira(path, init) : await requester.requestConfluence(path, init);
  const text = await res.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }
  return { ok: res.ok, status: res.status, data };
}

export function forgeClient({ allowUser = false } = {}) {
  const call = (product) => async (path, opts) => {
    const res = await send(api.asApp(), product, path, opts);
    if (allowUser && (res.status === 401 || res.status === 403)) return send(api.asUser(), product, path, opts);
    return res;
  };
  return { route, jira: call('jira'), confluence: call('confluence') };
}

export const kvStore = {
  get: (key) => kvs.get(key),
  set: (key, value, options) => kvs.set(key, value, options),
  delete: (key) => kvs.delete(key),
};
