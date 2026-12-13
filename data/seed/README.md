# Seed data spec (P4, due Dec 13)
- Five hospitals with locations and transport lead times, one central depot, suppliers
- Stock + daily use seeded so that with no action **two hospitals run out within 48 h** of the demo alert
- Must validate against `src/shared/contracts/network.schema.json` and `inventory.schema.json`
Files to add: `network.json`, `inventory.json`.
