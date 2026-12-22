# rovo:agentConnector (Rovo, Could): decision

**Decision: NO-GO.** Decided Dec 14, 2026 by Rovo (the plan's decision date).

## What it would have given us
Assigning a JSM shortage incident to PharmaGuard as if it were a teammate (plan feature "Assign from JSM", priority Could).

## Why not
- **It needs a server we host and pay for through Feb 3, 2027**, when judging ends. If it goes down while judges test, the feature breaks on their site.
- **Everything else runs on Forge with no server of ours.** Keeping it that way removes the "remote agent service goes down" risk entirely.
- **Best Agents doesn't need it.** The rules accept `rovo:agent` or reusable `rovo:skill` / `rovo:action` modules, which we already ship.
- **It was third in the cut order** and a Could. Its 1 day of Rovo time is better spent on the Policy Verifier and the approval flow before the Dec 16 gate.

## What changes
- `manifest.yml` never gets a `rovo:agentConnector` module, so no new scopes or remote are needed.
- The JSM incident still drives the whole loop: the map and Rovo chat run every agent step (plan, Judge experience §4).
- Submission checklist item "Remote agent service monitored through Feb 3, 2027" is not applicable.

Revisit only if every Dec 18 freeze deliverable is done early, which would mean adding a remote and a new major version, so in practice: not for Codegeist.
