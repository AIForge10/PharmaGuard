# Video script and narration (records)

Narration for each shot in `shot-list.md` (map edits). Written ahead and fact-checked against the app on Dec 18; never
improvised live. Target: **4:40 total**. Narration is about 420 words, roughly 2:46 spoken at 150 words a minute, which leaves about two minutes for clicks and screens (word counts in brackets). Read it calmly; leave a
beat of silence where a shot changes.

**On-screen rules (from the plan):** network labelled *synthetic*, replay labelled *archived FDA history*, suppliers shown
only as Supplier A/B/C, **no manufacturer names on screen or in narration**, royalty-free music, no third-party logos.

**Safety line, said once in full (shot 5) and never contradicted:** PharmaGuard supports operations; it never makes a
clinical decision, and a pharmacist approves every change.

---

## 1 · Hook (0:00–0:20)

**On screen:** the command map rewinding with the Time Machine slider to late September 2024. Label: *Archived FDA
history · synthetic hospital network*.

> In late September 2024, flooding from Hurricane Helene shut a single plant that made about sixty percent of America's IV fluids. Within days, hospitals were rationing saline. This is PharmaGuard, replaying that week. [33 words]

**Fact check:** the plant supplied about 60% of US IV solutions (MedPage Today via ABC News, Dec 31 2024; Bloomberg,
Oct 26 2024). Don't name the company. The hospitals and stock are synthetic; only the FDA shortage history is real.

---

## 2 · Incident (0:20–0:50)

**On screen:** the Scout matches the FDA shortage record to the formulary; the JSM incident opens; Northside General and
Riverside Medical Center turn red.

> The Scout watches the FDA drug-shortage feed. When sodium chloride point-nine percent appears, it matches the record to this network's formulary and opens a shortage incident in Jira Service Management. Two hospitals drop below their three-day safety stock: Northside General and Riverside Medical Center, each with a day and a half left. [52 words]

**Fact check:** seed data: Northside 120 bags / 80 a day = 1.5 days; Riverside 90 / 60 = 1.5 days; safety stock 3 days
(PG-TR §2.1). Incident title: *Drug shortage: IV saline 0.9% 1 L (2 hospitals below safety stock)*.
**Depends on:** the map + Time Machine, the data module's Scout passing `source: 'archive'`. **Fallback:** click *Trigger shortage* and
show the incident; it is then labelled *Demo trigger (no FDA record read)*. In that case, change the first sentence to
"When a shortage is declared, the Scout opens…".

---

## 3 · Policy (0:50–1:30)

**On screen:** Rovo or the live feed shows the Verifier's answer for Hillcrest Regional → Riverside Medical Center
("allowed only by temperature-controlled van", citing PG-CC §3.2), the map's Policy checks row, then the Confluence
page with that section.

> Can Hillcrest Regional send to Riverside? The Verifier checks the hospital's own Confluence policy first. That route is a four-hour standard courier trip, and room-temperature drugs may go by courier for two hours at most, so the policy says this move needs a temperature-controlled van. Every answer cites the exact section, here Cold-Chain Limits, section three point two, so a pharmacist can check it in seconds. [66 words]

**Fact check:** route H4 → H2: 4.0 h, standard courier, so PG-CC §3.2 sends it by temperature-controlled van (rules
table CC-3.2: "Use a temperature-controlled van instead"; the plan doesn't need it, Lakeview supplies Riverside). PG-CC §3.2: *"CRT products may travel by standard courier only
when the transit time is 2 hours or less. Longer transits must use a temperature-controlled van."* Sodium chloride 0.9%
is CRT (controlled room temperature), so this is a temperature rule, not a refrigeration one: say "room-temperature",
not "cold chain". The policy pages are sample policies for the synthetic network.

---

## 4 · Solver (1:30–2:30)

**On screen:** the do-nothing slider (both red hospitals hit zero within two days), then the optimised plan with arcs.

> Do nothing, and both hospitals run dry in about thirty-six hours. The Optimizer doesn't guess. It solves a linear program for the whole week: whole cases of twelve bags only, the vehicle each route's policy requires, and the donor with the most to spare gives first. Four hundred and forty-four bags from Hillcrest to Northside. Two hundred and seventy-six from Lakeview to Riverside, and sixty more from Hillcrest by temperature-controlled van. Twenty-four from Lakeview to Eastbrook Children's. Every hospital now lasts the full seven days, and both donors keep more than a week. [93 words]

**Fact check (data solver; plan TP-59b1babc, Dec 19):** 444 bags (37 cases) H4 → H1; 276 bags (23 cases) H3 → H2;
60 bags (5 cases) H4 → H2 by temperature-controlled van; 24 bags (2 cases) H3 → H5 by courier; total 804 bags. Days of
supply with plan: Northside 7.1, Riverside 7.1, Eastbrook 7.1, Lakeview 8.6, Hillcrest 9.0; safety stock is 3 days, so
neither donor goes near its floor. The slider shows 0 hospitals out
of stock on every day 0–7 with the plan (2 from day 2 doing nothing, 3 on day 7). Riverside gets 276 from Lakeview and
60 from Hillcrest; the Hillcrest leg goes by temperature-controlled van because its 4 h courier trip is over the 2 h
room-temperature limit (PG-CC §3.2). Longest trip 4 h (Hillcrest → Riverside, van).
1.5 days ≈ 36 hours. Case size 12 (PG-TR §2.4). Earlier plans: TP-6a6acb7d stopped at safety stock (both recipients
out on day 3), TP-4a34a76c drained Eastbrook, TP-575a6d66 took 408 bags from Lakeview and 228 from Hillcrest.
**Depends on:** map do-nothing slider and arcs. **Fallback:** show Rovo's plan answer with its outcome table.

---

## 5 · Approve (2:30–3:15)

**On screen:** the Rovo confirmation card (or the map's Approve button); then the JSM incident with four linked transfer
tasks and the Confluence incident brief; the live feed shows *Approved* then *Records written*.

> Nothing moves until a pharmacist approves. PharmaGuard supports operations; it never makes a clinical decision. One click on Rovo's confirmation card, and the Coordinator writes the records: a Jira task for each transfer, linked to the incident, where the donating pharmacist records lot numbers and the receiving pharmacist confirms arrival, plus a Confluence brief of who approved what, and why. [60 words]

**Fact check:** records = 1 incident (reused if already open), 1 task per leg (4 for TP-59b1babc), 1 comment on the incident, 1
Confluence brief (PG-TR §5.3). Donating pharmacist: lots and expiry (PG-TR §4.3); receiving pharmacist confirms (PG-TR
§5.1). Only users with access to the PGS project can approve; the seed needs a Jira admin.

---

## 6 · Ask Rovo (3:15–3:45)

**On screen:** Rovo chat with the PharmaGuard agent: *"Which hospital runs out next?"* and its cited answer.

> The same agents answer in Rovo. Ask which hospital runs out next, and you get a ranked answer with its sources. The read-only tools are also available to other AI clients over MCP, but approving a plan always stays here, behind the confirmation card. [44 words]

**Fact check:** MCP exposes four read-only tools (who-runs-out-next, days-of-supply, check-policy, find-transfer);
approve-plan is deliberately not an MCP tool. **Use Rovo opened from Jira** so the action shows up in the map's live feed
(the feed belongs to the Jira installation).

---

## 7 · X-ray (3:45–4:15)

**On screen:** clicking a number on the map opens the X-ray: solver inputs, the Confluence section, the FDA record.

> Every number can be traced. Open the X-ray on any figure and you see where it came from: the stock and daily use behind it, the policy section that shaped the plan, and the FDA record that started it all. [40 words]

**Depends on:** data X-ray data and map panel. **Fallback:** show the Confluence incident brief (it lists the plan, the
do-nothing comparison and the van requirement with its citation) and change the line to "Every decision is written down. The
incident brief shows…".

---

## 8 · Close (4:15–4:40)

**On screen:** rings out of the red, the Time Machine slider back to today, a current FDA shortage alert arriving.

> Back to today. The network is out of the red, every move is on record, and PharmaGuard is already watching the live FDA feed for the next shortage. [28 words]

**Fact check:** after the plan every hospital has about 7 days or more (red below 3 days, amber below 6), so once the
deliveries arrive (3.5 h at most) all five rings are **green**; on day 2 of the slider the three recipients are amber
(5.1 days). "Out of the red" stays true either way. Only say "live" if the data module's Scout is on the live openFDA feed when
filming; otherwise say "is already watching the FDA feed".

---

## Open questions for the team

1. **Colours:** with TP-59b1babc the close shot is green once the deliveries land (see shot 8). If the colour rule
   changes, re-check that line.
2. **Plan ID:** don't read a plan ID aloud; it can differ by site.
3. **Time Machine dates:** confirm the replay date shown in shot 1 is a capture from late September 2024 (last pre-Helene
   capture in the archive: 2024-09-21).

**Total:** 416 words of narration (about 2:46 spoken); the rest of the 4:40 is the app on screen.
