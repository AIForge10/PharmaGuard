// Area: Rovo agents
// Converts between our policy Markdown and Confluence's storage format (the XHTML Confluence keeps page bodies in).
//   storageToMarkdown: a Confluence policy page → the Markdown shape parse-policy.js reads (headings, numbered
//                      paragraphs, pipe tables). Used by the Verifier when it reads pages from Confluence.
//   markdownToStorage: data/policies/*.md → a Confluence page body. For the records module's seed and scripts/publish-sample-policies.mjs.
// A round-trip test (tests/p2-rovo/confluence-policies.test.mjs) proves a page published one way reads back the same.

const ENTITIES = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rarr: '→', larr: '←', harr: '↔', sect: '§',
  deg: '°', ndash: '–', mdash: '—', divide: '÷', times: '×', le: '≤', ge: '≥', hellip: '…',
  lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”',
};

const decode = (s) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] !== '#') return ENTITIES[e.toLowerCase()] ?? m;
    const code = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
    return String.fromCodePoint(code);
  });

// Decoded "<" and ">" (as in "< 10 °C") are parked as private characters so the final tag strip can't eat them.
const LT = '\u0001';
const GT = '\u0002';

function inline(html) {
  const text = html
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<\/?(strong|b)\b[^>]*>/gi, '**')
    .replace(/<\/?code\b[^>]*>/gi, '`')
    .replace(/<[^>]+>/g, '');
  return decode(text).replace(/</g, LT).replace(/>/g, GT).replace(/\s+/g, ' ').trim();
}

export function storageToMarkdown(html, title) {
  const tables = [];
  let out = String(html)
    .replace(/<colgroup\b[\s\S]*?<\/colgroup>/gi, '')
    .replace(/<table\b[\s\S]*?<\/table>/gi, (table) => {
      const rows = [...table.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].map((r) =>
        [...r[1].matchAll(/<t[hd]\b[^>]*>([\s\S]*?)<\/t[hd]>/gi)].map((c) => inline(c[1]).replace(/\|/g, '/')),
      );
      const lines = rows.map((r) => `| ${r.join(' | ')} |`);
      if (rows.length) lines.splice(1, 0, `| ${rows[0].map(() => '---').join(' | ')} |`);
      tables.push(lines.join('\n'));
      return `\n\u0003${tables.length - 1}\u0003\n`;
    })
    .replace(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/gi, (_, n, t) => `\n${'#'.repeat(Number(n))} ${inline(t)}\n`)
    .replace(/<li\b[^>]*>([\s\S]*?)<\/li>/gi, (_, t) => `\n- ${inline(t)}\n`)
    .replace(/<p\b[^>]*>([\s\S]*?)<\/p>/gi, (_, t) => `\n${inline(t)}\n`)
    .replace(/<[^>]+>/g, '')
    .replace(/\u0003(\d+)\u0003/g, (_, i) => tables[Number(i)]);

  out = out.replace(new RegExp(LT, 'g'), '<').replace(new RegExp(GT, 'g'), '>');
  // Keep one blank line between blocks: two tables in a row must stay two tables.
  const lines = out
    .split('\n')
    .map((l) => l.trim())
    .filter((l, i, all) => l || (i > 0 && all[i - 1]));
  if (title && !lines.some((l) => l.startsWith('# '))) lines.unshift(`# ${title}`, '');
  return lines.join('\n').trim();
}

// ---- Markdown → storage ----

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const inlineMd = (s) =>
  esc(s.trim())
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/`([^`]+)`/g, '<code>$1</code>');
const cells = (line) => line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
const isSeparator = (line) => cells(line).every((c) => /^:?-{3,}:?$/.test(c));

export function markdownToStorage(markdown) {
  const lines = markdown.split(/\r?\n/);
  const html = [];
  let i = 0;
  const take = (test) => {
    const block = [];
    while (i < lines.length && test(lines[i])) block.push(lines[i++]);
    return block;
  };
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim() || /^# /.test(line)) {
      i += 1; // the H1 is the page title, kept outside the body
    } else if (/^#{2,6} /.test(line)) {
      const level = line.match(/^#+/)[0].length;
      html.push(`<h${level}>${inlineMd(line.slice(level + 1))}</h${level}>`);
      i += 1;
    } else if (line.trim().startsWith('|')) {
      const rows = take((l) => l.trim().startsWith('|')).filter((l) => !isSeparator(l)).map(cells);
      const tr = rows.map((r, n) => `<tr>${r.map((c) => (n === 0 ? `<th><p>${inlineMd(c)}</p></th>` : `<td><p>${inlineMd(c)}</p></td>`)).join('')}</tr>`);
      html.push(`<table><tbody>${tr.join('')}</tbody></table>`);
    } else if (/^>/.test(line)) {
      const text = take((l) => /^>/.test(l)).map((l) => l.replace(/^>\s?/, '')).join(' ');
      html.push(`<blockquote><p>${inlineMd(text)}</p></blockquote>`);
    } else if (/^- /.test(line)) {
      const items = take((l) => /^- /.test(l)).map((l) => `<li><p>${inlineMd(l.slice(2))}</p></li>`);
      html.push(`<ul>${items.join('')}</ul>`);
    } else {
      const text = take((l) => l.trim() && !/^(#|\||>|- )/.test(l.trim())).join(' ');
      html.push(`<p>${inlineMd(text)}</p>`);
    }
  }
  return html.join('\n');
}
