# Data sources

The shortage feed is real; the hospital network is synthetic, and the UI says so. No patient data anywhere.

| Data | Real or synthetic | Source | Folder | Owner |
| --- | --- | --- | --- | --- |
| Current drug shortages | Real | openFDA `api.fda.gov/drug/shortages.json` (daily, back to 2012) | refreshed into Forge storage; snapshot in `data/fda-snapshot/` | Data |
| Past shortages 2014–2026 | Real | Backfill archive (Apache 2.0), exported for our demo formulary | `data/backfill-archive/` | Data |
| Hospitals, depot, suppliers | Synthetic | Seed button: five hospitals, locations, lead times | `data/seed/` | Records |
| Stock & daily use | Synthetic | Seeded so two hospitals run out within 48 h of the demo alert with no action | `data/seed/` | Records (with data) |
| Transfer rules & substitution guidelines | Synthetic content, real Confluence pages | Written by the team, labelled as samples | `data/policies/` | Rovo |
| Incidents, tasks, briefs | Real Atlassian records | Created live on the judge's site | (runtime) | Records |

## From Backfill
| Backfill part | What happens |
| --- | --- |
| Archived FDA records | Data exports demo-formulary drugs to JSON → Forge storage |
| Supplier availability rule | Data ports to JS: every listed presentation available, unallocated, nonempty |
| FDA Time Machine | Map rebuilds as the timeline slider |
| Source links & pre-checked summaries | Every record links to its archive capture; narration written ahead, never generated live |
| Trading, Webull, Tiger Data, Snowflake, Solana, Vultr, Gemini | Left out |

**Drill check (data, by Dec 13):** confirm usable IV fluid records around Oct 2024 (Hurricane Helene). If thin, use Hurricane Maria (Sept 2017).
