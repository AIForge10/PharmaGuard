// Owner: P3 · data and solver
// Match an openFDA shortage record to our demo formulary. Keep tiny and extendable.
// Formulary is intentionally small for the hackathon; expand when more drugs matter.

export const FORMULARY = [
  {
    id: 'iv-sodium-chloride-0-9-1000ml',
    name: 'Sodium chloride 0.9% injection, 1000 mL bag',
    matches: {
      genericIncludes: ['sodium chloride 0.9'],
      // openFDA records tend to put "0.9%" in generic_name or proprietary_name; we match loosely.
      strengthIncludes: ['0.9', '1000 ml'],
    },
    caseSize: 20,            // units per case (PG-TR §2.4, synthetic)
    temperatureClass: 'CRT', // controlled room temperature (PG-CC §2.1)
    controlled: false,
  },
];

const norm = (s) => (s ?? '').toString().toLowerCase();

/** @param {any} record openFDA shortage result */
export function matchToFormulary(record) {
  const haystack = [
    norm(record.generic_name),
    norm(record.proprietary_name),
    norm(record.strength),
    norm(record.dosage_form),
  ].join(' | ');

  for (const drug of FORMULARY) {
    const generic = drug.matches.genericIncludes.every((t) => haystack.includes(norm(t)));
    const strength = (drug.matches.strengthIncludes ?? []).every((t) => haystack.includes(norm(t)));
    if (generic && strength) return drug;
  }
  return null;
}

export function matchRecords(records) {
  const hits = [];
  for (const r of records ?? []) {
    const drug = matchToFormulary(r);
    if (drug) hits.push({ drug, record: r });
  }
  return hits;
}
