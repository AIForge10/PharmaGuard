#!/bin/sh
# One-time setup after `conda activate pharmaguard`.
# Installs the Forge CLI into the conda env (not your global npm), the npm deps,
# and the git hooks that keep AI agents out of the contributor list.
set -e
if [ "${CONDA_DEFAULT_ENV}" != "pharmaguard" ]; then
  echo "Activate the env first: conda activate pharmaguard" >&2
  exit 1
fi
npm install -g @forge/cli          # lands in $CONDA_PREFIX, not system npm
npm install                        # root: Forge backend deps (runs the hooks setup via "prepare")
if [ -f static/command-map/package.json ]; then
  (cd static/command-map && npm install)
fi
sh scripts/setup-hooks.sh
echo "Done. Next: forge login, then see README.md > Build and deploy from source, and docs/forge-setup.md."
