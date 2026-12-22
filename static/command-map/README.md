# Command map (Custom UI)

One page, three owners. Stay in your folder; `App.jsx` and `shared/` change only with the map's agreement.

| Folder | Owner |
| --- | --- |
| `src/p1-map/` (scene, rings, arcs, sliders, time-machine), `src/App.jsx`, `src/shared/` | Map |
| `src/p3-xray/` | Data |
| `src/p4-panels/` (seed, tour, live-feed, teamwork-graph) | Records |

Planned deps (map installs inside the conda env): react, react-dom, three, @react-three/fiber, @react-three/drei,
@forge/bridge, and a bundler (e.g. Vite). Build output must land in `build/` (manifest `resources.path`).
Bundle R3F and models inside the app; no CDN.

# 3D map

Branch prefix: `p1/`.

## Tasks (days)
- [ ] Command map in jira:globalPage (3)
- [ ] Stock rings (0.5)
- [ ] Transfer arcs (1)
- [ ] Do-nothing slider (1)
- [ ] Time Machine slider (1.5)
- [ ] Performance pass (1)
- [ ] Screen captures and video editing (1) · testing own part (0.5)

## Gates
- **Dec 13:** map shows the seeded hospitals in jira:globalPage on a second site
- **Dec 16:** rings and arcs on real data; do-nothing slider works
- **Dec 18:** Time Machine slider with replay on archived data
- **Dec 21:** performance pass, screen captures, edited video

## Hand-offs
- In: data formats from data (**Dec 14**, `docs/data-contracts.md`); approve function from Rovo (**Dec 15**)
