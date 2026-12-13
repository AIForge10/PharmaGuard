#!/bin/sh
# Usage: sh scripts/check-agent-commits.sh <git-log range args...>
# Fails (exit 1) if any commit in the range was authored or committed by an AI agent
# or bot, or still carries an agent Co-authored-by trailer. Used by the pre-push hook
# and by .github/workflows/block-agent-contributors.yml.
root="$(git rev-parse --show-toplevel)"
. "$root/.githooks/agent-patterns.sh"
bad="$(git log --format='%h  author: %an <%ae>  committer: %cn <%ce>  co-authors: %(trailers:key=Co-authored-by,valueonly,separator=%x2C )' "$@" \
  | grep -i -E "author: [^|]*(${AGENT_PATTERN})|committer: [^|]*(${AGENT_PATTERN})|co-authors: .*(${AGENT_PATTERN})")"
if [ -n "$bad" ]; then
  echo "Blocked: these commits would add an AI agent or bot to the contributor list:" >&2
  echo "$bad" >&2
  echo "" >&2
  echo "Fix: make sure git user.name/user.email are YOUR identity, then reword:" >&2
  echo "  git rebase -i <base>   (mark commits 'reword', delete agent Co-authored-by lines)" >&2
  echo "  or for an agent-authored commit: git commit --amend --reset-author" >&2
  exit 1
fi
exit 0
