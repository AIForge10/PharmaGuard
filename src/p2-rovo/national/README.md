# US inventory and regional transfer demo

This entry point composes the existing command map with a national overview. All stock is synthetic. The national view shows opening stock in 50 states. Alaska and Hawaii have separate selectors. The five Arizona sites use the seed data and are the only sites with policy-defined transfer routes.

Use Node 22 with the root and command map dependencies installed, Playwright Chromium available and Forge signed in. Run `sh src/p2-rovo/national/release.sh` for the tests, national build and Forge lint. After merge, run `sh src/p2-rovo/national/release.sh production` from a clean checkout of the current upstream main commit. The production option repeats the checks before deploying. The existing `npm run deploy:prod` rebuilds the regional entry and would remove the national overview.

For local review, run `cd src/p2-rovo/national` and `../../../static/command-map/node_modules/.bin/vite preview` after the build. Standalone browser sessions use the offline fixture.

## Site verification

1. On a fresh site, install Production in Jira and Confluence. Check Forge's installation list for any Development environment on that site. The manifest declares one Rovo agent. Jira and Confluence can each register a copy.
2. Inspect a hospital outside Arizona and open the transfer demo. Before seeding, expect five preview hospitals and an incomplete setup checklist. Run Seed and confirm the four policies and the van rule. Trigger the shortage.
3. In Rovo, explicitly select **PharmaGuard**. Compare its plan to the map before a pharmacist approves. Confirm one incident, one task per transfer and a Confluence brief.
4. For a missing brief, open the installation that originally approved the plan and select **Restore missing brief**. Verify the Confluence link and unchanged task keys before retiring that installation.
