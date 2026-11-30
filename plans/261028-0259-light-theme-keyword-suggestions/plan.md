---
title: Light theme and keyword suggestions
status: completed
priority: P1
effort: medium
branch: main
tags: [ui, research]
created: 2026-10-28
---
# Light theme and keyword suggestions

Outcome: a usable light theme and seed-to-keyword discovery with a full metric table and shared charts, exports and explicit report saving.

Constraints: preserve existing work and provider/session contracts; never generate fake suggestions; no automatic paid DataForSEO calls; keep secrets server-side; retain keyboard and mobile usability.

Non-goals: redesigning navigation, changing credentials, adding a third provider, deployment.

User clarification: suggestions means a seed returning a full list of related keywords with metrics, not an autocomplete dropdown. Google Ads loads after a typing pause; DataForSEO requires an explicit click with a cost estimate.

Implementation: reuse next-themes with semantic surface/text/chart tokens. Google ideas and DataForSEO related-keywords return shared result envelopes. Preview lists use the existing ResultPanel; typing does not save reports. Save explicitly preserves source/mode/targeting and reopens without provider calls. Debounce, bounded cache and stale-response protection prevent duplicate or outdated previews.

## Phase

1. [Implement and verify](phase-01-implement-and-verify.md)

## Acceptance

- Light/dark/system selector works and persists; console, results, popovers, sidebar, settings and charts remain readable.
- Entering a seed returns a full list with real search metrics, charts, exports and explicit report saving.
- Suggestions use selected source/targeting; errors, no results, rapid edits, provider changes and keyboard submission/dismissal are handled.
- Google automatic requests are debounced/cached; DataForSEO only runs by explicit click with a cost estimate.
- No regression to research, saved replay, exports or credentials; focused tests, types/lint/build and live desktop/mobile checks pass.

## Evidence

[Review and verification](reports/review-and-verification.md): focused and full checks, lint/build, live Google discovery, saved replay, stale-response handling and desktop/mobile themes passed. No live paid DataForSEO request was made.
