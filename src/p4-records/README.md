# P4 · Atlassian records and launch

Owns: seed button, JSM incidents, linked Jira tasks, Confluence incident brief, live feed via Forge Realtime,
guided tour, Teamwork Graph panel, Marketplace account + listing + security questionnaire, video script + narration.
Branch prefix: `p4/`.

| Folder / file | What goes there |
| --- | --- |
| `seed/` | Seed demo hospital network |
| `jsm/` | Shortage incidents |
| `jira/` | Transfer tasks |
| `confluence/` | Incident brief, supplier escalation draft |
| `realtime/` | Forge Realtime publishing |
| `/static/command-map/src/p4-panels/` | Seed button, guided tour, live feed, Teamwork Graph panel (UI) |
| `/data/seed/` | Seed data spec + JSON |
| `/launch/marketplace/` | Listing, privacy policy, support, security questionnaire |
| `/launch/video/script-and-narration.md` | Video script |
| `/tests/p4-records/` | Tests |

## Tasks (days)
- [ ] Seed button (1.5)
- [ ] JSM incidents and linked Jira tasks (1.5)
- [ ] Confluence incident brief (0.5)
- [ ] Live agent feed through Forge Realtime (1)
- [ ] Guided tour (1)
- [ ] Teamwork Graph panel (1.5)
- [ ] Marketplace account, listing, security questionnaire (2)
- [ ] Video script and narration (1)

## Gates
- **Dec 13:** seed data spec written; first JSM incident created from code; Marketplace vendor account opened
- **Dec 16:** seed works on a fresh site; approved plans write incidents, tasks, brief; identity verification done
- **Dec 18:** live feed, guided tour, Teamwork Graph panel; listing submitted on the frozen build (by Dec 20 latest)
- **Dec 21:** narration recorded; final fresh-site test

## Hand-offs
- Out: graph scopes to P2 (**Dec 13**); writer functions to P2 (**Dec 15**)
- In: policy pages from P2 (Dec 14)
