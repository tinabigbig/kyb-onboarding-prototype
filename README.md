# Business Account Onboarding with KYB Checks

A working prototype of a business account sign-up that asks for a document only when the answer depends on it. It looks the business up, works out who really owns it through holding companies, screens owners and directors against a list, and then either opens the account, asks for the articles, or sends it to a reviewer with the reason attached.

Personal, non-commercial prototype. All businesses, people and list entries are fictional. It is not connected to any real registry, bank or sanctions list.

**Live demo:** https://tinabigbig.github.io/kyb-onboarding-prototype/ (after GitHub Pages is switched on)
**Run locally:** open `index.html` in a browser. No build step, server or API key is needed.

See [PRODUCT_SPEC.md](PRODUCT_SPEC.md) for the product thinking behind it.

## Screenshots

| Customer flow | Reviewer view |
|---|---|
| ![Find your business](docs/screenshots/1-find-business.png) | ![Reviewer view](docs/screenshots/4-reviewer-view.png) |
| ![One more document](docs/screenshots/2-document-request.png) | ![Product analytics](docs/screenshots/5-product-analytics.png) |
| ![Account ready](docs/screenshots/3-account-ready.png) | ![Phone](docs/screenshots/6-phone.png) |

## The problem

Opening an account for a business is slower than for a person. Someone has to work out who owns it, check those people, and match what the client typed against the company's documents. Many flows ask every client for every document up front, so most clients do work the rules did not need, and some give up.

The question this prototype explores: **if the registry already holds the details, can the flow skip the document for clean cases and still catch the cases a person should look at?**

## What it does

| Step | Version A: full form | Version B: prefilled |
|---|---|---|
| Business details | Client types everything | Client searches by business name or corporation number, the registry fills the rest, or chooses "I can't find my business" |
| Owners | Client lists every owner | Owners are worked out from the registry and shown for confirmation |
| Documents | Always required | Asked for only if the business is not found or the client changed registry details |
| Decision | Same rules | Same rules |

Four views. The customer only ever sees the first; scores, rule names and experiment settings stay in the internal views.

- **Open an account.** A focused, single-column sign-up written in plain language, with the reason given whenever something is asked for. A demo toolbar switches version and sample business. Seven demo businesses cover each route: a clean business, an owner hidden behind a holding company who resembles a listed name, five owners at 20% each, circular ownership, an owner missing from the registry, a client who edits prefilled details, and a business that is not in the registry. You can also type your own.
- **Reviewer view.** What the onboarding team sees for each decided application: outcome, the reasons, screening results, ownership paths and the document check.
- **Product analytics.** Every step logs `view` and `complete` events with session and version, through to the first funding transfer. A submit that still needs a document is logged as an attempt, not a completion, however many times the client presses it. The page turns events into a funnel, runs a clearly labelled simulated A/B test with editable assumptions, and shows how many real applicants a test would need to detect a given lift in funded accounts.
- **Decision logic.** The rules in order, and the matcher's accuracy on the labelled test set.

## How it decides

1. **Ownership roll-up.** Follows company owners through the registry, multiplies percentages along each path and adds paths to the same person together. Anyone at 25% or more (compared unrounded) is a significant owner. Circular ownership, a missing record, an unnamed owner, an invalid percentage (blank, non-numeric, zero or below, or over 100), no owners listed, ownership that does not add to 100%, two people with the same name and different birth dates, or a depth limit is reported and sent to a reviewer, never dropped.
2. **Screening.** Every significant owner and every director is compared with the list. Anyone without enough identity to screen, or an application with nobody to screen, goes to a reviewer. Names are normalized (accents, titles and punctuation removed, Cyrillic transliterated), scored with the larger of character similarity and word-order-insensitive similarity, then adjusted by date of birth where both sides have one. A missing date is not evidence either way. Threshold 85. A score ranks candidates for review; it is not a finding.
3. **Document check.** Reads the legal name, corporation number and directors from the articles and compares them with what the client entered. A mismatch goes to a reviewer.
4. **Document need.** Version B skips the document when every registry detail (name, number, date, address, directors) was used unchanged.

## Product decisions

- **Ask for the document at the end, only when needed.** Moving the request to the review step means clean clients never see it, and clients who do see it already know why.
- **Show the ownership the registry found, not a blank form.** Confirming is faster than typing, and the client can still see and question the result.
- **Reviewers get reasons, not just a flag.** Each manual review lists what triggered it (for example "Ownership: circular ownership (ON-4005 > ON-4006 > ON-4005)"), so the first minute of review is not spent rediscovering the problem.
- **Unresolved is never treated as clear.** A missing registry record or a blank name goes to a person.

## Evidence

- **29 automated tests** (`npm test`, Node 22, no dependencies): matcher behaviour, case-by-case parity with the Python scores, the threshold table below, ownership through layers, summed paths, cycles, missing records, depth limits, no owners, incomplete or over-100% ownership, the unrounded 25% test, unnamed owners, invalid or non-numeric percentages, same-name different people, a document still required on resubmission, insufficient identity, document extraction and comparison, every routing outcome, funnel counting and the significance test.
- **End-to-end check:** all 7 sample businesses were run through both versions in a headless browser; each reached the expected outcome, with no script errors and no sideways scrolling at 400px wide.
- **Matcher parity:** the JavaScript matcher is a port of [beneficial-ownership-sanctions-screening](https://github.com/tinabigbig/beneficial-ownership-sanctions-screening). Against the Python scores for all 28 fictional cases × 6 targets (168 pairs, saved in `tests/python_scores.json`), 163 pairs match exactly. The other 5 are one Chinese-script name scored against unrelated Latin targets: Python transliterates it and gives low partial scores (22 to 48), the port gives 0. All 5 are far below the threshold, so every screening outcome and the threshold table are identical.

| Threshold | True matches kept (of 14) | False alerts (of 14) | Missed |
|---|---|---|---|
| 70 | 14 | 10 | 0 |
| 80 | 14 | 9 | 0 |
| **85 (used)** | **14** | **3** | **0** |
| 90 | 14 | 3 | 0 |
| 95 | 12 | 3 | 2 |

These cases were built to be hard, so the table describes the test set, not real-world accuracy.

## Limits

- **Simulated funnel.** The A/B numbers on the Measure view come from step completion rates you set, not from real users. The page shows how the test would be read and how many applicants it would need; it does not show that Version B is better.
- **Synthetic registry and list.** Real use would need a licensed registry and list feed, compliance review of the rules and threshold, and monitoring of false alerts and misses.
- **Document reading** uses fixed field labels in synthetic text files. A real version would read scanned documents (for example with an AI model) and route low-confidence reads to a person.
- **Non-Latin scripts** other than Cyrillic match only an alias in the same script.
- **Exact percentages.** The registry here holds exact ownership percentages. Real registers often give bands (for example 25% to 50%), which this prototype does not handle.

## Files

```
PRODUCT_SPEC.md     one-page product spec: problem, hypotheses, scope, rules, metrics, experiment
index.html          the app (markup, styles and UI script)
src/kyb.js          matching, ownership roll-up, document check, routing, funnel maths
src/data.js         synthetic registry, articles and list
tests/kyb.test.js   automated tests
tests/python_scores.json   Python matcher scores for the parity test
scripts/build.js    inlines the scripts into dist/index.html for single-file hosting
```

## Deploy

Push to GitHub, then Settings > Pages > Deploy from branch > `main` / root. The site runs from `index.html` as is.
