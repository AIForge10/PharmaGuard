# Contributing

## Branches
- `main` is protected: no direct pushes, PRs only, one approval, `Block agent contributors` check required.
- Work on `p1/<topic>`, `p2/<topic>`, `p3/<topic>`, `p4/<topic>`.
- Small PRs, merged daily. Use **Squash and merge** so each PR lands as one commit by its human author.

## Stay in your lane
- Edit only your own folders (see `.github/CODEOWNERS` and the README in your area).
- Shared files need the other owners' OK: `manifest.yml`, `src/index.js`, `src/shared/`, `static/command-map/src/App.jsx`,
  `static/command-map/src/shared/`, `docs/data-contracts.md`.
- Need a scope or module? Open a PR to `manifest.yml` and tag Rovo. **No scope changes after Dec 16.**

## Commits
- Your own git identity only. Agents may write code, but you are the author.
- No AI `Co-authored-by` trailers or "Generated with" lines; the hooks strip them and CI blocks what slips through.
- If CI blocks a PR: `git rebase -i origin/main`, reword the flagged commits (or `git commit --amend --reset-author`), force-push your branch.

## Before each gate
- Test your part on a demo site you **don't** administer.
- Tick your gate checklist in your area README.

## Secrets
- openFDA key: `forge variables set --encrypt OPENFDA_API_KEY ...` (and `-e production`). Never commit keys; `.env` is ignored.

## One-time repo settings (repo admin)
1. Settings → Branches → add a rule for `main`: require a pull request, 1 approval, review from Code Owners,
   status check `Block agent contributors / check-commits`, and include administrators.
2. Settings → General → Pull Requests: allow squash merging only.
3. Replace the `@REPLACE_P*_GITHUB_USER` placeholders in `.github/CODEOWNERS`.
