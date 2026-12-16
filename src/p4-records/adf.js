// Owner: P4 · Records and launch
// Tiny Atlassian Document Format builders for Jira descriptions and comments.
export const text = (t, marks) => (marks ? { type: 'text', text: String(t), marks } : { type: 'text', text: String(t) });
export const strong = (t) => text(t, [{ type: 'strong' }]);
export const em = (t) => text(t, [{ type: 'em' }]);
export const link = (t, href) => text(t, [{ type: 'link', attrs: { href } }]);
export const mention = (accountId) => ({ type: 'mention', attrs: { id: accountId } });
export const para = (...content) => ({ type: 'paragraph', content });
export const heading = (level, t) => ({ type: 'heading', attrs: { level }, content: [text(t)] });
export const bullets = (items) => ({
  type: 'bulletList',
  content: items.map((content) => ({ type: 'listItem', content: [para(...(Array.isArray(content) ? content : [text(content)]))] })),
});
export const table = (header, rows) => ({
  type: 'table',
  attrs: { isNumberColumnEnabled: false, layout: 'default' },
  content: [header, ...rows].map((cells, i) => ({
    type: 'tableRow',
    content: cells.map((c) => ({ type: i === 0 ? 'tableHeader' : 'tableCell', content: [para(text(c))] })),
  })),
});
export const doc = (...content) => ({ type: 'doc', version: 1, content });
