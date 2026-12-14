# Product Spec: Business Account Onboarding

Personal prototype. Synthetic data throughout. Written as the spec I would bring to a first planning conversation.

## Problem

Business clients take longer to open an account than individuals because someone has to confirm who owns and controls the business. Flows that ask every client for every document up front make clean applications do work the rules did not need, and some clients leave before submitting. Operations then reviews applications that were never at risk, while the ones that need attention arrive without the reason attached.

## Who it is for

- **Small business owners** opening a first business account, usually one or two owners, often on a phone.
- **Owners of layered businesses** (a holding company above the operating company), who need the flow to understand their structure.
- **Onboarding reviewers**, who need to see why an application reached them.

## Hypotheses

1. Prefilling from the corporate registry and asking for the articles only when the answer depends on them will raise the share of starters who reach a funded account, without raising incorrect approvals.
2. Showing the ownership the registry found, for the client to confirm, is faster and more accurate than a blank owner form.
3. Sending reviewers a stated reason (possible match, circular ownership, missing record, document mismatch) cuts review time per case.

## MVP scope

**In:** registry lookup and prefill; ownership roll-up through holding companies with a 25% significance test; screening of significant owners and all directors; document field check; routing to open, ask for a document, or review with reasons; funding step; event logging.

**Out for now:** trusts, RESPs and RDSPs; scanned-document reading; real registry and list feeds; reviewer tooling beyond the reason list; re-screening after opening.

## Journey (Version B)

Find the business by number, confirm prefilled details, confirm owners found in the registry, submit, add the articles only if asked, fund the account.

## Rules as design constraints

| Rule | How the flow meets it |
|---|---|
| Identify everyone with 25% or more | Effective ownership is computed through every path, compared unrounded |
| Screen owners and directors | Every significant owner and every director is screened before opening |
| Unresolved is not clear | Missing records, circular ownership, unnamed owners, invalid percentages, incomplete or over-100% ownership, same-name different people, and people without enough identity all go to a reviewer |
| Evidence matches what the client said | When a document is needed, its name, number and directors must match the application |

## Metrics

| Type | Metric | Definition |
|---|---|---|
| Primary | Funded rate | Share of sign-up starters who make a first transfer |
| Speed | Time to open, time to fund | Median and 90th percentile, from sign-up |
| Efficiency | Straight-through rate | Share approved with no person involved |
| Efficiency | Document request rate | Share asked for the articles |
| Efficiency | Manual review rate and turnaround | Share routed to a reviewer, and how long they wait |
| Diagnostic | Step abandonment | Share leaving at each step, by version |
| Guardrail | Incorrect automatic approvals | Found by sampling approved cases for review |
| Guardrail | Screening quality | False alerts and missed matches on a labelled set |

## Experiment

Randomize new business applicants between Version A and Version B at sign-up. Primary metric: funded rate. Stop early only for a guardrail breach. If about half of starters fund today, detecting a 3-point lift (50% to 53%) with 80% power at a 5% two-sided level needs about 4,360 applicants per version. The Measure view recalculates this for any baseline. Read results by segment as well: single owner, layered ownership, not found in the registry.

## Risks and open questions

- Registry data can be stale. How often does a client's correction mean the registry is wrong rather than the client?
- A lower document rate is only good if incorrect approvals stay flat. What audit sample size gives confidence on that?
- Does the 85 threshold suit the real list and name mix? It needs tuning with compliance on labelled real cases.
- Phone users may find the ownership confirmation table hard to read with many owners.

## Next

1. Reviewer view: queue ordered by reason, with one-click evidence.
2. Read uploaded scans with an AI model; route low-confidence reads to a person.
3. Trust accounts: settlors, trustees and beneficiaries as a second ownership type.
4. Ongoing monitoring: re-screen owners when the list changes.
