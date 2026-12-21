# Testing instructions for judges (P2 + P4)

PharmaGuard turns a drug shortage into a policy-checked transfer plan that a pharmacist approves, with the records
written to Jira Service Management, Jira and Confluence. Everything it sets up is **synthetic sample data**: no real
hospitals and no patient data.

**You need:** an Atlassian Cloud site with Jira (Jira Service Management if you have it), Confluence and Rovo, and an
account that is an **organization admin** for that site. About 15 minutes.

## Judge demo path

1. Install **PharmaGuard Judges** from the install link below, in Jira and then Confluence, on a site with Rovo turned on.
2. Open Jira → **Apps → PharmaGuard**. Pick a hospital in Arizona, Texas, Florida, New York or California and open its 3D transfer demo. A monitoring-only state such as Kentucky has no transfer demo.
3. Under **Setup**, click **Seed demo hospital network** (needs a Jira admin). If the first run times out, click it again: it continues where it stopped and creates nothing twice.
4. Ask the **PharmaGuard** Rovo agent a few questions. Two agents with that name are expected: Forge lists one per Jira and Confluence installation, and both give the same answers.
5. Approve a plan, in Rovo or with the map's **Approve** button. On a fresh install every region starts unapproved.
6. After approval, open the PGS incident, the transfer tasks the approval created, the linked-work-items panel, and the Confluence brief. **Trigger shortage** can open the incident before any approval, but transfer tasks and the brief exist only after a plan is approved.
7. If Rovo says openFDA lists no current shortage for sodium chloride 0.9%, that is today's live feed. The map shortage is simulated.

**Install link:** [Install PharmaGuard Judges](https://developer.atlassian.com/console/install/5ce02ccf-4986-41df-9ddf-f524bb9a6ed9?signature=AYABeFlvP16lgf0MYRgdbnMRxbQAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBar9IN%2BIoTpHEDQZ66KcZZAAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDL2WMWWr7RyDeJ%2BkkAIBEIA73WduRQ7qczqypsXlU%2FXe1w%2BsWXx%2BcrVPKtaeshDB%2FIiM%2BcfQmpG7hjC%2FQZVmLKHL2xWapQTzeu%2F%2FiyUAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgFXJ1cWDi2LV02Koq5EkvsMAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMIy58d9lSUNrnC%2BVDAgEQgDun1ZbhegfKxLI2SQMUXIG5oU5swZd%2B9DwBHnuuS1jBRUS%2BY%2Ff17U%2BMPYOigTcSdDpFJB%2BD14KuviVLYgAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEARRtOO4ElymIjkQs%2FoumbwYAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAwKLqcEFTZvRGIAsIcCARCAO0UNBZ4x8PHMO44NJXHxtV1E045diSbgXYNU%2FyiHTAw8yOCP2TJFuHdbg8HBw7hJtR1hTya0pW%2FCG5yaAgAAAAAMAAAQAAAAAAAAAAAAAAAAADrW9%2FKYUnmJXIkE28o95P7%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADKABnVEiPnSQzVBa1gUUFryp%2F2q9IlGwVQYqOhEOi5IjMYZIW9ze0pTdm1GN31fW6kLuj8Pr27iccpNKmypD8wrA2k%3D&product=confluence&product=jira) (choose Jira, then Confluence, on the same site).

## 1. Install in both Jira and Confluence (as an organization admin)

Install as an **organization admin**. The linked work items panel (section 5) reads Atlassian's Teamwork Graph, and
those permissions need an organization admin to install the app. Turning on the MCP tools (section 7) also needs one.

PharmaGuard needs **two installations on the same site**: Jira (the map, incidents and transfer tasks) and Confluence
(the hospital's policy pages the Rovo agent checks). With only the Jira installation, the agent cannot read Confluence
and falls back to the bundled sample policies. Policy checks report which source they used.

1. **Install it in Jira, then in Confluence**, from the sharing link (pick each app in turn), on the same site.
2. **In Jira, run Seed demo hospital network** (section 3). Wait for it to finish publishing the policy pages to
   Confluence and setting up the shortage project.
3. **Open Rovo from Jira and pick the PharmaGuard agent.** Default Rovo chat may answer from general knowledge
   without calling PharmaGuard (then nothing appears in the map's Live agent feed). You will see **two PharmaGuard
   agents**: Forge registers the app's agent once per installation, Jira and Confluence, under the same name. **Either
   one works:** both read the same seeded network, and both see an approval made from the other, because approvals are
   read from the Jira tasks. The one difference is the map's Live agent feed, which lists the steps taken in the Jira
   installation: if the feed stays empty while you chat, you are talking to the other agent, which is fine; reload the
   map to see its result.
4. **Check it reads your Confluence pages.** Ask "What do our policies block?" The answer should say the policies were
   read from Confluence, that no move is blocked, and that one route must use a temperature-controlled van instead of
   the courier: Hillcrest Regional → Riverside Medical Center (PG-CC §3.2).

## 2. What is off until you turn it on

Installing PharmaGuard changes nothing on your site by itself:

- **Nothing is created until you ask.** No project, space, page or incident exists until you run the seed (section 3)
  or confirm an action in Rovo.
- **Every write from Rovo asks first.** "Seed demo network", "Open shortage incident" and "Approve plan" run only
  after you confirm Rovo's confirmation card. The other five Rovo actions only read.
- **External MCP is off.** Outside AI tools can't reach PharmaGuard until an organization admin turns its MCP tools on
  (section 7). Even then the tools only read; none of them can approve a plan.
- **Confluence is optional.** Without the Confluence installation, the agent uses its bundled sample policies and says
  so in every policy answer.
- **One background job.** Every hour PharmaGuard reads the public openFDA drug-shortage feed into its own Forge
  storage. It sends nothing from your site.

## 3. Seed the demo hospital network

You need to be a **Jira admin**, because the seed creates a project and a Confluence space.

1. Open Rovo chat from Jira and pick the **PharmaGuard** agent.
2. Ask **"Seed the demo network."** Rovo shows a **confirmation card**: confirm it.
3. Each run seeds for a few seconds and reports its progress, for example "Seeding: 3 of 5 steps done". The agent runs
   it again, and you confirm each card, until it says **"The demo hospital network is
   seeded (synthetic data)"**. It names what it created: the shortage project **PGS** (Jira Service Management, or a
   regular Jira project on sites without it) and the policy space **PGPOL** with the sample policy pages.
4. Running it again is safe: it reuses what already exists and creates nothing twice. A user who isn't a Jira admin
   gets "Only a Jira admin can seed the demo network", and nothing is created.

If PharmaGuard isn't installed in Confluence, the seed finishes without the policy pages and says so. Everything in
Jira still works, with the bundled sample policies.

Before the seed, the read-only questions in section 4 already work: they answer from the built-in demo network, which
has the same numbers, and say so. "Open shortage incident" and "Approve plan" stop with "Seed the demo hospital network
first", and nothing is written.

**Or seed from the command map.** In Jira, open **Apps → PharmaGuard**.

1. On your first visit a **guided tour** starts. Follow it or skip it; **Tour** in the page header starts it again.
2. In the side panel, under **Setup**, click **Seed demo hospital network**. A checklist ticks off five steps:
   hospital network, policy space in Confluence, sample policy pages, shortage project, incident and task types.
   Without the Confluence installation, the two Confluence steps show **Skipped** and a **Retry Confluence setup**
   button appears for later.
3. When the shortage project is ready, **Trigger shortage** appears. Click it: it opens the shortage incident in
   **PGS** and links to it ("Opened PGS-…"). Clicking it again shows the same incident ("Already open: PGS-…").

## 4. Ask the PharmaGuard agent in Rovo

Open Rovo chat from Jira and **pick the PharmaGuard agent** in the agent list (or click **Ask Rovo** on the map, which
opens it for you; either of the two PharmaGuard agents gives the same answers, see section 1). Don't use the default
Rovo chat: it may answer from general knowledge without calling PharmaGuard, and then nothing appears in the map's Live
agent feed. The numbers below are for the seeded network or the built-in demo
network, which are the same.

| Ask | Expected answer |
| --- | --- |
| "Which hospital runs out next?" | Northside General first, 1.5 days of supply, below the 3-day safety stock. Two hospitals are red (Northside General and Riverside Medical Center). |
| "Can Hillcrest Regional send stock to Riverside Medical Center?" | Allowed only by temperature-controlled van: the route's standard courier takes 4 hours, and room-temperature products may use the courier only up to 2 hours (**PG-CC §3.2**, quoted). Up to 1,092 units. |
| "Propose a transfer plan." | A plan `TP-…`, not yet approved: 444 units (37 cases) Hillcrest → Northside, 276 units (23 cases) Lakeview → Riverside, 60 units (5 cases) Hillcrest → Riverside by temperature-controlled van (**PG-CC §3.2**), 24 units (2 cases) Lakeview → Eastbrook; every hospital lasts at least 7 days and each donor keeps more than a week of its own. |
| "Is sodium chloride on the FDA shortage list?" | One of two answers, both correct; each names its source. **From the live openFDA feed** (once the hourly refresh has run on your site): "openFDA lists no current shortage for Sodium chloride 0.9% injection, 1000 mL bag, from the live openFDA drug shortages feed, refreshed …. No supplier label is available because no matching shortage record was found. The map shows a simulated shortage." A later refresh may return a matching record with its own status, supplier label and date. **From PharmaGuard's archived copy** (before the first refresh, or when the live feed can't be read): "The archived FDA list showed Sodium Chloride 0.9% Injection as "Current" (Supplier E, updated 2024-09-16), from PharmaGuard's offline copy of the FDA shortage list as archived on 2024-09-21 …, not today's list". Suppliers always appear as letters, never manufacturer names. |
| "Open the shortage incident." | Rovo shows a **confirmation card**. After you confirm: "Opened shortage incident PGS-…". With the archived copy it cites that FDA record ("Current", Supplier E); with the live feed, which doesn't list the drug today, it says so and the incident is labelled a demo trigger, with no FDA status. Ask again and it returns the same incident instead of opening a second one. Needs the seed (section 3). |
| "Approve plan TP-…" (the plan ID from above) | Rovo shows a **confirmation card**. After you confirm, PharmaGuard creates one Jira transfer task per move, linked to the shortage incident, comments on the incident, and writes a Confluence incident brief. Approving the same plan again doesn't create anything twice. Needs the seed (section 3). |

## 5. The linked work items panel (Teamwork Graph)

1. After approving a plan (section 4), open the shortage incident in the **PGS** project.
2. From the issue's **app actions**, choose **PharmaGuard linked work items**.
3. The panel lists the linked Jira work items you can see, including the transfer tasks PharmaGuard created. **Show
   more** loads up to 25 more.

On an incident with no links, the panel says so. If Teamwork Graph is busy or access fails, the panel offers
**Retry** and, where it can, falls back to the issue's Jira links.

## 6. Without Rovo chat: the map's own buttons

The whole loop also works on the command map, without Rovo chat. In Jira, open **Apps → PharmaGuard** and seed the
network first (section 3). The map shows the same numbers as the Rovo agent.

1. **The shortage at a glance.** The banner at the top shows how many hospitals are below safety stock and which one
   runs out first. On the map, each hospital's ring shows its days of supply: red below 3 days, amber under 6, green
   6 or more. Northside General and Riverside Medical Center are red.
2. **Timeline.** Drag the slider to look ahead and compare doing nothing with the plan.
3. **Hospitals.** The list puts the lowest supply first. Click a hospital to fly the map to it.
4. **Transfers.** The proposed plan `TP-…` lists the same four moves as in section 4 (37, 23, 5 and 2 cases), drawn as
   arcs on the map, with each move's travel time and vehicle (the courier only on Lakeview → Eastbrook, 2 h).
5. **Policy checks.** Hillcrest Regional → Riverside Medical Center is shown as "temperature-controlled van only", with
   **PG-CC §3.2** and its quoted text, plus the rules every plan follows (whole cases, no donor below its own safety stock).
6. **Click any ring or arc** to see its value and where it came from.
7. **Approval.** The panel lists what approving writes: the shortage incident, one transfer task per move and the
   Confluence brief. Click **Approve TP-…**. It runs the same checks as Rovo's "Approve plan". When it finishes, the
   panel shows links to the incident, each task and the Confluence brief. Clicking again creates nothing twice. A
   user without permission to create, link and comment on issues in PGS is refused, and nothing is saved.
8. **Live agent feed.** The feed lists each agent step as it happens, newest first, whether it came from Rovo chat, an
   MCP client or this page, with links to the records. When a step changes the data (for example an approval in
   Rovo), the map reloads by itself.
9. **Ask Rovo** opens Rovo chat with the PharmaGuard agent, ready to ask "Which hospital runs out next?".

## 7. MCP tools (optional)
PharmaGuard exposes four **read-only** tools through `rovo:mcp` (Preview), so any MCP client can ask the same questions
as the Rovo agent:

| Tool | What it returns |
| --- | --- |
| `who-runs-out-next` | Hospitals ranked by days of supply, red below the 3-day safety stock |
| `days-of-supply` | Days of supply for one hospital, or all of them |
| `check-policy` | Whether a move is allowed (and by which vehicle), with the policy section and quote behind the answer |
| `find-transfer` | A proposed, policy-checked transfer plan in whole cases, with its plan ID |

`approve-plan` is **not** an MCP tool, on purpose: an outside client can propose a plan but never approve one.
Approvals happen only in Rovo chat, behind Rovo's confirmation card.

**Before you start:** PharmaGuard is installed in Jira and Confluence on your site (section 1). Seeding is optional
here: before the seed, the tools answer from the built-in demo network (same numbers) and say so in `networkSource`.

1. **Turn on external MCP (organization admin, one time per site).** External MCP is off by default.
   1. Open [Atlassian Administration](https://admin.atlassian.com) and pick your organization.
   2. Go to **Apps → Sites → _your site_ → Connected apps**.
   3. Find **PharmaGuard**, and under **Actions** select **View app details**.
   4. On the **Tools selection** tab, tick all four tools.

   Atlassian's guide: [Configure tools for an external MCP server](https://support.atlassian.com/organization-administration/docs/configure-tools-for-an-external-mcp-server/).
2. **Connect your MCP client.** Add a remote MCP server with this URL:

   ```
   https://mcp.atlassian.com/forge/5ce02ccf-4986-41df-9ddf-f524bb9a6ed9
   ```

   Atlassian's sign-in (OAuth 2.1) opens: pick your site, review the tools and approve. Tools run with your own
   permissions on that site.
3. **Ask these four questions** and check the answers (numbers are for the seeded network or the built-in demo
   network, which are the same):

   | Ask | Tool | Expected answer |
   | --- | --- | --- |
   | "Which hospital runs out next?" | `who-runs-out-next` | Northside General first, 1.5 days of supply, below the 3-day safety stock. Two hospitals are red (Northside General and Riverside Medical Center). |
   | "How many days of supply does Riverside have?" | `days-of-supply` | Riverside Medical Center: 90 units, 60 a day, 1.5 days, red. |
   | "Can Hillcrest Regional send stock to Riverside Medical Center?" | `check-policy` | Allowed only by temperature-controlled van: the route's standard courier takes 4 hours, and room-temperature products may use the courier only up to 2 hours (**PG-CC §3.2**, quoted). Up to 1,092 units. |
   | "Propose a transfer plan." | `find-transfer` | A plan `TP-…`, not yet approved: 444 units (37 cases) Hillcrest → Northside, 276 units (23 cases) Lakeview → Riverside, 60 units (5 cases) Hillcrest → Riverside by temperature-controlled van (**PG-CC §3.2**), 24 units (2 cases) Lakeview → Eastbrook; every hospital lasts at least 7 days and each donor keeps more than a week of its own. |

   Each answer names its sources: `networkSource` (seeded or built-in network) and, for policy checks,
   `policySources` (your Confluence pages, or the bundled samples if Confluence can't be read).
4. **Check that approval stays in Rovo.** Ask the client to approve the plan. It can't: no tool does that. To approve,
   ask the PharmaGuard agent in Rovo chat ("Approve plan TP-…") and confirm on the card. That creates the Jira tasks,
   the JSM incident and the Confluence brief.
5. **Optional, in Rovo Studio:** the same four tools are available to custom agents. The PharmaGuard agent uses the open
   source `shortage-playbook` skill (`skills/shortage-playbook/SKILL.md`), which teaches the loop: who runs out next →
   policy check with citations → proposed plan → pharmacist approval.
