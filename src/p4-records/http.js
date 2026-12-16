// Owner: P4 · Records and launch
// Error helpers shared by the P4 writers. A client call returns { ok, status, data }.

/** Pull a readable message out of Jira/Confluence error bodies. */
export function errorMessage(res) {
  const d = res?.data;
  if (!d) return `HTTP ${res?.status}`;
  if (typeof d === 'string') return `HTTP ${res.status}: ${d.slice(0, 300)}`;
  const parts = [];
  if (Array.isArray(d.errorMessages)) parts.push(...d.errorMessages);
  if (d.errors && !Array.isArray(d.errors) && typeof d.errors === 'object') {
    for (const [k, v] of Object.entries(d.errors)) parts.push(`${k}: ${typeof v === 'string' ? v : JSON.stringify(v)}`);
  }
  if (Array.isArray(d.errors)) parts.push(...d.errors.map((e) => e.title || e.detail || JSON.stringify(e)));
  if (d.message) parts.push(d.message);
  return `HTTP ${res.status}: ${parts.join('; ') || JSON.stringify(d).slice(0, 300)}`;
}

export function expectOk(res, what) {
  if (!res.ok) {
    const err = new Error(`${what} failed (${errorMessage(res)})`);
    err.status = res.status;
    throw err;
  }
  return res.data;
}
