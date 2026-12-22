# PharmaGuard: instructions for Claude Code

Shared rules for every AI agent, including the mandatory git rules (no agent co-author trailers,
human identity only, no direct pushes to main):
@../AGENTS.md

## Claude-specific notes
- Read README.md and docs/ first. Don't write app code unless asked; follow the README in the area you're working in.
- Runtime: Forge (Node 22) backend in `src/`, Custom UI map in `static/command-map/` (React Three Fiber).
- Toolchain: `conda activate pharmaguard` (see scripts/setup/environment.yml). Python is only for the data module's offline data jobs.
- The solver is a deterministic LP (javascript-lp-solver). Never let an LLM do the arithmetic.
- Safety line: the app never makes clinical decisions; substitutes only from the hospital's Confluence guidelines.
- Attribution is turned off in `.claude/settings.json`; keep it that way.
