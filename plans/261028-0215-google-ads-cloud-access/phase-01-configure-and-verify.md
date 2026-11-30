# Configure and verify

Read: README, architecture document, Google Ads developer-token sunset documentation, installed Next.js server-function and environment guides.

Files: Google Ads client and resolver, settings actions, Connections view, service-account comments, setup documentation. Add only focused verification coverage as needed.

Steps:

1. Inspect supplied files without revealing credentials; discover accessible Ads accounts through the service account.
2. Reproduce missing-token rejection. Make the token optional, update request headers, and correct Connections readiness and setup guidance.
3. Store the service account path and verified account selection in encrypted local storage.
4. Run live metrics and ideas calls, focused checks, typecheck, lint, and UI checks. Review recent changes with `ak:code-review`.

Risks: a Cloud project may lack production access; the account may not grant service-account access. Report actual provider errors without guessing or changing permissions.

Rollback: revert only this session's code changes and restore only the Google Ads fields changed during setup; keep unrelated work and credentials intact.
