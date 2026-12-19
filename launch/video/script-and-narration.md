# Video script and narration (P4)

Narration for each shot in `shot-list.md` (P1 edits). Written ahead and fact-checked against the app on Dec 18; never
improvised live. Target: **4:40 total**. Narration is about 400 words, roughly 2:40 spoken at 150 words a minute, which leaves about two minutes for clicks and screens (word counts in brackets). Read it calmly; leave a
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
**Depends on:** P1 map + Time Machine, P3 Scout passing `source: 'archive'`. **Fallback:** click *Trigger shortage* and
show the incident; it is then labelled *Demo trigger (no FDA record read)*. In that case, change the first sentence to
"When a shortage is declared, the Scout opens…".

---

## 3 · Policy (0:50–1:30)

**On screen:** Rovo or the live feed shows the Verifier's answer for Hillcrest Regional → Riverside Medical Center
("allowed only by temperature-controlled van", citing PG-CC §3.2), the map's Policy checks row, then the Confluence
page with that section.

> Can Hillcrest Regional send to Riverside? The Verifier checks the hospital's own Confluence policy first. That route is a four-hour standard courier trip, and room-temperature drugs may go by courier for two hours at most, so the policy says this move needs a temperature-controlled van. Every answer cites the exact section, here Cold-Chain Limits, section three point two, so a pharmacist can check it in seconds. [65 words]

**Fact check:** route H4 → H2: 4.0 h, standard courier, so PG-CC §3.2 sends it by temperature-controlled van (rules
table CC-3.2: "Use a temperature-controlled van instead"; the plan doesn't need it, Lakeview supplies Riverside). PG-CC §3.2: *"CRT products may travel by standard courier only
when the transit time is 2 hours or less. Longer transits must use a temperature-controlled van."* Sodium chloride 0.9%
is CRT (controlled room temperature), so this is a temperature rule, not a refrigeration one: say "room-temperature",
not "cold chain". The policy pages are sample policies for the synthetic network.

---

## 4 · Solver (1:30–2:30)

**On screen:** the do-nothing slider (both red hospitals hit zero within two days), then the optimised plan with arcs.

> Do nothing, and both hospitals run dry in about thirty-six hours. The Optimizer doesn't guess. It solves a linear program: whole cases of twelve bags only, no donor below its own safety stock, no route the policy blocks. Its answer is three transfers, from the hospitals with the most to spare. A hundred and thirty-two bags from Lakeview Community to Northside. Two hundred and twenty-eight from Hillcrest to Northside. Two hundred and seventy-six from Lakeview to Riverside. Both hospitals get about six days of supply, Eastbrook Children's keeps all of its stock, and no hospital runs out sooner than if we did nothing. [92 words]

**Fact check (P3 solver; plan TP-575a6d66, Dec 19):** 132 bags (11 cases) H3 → H1; 228 bags (19 cases) H4 → H1;
276 bags (23 cases) H3 → H2; total 636 bags. Days of supply with plan: Northside 6.0, Riverside 6.1, Lakeview 7.0,
Hillcrest 11.7, Eastbrook 6.5 (unchanged). Day 4 on the slider: 0 hospitals out of stock with the plan, 2 doing nothing.
Longest trip 3 h (Hillcrest → Northside, temperature-controlled van). 1.5 days ≈ 36 hours. Case size 12 (PG-TR §2.4).
(The earlier plan TP-4a34a76c drained Eastbrook to 3.2 days, so on day 4 it had 3 hospitals out against 2 doing nothing.)
**Depends on:** P1 do-nothing slider and arcs. **Fallback:** show Rovo's plan answer with its outcome table.

---

## 5 · Approve (2:30–3:15)

**On screen:** the Rovo confirmation card (or the map's Approve button); then the JSM incident with three linked transfer
tasks and the Confluence incident brief; the live feed shows *Approved* then *Records written*.

> Nothing moves until a pharmacist approves. PharmaGuard supports operations; it never makes a clinical decision. One click on Rovo's confirmation card, and the Coordinator writes the records: a Jira task for each transfer, linked to the incident, where the donating pharmacist records lot numbers and the receiving pharmacist confirms arrival, plus a Confluence brief of who approved what, and why. [60 words]

**Fact check:** records = 1 incident (reused if already open), 1 task per leg (3), 1 comment on the incident, 1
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

**Depends on:** P3 X-ray data and P1 panel. **Fallback:** show the Confluence incident brief (it lists the plan, the
do-nothing comparison and the blocked move with its citation) and change the line to "Every decision is written down. The
incident brief shows…".

---

## 8 · Close (4:15–4:40)

**On screen:** rings out of the red, the Time Machine slider back to today, a current FDA shortage alert arriving.

> Back to today. The network is out of the red, every move is on record, and PharmaGuard is already watching the live FDA feed for the next shortage. [28 words]

**Fact check:** after the plan, Northside 6.0 and Riverside 6.1 days are right on the amber/green line (red below 3 days,
amber below 6). The map uses bags while they travel, so a few hours after arrival it shows them **amber** (Riverside 5.975
displays as 6.0). That's why the line says "out of the red". Don't say "green". Only say "live" if P3's Scout is on the live openFDA feed when
filming; otherwise say "is already watching the FDA feed".

---

## Open questions for the team

1. **Colours:** P3's `statusFor` and the P2/P4 rule differ (see Discord). The close shot depends on the final rule.
2. **Plan ID:** don't read a plan ID aloud; it can differ by site.
3. **Time Machine dates:** confirm the replay date shown in shot 1 is a capture from late September 2024 (last pre-Helene
   capture in the archive: 2024-09-21).

**Total:** 398 words of narration (about 2:40 spoken); the rest of the 4:40 is the app on screen.
