# Sample hospital policies (Rovo)

Four **synthetic sample policies** for the fictional Sample Valley Health Network. The records module's seed button publishes them as
Confluence pages on the judge's site; the Rovo agent's Policy Verifier reads those pages and cites them.

| File | Policy ID | What it controls |
| --- | --- | --- |
| [01-transfer-rules.md](01-transfer-rules.md) | PG-TR | Safety stock (3 days), donor floor, lead time, whole cases, approvals |
| [02-cold-chain-limits.md](02-cold-chain-limits.md) | PG-CC | Temperature classes, courier limits, **Appendix A route table** |
| [03-controlled-substances.md](03-controlled-substances.md) | PG-CS | Controlled substances never enter automated plans |
| [04-substitution-guidelines.md](04-substitution-guidelines.md) | PG-SUB | The only substitution/conservation options the agent may mention |

## Format rules (keep these when editing)
- The **"SAMPLE POLICY"** banner stays at the top of every page (plan: synthetic content, clearly labelled).
- Sections are numbered (`2.2`, `3.2`) so citations read "PG-CC §3.2".
- Each page ends with a **Rules table** (`Rule ID | Section | Applies to | Condition | Effect`). The Verifier
  applies these deterministically; the prose is what it quotes back to the pharmacist.
- After any edit, run `npm run build:policies` so the app bundles the new text (`npm test` fails until you do).

## Demo moments these pages drive
| Demo step | Rule | Result |
| --- | --- | --- |
| Policy (0:50–1:30) | CC-3.2 | Route **H4 Hillcrest → H2 Riverside** (4 h, standard courier) must use a temperature-controlled van (room-temperature transit limit). A page whose CC-3.2 effect says "Block the route" blocks it instead |
| Solver (1:30–2:30) | TR-2.1, TR-2.2 | Donors keep ≥ 3 days of supply; matches the solver's safety-stock target `S = 3` |
| Ask Rovo / substitutions | SUB-1.2, SUB-2.1 | Agent may mention 500 mL bags with pharmacist approval, nothing else |

## Hand-off to records (due Dec 14)
- Publish the four pages in the seeded Confluence space, under one parent page (suggested title: "PharmaGuard Sample Policies").
- **Keep each page title exactly as its `# ` heading** (for example "Cold-Chain and Temperature Limits for Drug Transport"):
  the Verifier finds the pages by title. Build the page body with `markdownToStorage()` from
  `src/p2-rovo/verifier/storage-format.js`; `scripts/publish-sample-policies.mjs` shows the whole flow.
- **One trusted space.** PharmaGuard reads policy pages only from the space the records module's seed creates (`PGPOL`,
  `src/p4-records/config.js`), or the space in the Forge variable `POLICY_SPACE_KEY` (the development site uses `PG`).
  Same-title pages anywhere else are ignored.
- **Pages must stay complete.** A page that is missing a rule, or whose number can't be read (e.g. `transit > 2 h`
  edited to `transit is too long`), is not used: PharmaGuard falls back to the bundled sample for that policy and every
  answer starts with a warning naming the page. Fix the page and it is used again.
- **`data/seed/` must use the same route transit times and vehicles as PG-CC Appendix A**, and the same hospital
  IDs and names (H1–H5), or the cold-chain block won't appear in the demo.
- Use a 12-bag case size for sodium chloride 0.9% 1000 mL (PG-TR §2.4).
