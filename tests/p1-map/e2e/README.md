# P1 map: browser tests (Playwright)

Owner: P1 · 3D map. These specs drive the **production build** of `static/command-map/` in Chromium with software
WebGL (swiftshader), using mock data (`VITE_PG_MOCK=1`). Files end in `.spec.js` so Vitest does not collect them.

## Run

```sh
eval "$(conda shell.zsh hook)" && conda activate pharmaguard
cd static/command-map
npx playwright test            # or: npm run test:e2e
npx playwright test smoke      # one file
npx playwright test --update-snapshots visual   # refresh the golden screenshots (only after checking them by eye)
```

`playwright.config.js` builds (`VITE_PG_MOCK=1 npm run build`) and serves `build/` with `vite preview` on port 4173
(strict port, never reuses a running server). Viewport 1280×800, one worker, no retries, screenshot + trace kept on
failure in `static/command-map/test-results/`. The config adds `static/command-map/node_modules` to `NODE_PATH`
because the specs live outside that package.

Selectors accept the shared data-testids (`pg-canvas`, `pg-notice`, ...) and fall back to today's markup (`canvas`,
`footer[role=note]`). `helpers.js` holds the selectors, error collection, a small PNG decoder for pixel checks, and
`window.__PG_STORE__` readers.

## Active specs (must pass now)

| Spec | Proves |
| --- | --- |
| `smoke.spec.js` | Page loads with zero console errors and zero page errors; the canvas has a real size; the canvas is not blank (canvas screenshot decoded in Node: in the US view, water `#1d4d61` plus clearly different scene pixels); the safety notice says "Synthetic hospital network" and "pharmacist approves every change". |
| `origin.spec.js` | Every request is same-origin, `data:` or `blob:` (Forge's CSP blocks CDNs). Lists offending URLs. |
| `csp.spec.js` | Under a Forge-like Content-Security-Policy header (injected on the document response) no `securitypolicyviolation` event fires and the canvas still draws. |
| `a11y.spec.js` | axe-core reports no `serious` or `critical` violations (rule ids in the failure message). |
| `perf.spec.js` | ≥ 20 fps over 3 s in headless swiftshader (logged); main JS bundle (the module script in `build/index.html`) ≤ 1,000,000 bytes gzipped. |

The CSP spec was checked against a broken policy (`script-src 'none'`): it fails and lists the blocked bundle
(`script-src-elem`), so it catches real violations.

The 20 fps floor only catches gross regressions in CI. **The real target is ≥ 50 fps on a laptop, checked by hand
inside Jira** (jira:globalPage, dev install).

## Waiting for integration (`test.fixme`)

Switch each on (`test.fixme` → `test`) when its feature lands. They assert the golden demo values.

| Spec | Proves | Needs |
| --- | --- | --- |
| `map.spec.js` | Store holds H1-H5 with their names; `pg-ring-value-<id>` shows 1.5 / 1.5 / 12.9 / 14.0 / 6.5 d; clicking H1 selects `{ kind: 'daysOfSupply', id: 'H1', value: 1.5 }`; `pg-empty` shows when `network` is null. | NetworkScene, ring values, `window.__PG_STORE__` in mock mode |
| `slider.spec.js` | Day 1 → H5 5.5 d (amber; checks `data-status` if present), H1/H2 0.5 d; day 2 → `pg-summary` says 2 hospitals out of stock; `pg-mode-plan` → store mode `plan`, legs H4→H1 444, H3→H2 276, H4→H2 60 (van) and H3→H5 24, summary names TP-59b1babc, donors H3 11.5 d / H4 12.8 d; Home/End on the slider → day 0 / day 7. | `pg-slider` as `<input type=range>`, `pg-day-label`, `pg-summary`, mode buttons |
| `approve.spec.js` | `pg-approve` names TP-59b1babc; a click shows an answer containing the plan ID and "approved"; a double click leaves exactly one answer (and `window.__PG_MOCK_CALLS__.approvePlan === 1` if the mock exposes a counter). | Approve button + mock `approvePlan` |
| `visual.spec.js` | `toHaveScreenshot` for day 0, day 2 do nothing, day 0 with plan (`maxDiffPixelRatio: 0.02`). | **A store flag `paused: true` that stops all `useFrame` animation** (assumed name; the spec sets it with `setState({ paused: true })`). Generate goldens with `--update-snapshots`; they live in `__screenshots__/`. |
