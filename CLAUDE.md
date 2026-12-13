# PharmaGuard: instructions for Claude Code

Forge app for Atlassian Codegeist 2026 (Apps for Specialized Industries). Read README.md and docs/ first.
No app code is written by default: follow the owner README in the folder you are asked to work in.

## Git rules for AI agents (mandatory)

- Never add `Co-authored-by:` trailers for yourself or any AI tool, and never add "Generated with ..." lines to commits or PR descriptions.
- Never commit under an agent or bot identity. Commits use the human developer's own `git config user.name` / `user.email`.
- Never push to `main` directly. Work on the owner's branch (`p1/...`, `p2/...`, `p3/...`, `p4/...`) and open a PR.
- Stay inside the folder of the person you are working for (see CODEOWNERS). Shared files (`manifest.yml`, `src/index.js`, `src/shared/`, `docs/data-contracts.md`) change only with the owner's agreement.
- The repo enforces this: `.githooks/commit-msg` strips agent trailers, `.githooks/pre-push` and the `Block agent contributors` CI check reject agent-authored commits.

## Project facts
- Runtime: Forge (Node 22) backend in `src/`, Custom UI map in `static/command-map/` (React Three Fiber).
- Toolchain: `conda activate pharmaguard` (see environment.yml). Python is only for offline data jobs in P3's area.
- The solver is a deterministic LP (javascript-lp-solver). Never let an LLM do the arithmetic.
- Safety line: the app never makes clinical decisions; substitutes only from the hospital's Confluence guidelines.
