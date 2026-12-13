#!/bin/sh
# Points git at the repo's shared hooks in .githooks/. Safe to run many times.
# Runs automatically on `npm install` (package.json "prepare").
git rev-parse --git-dir >/dev/null 2>&1 || exit 0   # not a git checkout (e.g. forge bundling)
git config core.hooksPath .githooks
chmod +x .githooks/commit-msg .githooks/pre-push scripts/*.sh 2>/dev/null
echo "Git hooks installed (.githooks): agent co-author trailers are stripped, agent commits are blocked on push."
