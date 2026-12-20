#!/bin/sh
# Run from any directory. Build/test locally by default. Publish only a clean merged commit.
set -eu
cd "$(dirname "$0")/../../.."
export VITE_PHARMAGUARD_AGENT_NAME=PharmaGuard
unset VITE_PG_MOCK
map=static/command-map
national=src/p2-rovo/national
case "${1:-check}" in
  check) ;;
  production)
    git fetch origin main
    test "$(git rev-parse HEAD)" = "$(git rev-parse FETCH_HEAD)" || { echo "Use the merged main commit." >&2; exit 1; }
    test -z "$(git status --porcelain)" || { echo "Use a clean checkout." >&2; exit 1; }
    ;;
  *) echo "Use check or production." >&2; exit 1 ;;
esac
npm test
npm --prefix "$map" test
(cd "$national" && ../../../static/command-map/node_modules/.bin/vite build)
"$map/node_modules/.bin/playwright" test -c tests/p2-rovo/national.config.cjs
# Use the existing Forge Custom UI resource path and its normal generated build directory.
(cd "$national" && ../../../static/command-map/node_modules/.bin/vite build --outDir ../../../static/command-map/build --emptyOutDir)
npm run lint
if [ "${1:-check}" = production ]; then
  forge deploy -e production --non-interactive
  forge install list
fi
