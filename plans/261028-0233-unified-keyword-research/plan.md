---
title: Unified keyword research
status: completed
priority: P1
effort: medium
branch: main
tags: [research, google-ads]
created: 2026-10-28
---
# Unified keyword research

Outcome: choose DataForSEO or Google Ads in the existing Keyword Research console and reuse charts, tables, exports, and saved research.

Constraints: preserve DataForSEO endpoint/API contracts and existing sessions; keep credentials server-side; represent missing metrics honestly; retain both Planner methods and targeting options. Do not overwrite a report when changing provider or Planner settings.

Non-goals: combining metrics from different providers into one result, adding ranking monitoring, campaign changes, deployment.

Scout: Next.js 16 / React / TypeScript. ResearchConsole owns execution and persistence; ResultPanel and KeywordResultView already share analytics and exports. Google has an authenticated server action and normalized metrics but a separate screen. Saved session JSON can carry provider/options without schema migration. The dispatcher must remain DataForSEO-only.

Plan review: reuse the shared result envelope with a pure Google adapter; retain source provenance and account-currency bids; provider-specific options belong inside the original console. No new API route or database migration is needed.

## Phases

1. [Integrate and verify](phase-01-integrate-and-verify.md) — 4/4 checklist items verified.

## Acceptance

- One console with a provider selector; old Planner URL redirects there and sidebar has no separate Planner entry.
- Both Google methods, URL seed, limit, targeting/network and adult options remain available.
- Volume/monthly charts, table, CSV/JSON/PDF and saved history/pins work with Google results; no invented difficulty, intent, CPC or USD currency.
- Saved source, options and results restore without another provider call; changing source/settings creates another session.
- Existing DataForSEO behavior, focused regression checks, lint, types and build pass; real Google UI run/save/reopen verified.

Dependencies: existing configured Google credentials and running local app.

Evidence: [Review](reports/review.md), [verification and completion](reports/verification.md).
