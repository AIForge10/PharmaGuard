# Controlled-Substance Transfer Restrictions

> **SAMPLE POLICY. Synthetic content written for the PharmaGuard demo.** It describes a fictional health
> network and is not legal or regulatory guidance. Rules for real controlled-substance transfers come from
> applicable law and the hospital's compliance team.

| Field | Value |
| --- | --- |
| Policy ID | PG-CS |
| Network | Sample Valley Health Network (synthetic) |
| Owner | Network Pharmacist-in-Charge (sample role) |
| Applies to | Every drug on the shortage formulary that is a controlled substance (Schedules II–V) |
| Related policies | PG-TR Inter-Hospital Drug Transfer Policy |

## 1. Purpose

1.1 Controlled substances need extra records, separate approval and secure transport. This policy keeps them out of automated transfer planning.

## 2. Planning restrictions

2.1 **No automated plans.** PharmaGuard never includes a controlled substance in a proposed transfer plan. Every route for a controlled substance is blocked in the solver.

2.2 **Shortage visibility still applies.** PharmaGuard may still show days of supply and stock-out risk for controlled substances, so the shortage team can see the problem.

2.3 **Manual process.** A transfer of a controlled substance is arranged outside PharmaGuard by the pharmacists-in-charge of both hospitals, with the paperwork required for that schedule, and recorded by them.

## 3. Records

3.1 If a controlled substance is involved in a shortage incident, the incident in Jira Service Management notes that its transfers are handled under section 2.3, and names the pharmacist-in-charge responsible.

## 4. Rules table

| Rule ID | Section | Applies to | Condition | Effect |
| --- | --- | --- | --- | --- |
| CS-2.1 | 2.1 | Schedule II–V drugs | Always | Block every route in the solver |
| CS-2.2 | 2.2 | Schedule II–V drugs | Always | Allow days-of-supply reporting |
| CS-2.3 | 2.3 | Schedule II–V drugs | A transfer is requested | Refer to manual process; write no transfer task |

The demo drug, sodium chloride 0.9% 1000 mL, is not a controlled substance, so this policy does not block it.
