# Approval flow (Rovo)

One approval path for both entry points: Rovo chat (`approve-plan` action, actionVerb CREATE) and the map's Approve
button (map). A pharmacist approves a **plan ID** (`TP-xxxxxxxx`) that `find-transfer` returned.

1. Recompute the current plan. If its ID differs from the one being approved (stock or policy changed), refuse.
2. Re-check every leg with the Policy Verifier: no blocked move, no donor below its floor.
3. Check that the user may approve: they need Jira access to create, link and comment on issues in the shortage project
   (the records module's `permissions.js`). If not, or if the site isn't seeded or Jira can't answer, refuse and save nothing, so the
   plan stays open for a pharmacist who has access.
3b. Ask records what is already on the drug's open shortage incident (`writers.checkEarlierPlans`, the records module's
   `jira/earlier-plans.js`, read from Jira so both installations and older tasks count):
   - an earlier plan with **some** tasks done and some open: refuse (stock has partly moved under it);
   - open tasks of **this** plan (approved from the other installation): refuse;
   - an earlier plan with **no** task done: it is superseded. The approval saves `supersedes`, and records comments on and
     closes those tasks before it creates the new ones, notes it on the incident and new brief, and puts a
     "Superseded" banner on the old brief. This installation's approval of the old plan gets `status: 'superseded'`.
   - an earlier plan with every task done: finished, nothing to do.
   If Jira can't answer, refuse: never approve without knowing. One incident never carries two live plans.
4. Save the approval once in Forge storage (`approval:<planId>`, `FAIL_IF_EXISTS`), so two clicks can't approve
   twice. The approving user always comes from Forge's `context`, never from the inputs.
5. Hand the saved approval to the records module's writers and store what they return under `records`.

**Retry:** approving the same plan ID again keeps the original approver and time. If `records.status` isn't `written`,
it checks the user asking (step 3), then runs step 5 again with the saved approval, so a failed write can be finished. While a write
is in progress (`writing`, under a minute old) it doesn't start a second one. The records module's writers must be safe to re-run.

| File | What it does |
| --- | --- |
| `approve-plan.js` | The steps above (`approvePlan`); storage and writers are passed in, so it's tested without Forge |
| `approver-check.js` | Step 3: may this user approve? Uses the records module's permission rule |
| `plan-id.js` | Deterministic plan ID from the drug and legs |
| `record-writers.js` | The Rovo → records seam (placeholder until the records module's Coordinator is connected) |
| `kvs-store.js` | `@forge/kvs` behind `{ get, set }` |
| `../actions/approve-plan.js` | Rovo handler `approvePlanAction` and the map's `approvePlanForResolver` |

## For map: the Approve button
`approvePlanForResolver` is exported from `src/index.js`. In the map's resolver:
```js
resolver.define('approvePlan', approvePlanForResolver);
```
From the map, `invoke('approvePlan', { planId })`. Show `answer`; when `approved` is false, show `error`.

## For records: the record writers
Export from `src/p4-records/` (through `src/index.js`):
```js
recordApprovedPlan(approval) → { status: 'written', incident: { key, url }, tasks: [{ key, url, from, to }], brief: { id, url } | null, message }
```
then swap `PENDING_WRITERS` in `record-writers.js` for it. If it throws, the approval stays saved with
`records.status = 'failed'`, and approving the plan again calls it again with the same approval.

## Approval record (`approval:<planId>`)
```js
{
  planId: 'TP-1a2b3c4d', status: 'approved',
  drugId, drugName,
  legs: [{ from, fromName, to, toName, units, cases, transitHours, vehicle }],
  outcome: [{ hospitalId, hospitalName, daysOfSupplyDoNothing, daysOfSupplyWithPlan }],
  approvedBy: '<Atlassian accountId>', approvedAt: '<ISO time>', channel: 'rovo' | 'map',
  approvalRule: { citation: 'PG-TR §5.1', quote },
  blockedMovesAvoided: [{ from, to, citation, reason }],
  vehicleRules: [{ from, to, instead, vehicle, citation, reason }],   // routes policy allows only by another vehicle (PG-CC §3.2)
  supersedes: { planIds: ['TP-…'], tasks: [{ key, id, planId }] } | null,   // earlier plan(s) this one replaced
  planner: '<which planner made the plan>',
  records: { status: 'writing' | 'waiting-for-p4' | 'written' | 'failed', ...whatever records returns },
  // set later on the old plan's record when a newer plan supersedes it:
  status: 'superseded', supersededBy: 'TP-…', supersededAt: '<ISO time>'
}
```

## Live-site result (Dec 16)
Tested on the development install (one-atlas-gkxd): "Propose a transfer plan" returned TP-6a6acb7d with the
PG-CC §3.2 block, and "approve it" saved the approval (`approvedAt` 2026-12-16T11:53:34Z), cited PG-TR §5.1 and
reported the records as waiting for records. Rovo showed its confirmation card first ("Please review → Approve plan,
Plan ID TP-6a6acb7d → Confirm selected / Cancel"), so the CREATE verb gives us the approval step the plan wants.
