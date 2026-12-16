// Owner: P4 · Records and launch
// Converts the policy Markdown in data/policies/ to Confluence storage format, so the seeded pages read like the
// Markdown P2 maintains. Supports what those pages use: # headings, > blockquote (shown as an info panel),
// pipe tables, paragraphs, **bold**, `code` and [links](url).
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function inline(md) {
  let out = esc(md);
  out = out.replace(/`([^`]+)`/g, '<code>$1</code>');
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  out = out.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label, href) => `<a href="${href}">${label}</a>`);
  return out;
}

const cells = (line) => line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
const isDivider = (line) => /^\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/.test(line.trim());

export function markdownToStorage(markdown, { skipTitle = true } = {}) {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const out = [];
  let i = 0;
  let titleSkipped = false;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i++;
      continue;
    }
    const h = line.match(/^(#{1,6})\s+(.*)$/);
    if (h) {
      if (skipTitle && !titleSkipped && h[1].length === 1) {
        titleSkipped = true; // the page title already shows it
      } else {
        out.push(`<h${h[1].length}>${inline(h[2])}</h${h[1].length}>`);
      }
      i++;
      continue;
    }
    if (line.startsWith('>')) {
      const quote = [];
      while (i < lines.length && lines[i].startsWith('>')) quote.push(lines[i++].replace(/^>\s?/, ''));
      out.push(
        `<ac:structured-macro ac:name="info"><ac:rich-text-body><p>${inline(quote.join(' '))}</p></ac:rich-text-body></ac:structured-macro>`
      );
      continue;
    }
    if (line.trim().startsWith('|') && i + 1 < lines.length && isDivider(lines[i + 1])) {
      const head = cells(line);
      i += 2;
      const rows = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) rows.push(cells(lines[i++]));
      const th = head.map((c) => `<th>${inline(c)}</th>`).join('');
      const tb = rows.map((r) => `<tr>${r.map((c) => `<td>${inline(c)}</td>`).join('')}</tr>`).join('');
      out.push(`<table><tbody><tr>${th}</tr>${tb}</tbody></table>`);
      continue;
    }
    const para = [];
    while (i < lines.length && lines[i].trim() && !/^(#{1,6}\s|>|\|)/.test(lines[i])) para.push(lines[i++].trim());
    out.push(`<p>${inline(para.join(' '))}</p>`);
  }
  return out.join('');
}

/** "# Title" line of a Markdown page, used as the Confluence page title. */
export function markdownTitle(markdown) {
  return markdown.match(/^#\s+(.+)$/m)?.[1].trim() ?? null;
}

/** "| Policy ID | PG-CC |" value from the page's header table. */
export function markdownPolicyId(markdown) {
  return markdown.match(/^\|\s*Policy ID\s*\|\s*([^|]+?)\s*\|/m)?.[1] ?? null;
}
