// Owner: P4 · Records and launch
// Site URLs for links returned to P2 / the map.
import { expectOk } from './http.js';

export async function siteBaseUrl(client) {
  const info = expectOk(await client.jira(client.route`/rest/api/3/serverInfo`), 'Read site URL');
  return String(info.baseUrl).replace(/\/$/, '');
}

export const issueUrl = (base, key) => `${base}/browse/${key}`;
export const pageUrl = (base, page) => (page?._links?.webui ? `${base}/wiki${page._links.webui}` : `${base}/wiki/pages/viewpage.action?pageId=${page.id}`);
