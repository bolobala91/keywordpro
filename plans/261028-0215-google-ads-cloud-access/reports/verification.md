# Google Ads setup verification

Date: 2026-10-28
Status: complete

## Configuration and cause

- Supplied service-account key parsed and exchanged for an OAuth access token successfully.
- Google Ads v26 listed one accessible, enabled, non-manager account. Its currency is VND.
- Saved that account ID and the original key-file path through the application's encrypted Connections storage. Read-back confirmed persistence and preservation of the DataForSEO values. No private key was copied into the database or repository.
- Before the fix, the application's resolver rejected this working identity with `ByokKeysRequiredError`, naming only `google_ads_developer_token`.
- The resolver, environment readiness check, UI readiness, and HTTP headers now allow a missing developer token. Existing legacy values remain supported.
- Corrected bid labels to use account currency rather than assuming USD. Numeric conversion from micros is unchanged.

Source: [Google developer-token sunset guide](https://developers.google.com/google-ads/api/docs/api-policy/developer-token), inspected 2026-10-28. Google sunset developer tokens on September 9, 2026; access belongs to the OAuth identity's Cloud project.

## Verification

- Real v26 historical metrics: HTTP 200, one row with search-volume metrics; no developer-token header.
- Real v26 keyword ideas: HTTP 200, five rows with metrics; no developer-token header.
- Browser Connections Test: successful Keyword Planner response for the US targeting.
- Browser Keyword ideas: five displayed rows from 158 available ideas, Vietnam / Vietnamese targeting.
- Browser Historical metrics: one row; `digital marketing` returned 27,100 average monthly searches for Vietnam / Vietnamese.
- No browser errors or alerts; no document-level horizontal overflow at the checked desktop viewport. Reviewed the rendered request and results screens.
- `pnpm typecheck`: passed.
- `pnpm lint`: passed, 193 files.
- `pnpm verify:encryption`: passed, 11 checks.
- Production build: passed with installed Node 24.22.1. Initial shell checks used Node 22 and emitted the existing engine warning.
- `git diff --check`: passed.

## Review

Applied the `ak:code-review` spec-compliance and base/web checklists to this session's changes, using a captured pre-edit baseline to distinguish earlier unfinished work. Configuration, optional-token behavior, server-only credential handling, credential preservation, and UI output meet the requested outcome. No blocking findings remain.

Existing development server on port 3002 was reused; no replacement application server was started. Browser verification used a dedicated session, closed after checking. Source changes remain uncommitted.

Unresolved questions: none.
