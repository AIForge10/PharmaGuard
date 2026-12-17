// Owner: P3 · data and solver
// Match an openFDA shortage record to our demo formulary. openFDA fields of interest:
//   generic_name       "Sodium Chloride 0.9% Injection"
//   proprietary_name   (optional brand)
//   dosage_form        "Injection" / "Solution"
//   presentation       "Sodium Chloride, Injection, 0.9 g/100 mL (NDC ...)"
//   openfda.substance_name  ["SODIUM CHLORIDE"]
//   openfda.route           ["INTRAVENOUS"]
// Keep tiny and extendable; expand when more drugs matter.

export const FORMULARY = [
  {
    id: 'iv-sodium-chloride-0-9-1000ml',
    name: 'Sodium chloride 0.9% injection, 1000 mL bag',
    matches: {
      genericIncludes: ['sodium chloride'],
      // Any of these in presentation OR strength OR generic_name confirms the strength/size
      strengthAny: ['0.9', '9 mg/ml', '9mg/ml', '9 mg/1 ml'],
      // Exclude combination products (dextrose+NaCl, lactated ringers, dialysis solutions, etc.)
      excludeIfGenericIncludes: ['lactate', 'ringer', 'dianeal', 'dialysis', 'dextrose', 'bicarbonate', 'bacteriostatic'],
    },
    caseSize: 20,            // units per case (PG-TR §2.4, synthetic)
    temperatureClass: 'CRT', // controlled room temperature (PG-CC §2.1)
    controlled: false,
  },
  {
    id: 'iv-dextrose-monohydrate',
    name: 'Dextrose monohydrate injection',
    matches: {
      genericIncludes: ['dextrose'],
      strengthAny: [], // match any strength for the demo
      excludeIfGenericIncludes: ['sodium chloride', 'lactate', 'ringer', 'dianeal', 'dialysis'],
    },
    caseSize: 20,
    temperatureClass: 'CRT',
    controlled: false,
  },
];

const norm = (s) => (s ?? '').toString().toLowerCase();

/** @param {any} record openFDA shortage result */
export function matchToFormulary(record) {
  const generic = norm(record.generic_name);
  const presentation = norm(record.presentation);
  const dosage = norm(record.dosage_form);
  const substances = (record.openfda?.substance_name ?? []).map(norm).join(' | ');
  const route = (record.openfda?.route ?? []).map(norm).join(' | ');

  const haystack = [generic, presentation, dosage, substances, route, norm(record.proprietary_name)].join(' | ');
  const genericHaystack = [generic, substances].join(' | ');

  for (const drug of FORMULARY) {
    const needs = drug.matches.genericIncludes.every((t) => genericHaystack.includes(norm(t)));
    if (!needs) continue;

    const excluded = (drug.matches.excludeIfGenericIncludes ?? []).some((t) => genericHaystack.includes(norm(t)));
    if (excluded) continue;

    const strengthHits = drug.matches.strengthAny ?? [];
    const strengthOk = strengthHits.length === 0
      || strengthHits.some((t) => haystack.includes(norm(t)));
    if (!strengthOk) continue;

    return drug;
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
