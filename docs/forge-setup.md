# Forge setup for every teammate

Rovo already registered the app. There is **one** PharmaGuard app (the `app.id` in `manifest.yml`) living in the
**PharmaGuard Developer Space**. Don't run `forge register` or `forge create` again: either one would make a second,
separate app.

## What "Forge login" means

Forge is Atlassian's platform for apps that run inside Jira and Confluence. The `forge` command-line tool uploads our
code to Atlassian, so it needs to know who you are. `forge login` stores your Atlassian email and an API token in
your Mac's keychain. You do it once per machine.

## One-time setup (about 10 minutes)

1. **Get the code and the environment** (skip anything you've already done):
   ```sh
   git clone https://github.com/AIForge10/PharmaGuard.git && cd PharmaGuard
   conda env create -f scripts/setup/environment.yml
   conda activate pharmaguard            # forge only exists inside this env
   sh scripts/setup-env.sh               # Forge CLI, npm deps, git hooks
   ```
2. **Create an Atlassian API token.** Go to https://id.atlassian.com/manage-profile/security/api-tokens and choose
   **Create API token** (the plain one, not "with scopes"). Copy it: Atlassian shows it only once. Never commit it or
   paste it into chat.
3. **Log in:**
   ```sh
   forge login        # your Atlassian email, then paste the token (it stays hidden; that's normal)
   forge whoami       # should print your name
   ```
4. **Accept the Rovo agent's invite to the PharmaGuard Developer Space.** It comes by email from
   developer.atlassian.com. Without it, `forge deploy` says you don't have access to the app. Send Rovo the email
   address of your Atlassian account.
5. **Get a demo site with Rovo** (skip this if you already have one where you're an admin):
   ```sh
   forge site provision
   ```
6. **Create your own development environment**, so you don't overwrite each other's deploys:
   ```sh
   forge environments create -e p1-dev    # use p1-dev / p3-dev / p4-dev
   ```

## Every time you want to see your work in Jira

```sh
git switch main && git pull
git switch -c p1/<task>                   # or switch to your existing branch and `git merge main`
npm run deploy -- -e p1-dev              # builds the map; the agent is named "PharmaGuard Dev" outside production
forge install -e p1-dev                   # first time only: choose Jira, enter your site URL
forge install -e p1-dev --upgrade         # only when Forge says scopes changed
```

Confluence policy pages and incident briefs also need `forge install -e p1-dev -p Confluence` on the same site. Rovo
then lists **two "PharmaGuard Dev" agents**, one per installation. That is expected (#82): either one works and both
give the same answers. See the note above `rovo:agent` in `manifest.yml` for why we don't merge the installations.

For fast iteration, run `forge tunnel -e p1-dev`: backend changes go live without redeploying.

## Map: turning on the Jira global page (the 3D map)

The `jira:globalPage` block in `manifest.yml` is commented out on purpose: Forge refuses to deploy a page whose files
don't exist yet. Once `npm --prefix static/command-map run build` writes a real `index.html` into
`static/command-map/build/`, do this on your `p1/` branch:

1. In `manifest.yml`, uncomment the `jira:globalPage` block and the `resources:` block (`command-map` →
   `static/command-map/build`). Leave the `resolver:` lines commented until you need backend data. That needs a
   `resolver` function in `src/index.js`, which is a shared file, so agree on it with Rovo first.
2. `forge lint`, then `npm run deploy -- -e p1-dev` (this builds the map first), then
   `forge install -e p1-dev --upgrade`.
3. In Jira, open **Apps → PharmaGuard**.

Until data and records ship real data, use the synthetic five-hospital network in `src/p2-rovo/spike/demo-network.js`
(H1–H5). It uses the same IDs as the policies in `data/policies/`.

## Troubleshooting

| Message | Fix |
|---|---|
| `forge: command not found` | `conda activate pharmaguard` |
| `Not logged in` | `forge login` |
| `You don't have permission` / app not found | Accept the Developer Space invite (step 4) |
| `new scopes or egress URLs` | `forge install -e <env> --upgrade` |
| `Invalid ari string` | Someone replaced `app.id`. Restore it from `main` |
