# Instructions for AI coding agents (Codex, Cursor, Aider, Gemini, Jules, Devin, others)

See README.md and docs/ for the project. Claude Code reads this file through .claude/CLAUDE.md; the rules below apply to every agent.

## Git rules for AI agents (mandatory)

- Never add `Co-authored-by:` trailers for yourself or any AI tool, and never add "Generated with ..." lines to commits or PR descriptions.
- Never commit under an agent or bot identity. Commits use the human developer's own `git config user.name` / `user.email`.
- Never push to `main` directly. Work on the owner's branch (`p1/...`, `p2/...`, `p3/...`, `p4/...`) and open a PR.
- Stay inside the folder of the person you are working for (see CODEOWNERS). Shared files (`manifest.yml`, `src/index.js`, `src/shared/`, `docs/data-contracts.md`) change only with the owner's agreement.
- The repo enforces this: `.githooks/commit-msg` strips agent trailers, `.githooks/pre-push` and the `Block agent contributors` CI check reject agent-authored commits.
