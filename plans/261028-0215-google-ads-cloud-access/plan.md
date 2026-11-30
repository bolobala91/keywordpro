# Google Ads Cloud access setup

Status: complete

Outcome: configure the supplied service account in Keyword Pro and verify real Keyword Planner data without requiring a developer token.

Constraints: preserve existing provider credentials and ongoing workspace edits; keep keys outside the repository and secrets out of logs. Do not change campaigns or Cloud/Ads access permissions.

Non-goals: deployment to a VPS, campaign management, or changes to DataForSEO.

## Phases

1. Completed: [Configure, correct access requirements, and verify](phase-01-configure-and-verify.md)

## Acceptance

- Customer account discovered or resolved from supplied configuration.
- Service account path and selected account stored using encrypted Connections storage.
- Developer token is optional throughout credential resolution, request headers, and UI readiness.
- Real historical metrics and ideas calls succeed, or a precise external permission blocker is reported.
- Focused checks, typecheck, lint, and UI verification pass; recent changes reviewed.

Dependencies: Google Cloud project access level and the service account's existing Ads permissions.

Evidence: [Verification and review](reports/verification.md).
