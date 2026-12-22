// Area: Rovo agents
// Reads one policy page (Markdown, the format in data/policies/) into plain data: policy ID, numbered sections
// (what the Verifier quotes), the Rules table (what it applies) and, for PG-CC, the Appendix A route table.
// A Confluence storage-format reader goes next to this one once the records module's seed publishes the pages.

const clean = (s) => String(s).replace(/\*\*/g, '').replace(/`/g, '').trim();

function splitRow(line) {
  return line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(clean);
}

const isSeparator = (cells) => cells.every((c) => /^:?-{3,}:?$/.test(c));

function readTables(lines) {
  const tables = [];
  let current = null;
  for (const line of lines) {
    if (!line.trim().startsWith('|')) {
      current = null;
      continue;
    }
    const cells = splitRow(line);
    if (!current) {
      current = { headers: cells, rows: [] };
      tables.push(current);
    } else if (!isSeparator(cells)) {
      current.rows.push(cells);
    }
  }
  return tables;
}

const rowObject = (headers, row) => Object.fromEntries(headers.map((h, i) => [h, row[i] ?? '']));

function vehicleKind(text) {
  if (/standard courier/i.test(text)) return 'standard-courier';
  if (/\bTC van\b|temperature-controlled/i.test(text)) return 'tc-van';
  return 'unknown';
}

function readRoutes(table) {
  return table.rows.map((row) => {
    const r = rowObject(table.headers, row);
    const [from, to] = r.Route.match(/H\d+/g) ?? [];
    return {
      from,
      to,
      bothWays: r.Route.includes('↔'),
      transitHours: Number(r['Transit (h)']),
      vehicle: vehicleKind(r.Vehicle),
    };
  });
}

export function parsePolicyMarkdown(markdown) {
  const lines = markdown.split(/\r?\n/);
  const tables = readTables(lines);

  const title = clean((lines.find((l) => l.startsWith('# ')) ?? '').slice(2));
  const meta = tables.find((t) => t.headers[0] === 'Field');
  const policyId = meta?.rows.find((r) => r[0] === 'Policy ID')?.[1];

  // Numbered paragraphs ("3.2 **Standard courier limit.** CRT products may ...").
  const sections = {};
  for (const line of lines) {
    const m = line.match(/^(\d+\.\d+)\s+(.+)$/);
    if (m) sections[m[1]] = clean(m[2]);
  }

  // Numbered table rows (PG-SUB section 2: "| 2.1 | Sodium chloride ... | ... |").
  const sectionRows = {};
  for (const t of tables.filter((t) => t.headers[0] === 'Section')) {
    for (const row of t.rows) {
      sectionRows[row[0]] = rowObject(t.headers.slice(1), row.slice(1));
      sections[row[0]] ??= t.headers
        .slice(1)
        .map((h, i) => `${h}: ${row[i + 1]}`)
        .join('; ');
    }
  }

  const ruleTable = tables.find((t) => t.headers[0] === 'Rule ID');
  const rules = (ruleTable?.rows ?? []).map((row) => {
    const r = rowObject(ruleTable.headers, row);
    return {
      ruleId: r['Rule ID'],
      section: r.Section,
      appliesTo: r['Applies to'],
      condition: r.Condition,
      effect: r.Effect,
    };
  });

  const routeTable = tables.find((t) => t.headers[0] === 'Route' && t.headers.includes('Transit (h)'));

  return { policyId, title, sections, sectionRows, rules, routes: routeTable ? readRoutes(routeTable) : [] };
}
