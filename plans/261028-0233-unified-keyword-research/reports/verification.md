# Unified research verification — 2026-10-28

Outcome delivered: Google Ads is a selectable source in the original Keyword Research console. The separate sidebar entry and duplicate screen are removed; the old URL redirects with Google selected. Provider-specific authentication still uses the existing server action and credentials remain server-side.

## Automated evidence

- Full `pnpm verify` passed, including the 332-endpoint DataForSEO boundary, projector/fixture/repository checks, rendering, analytics, bundles, targeting, runtime validation, encryption and database/legacy checks. Expected negative-test environment errors are asserted by the runtime suite.
- Final focused `pnpm verify:google-ads`: 21/21 groups passed, including review fixes for hidden irrelevant limits, all-null metrics/export controls, true zero versus missing volume, and unknown-only intent.
- Final `pnpm lint`, TypeScript checks and production `pnpm build` passed using Node 24.22.1. `git diff --check` passed.
- Reviewer completed with no unresolved findings. Existing saved navigation correctly remounts in a live SPA check; no speculative key change was needed.

## Live browser evidence

Using existing app at port 3002 and configured Google service account:

- Legacy URL redirected to common console with Google Ads selected; no duplicate sidebar entry.
- Historical request for “digital marketing”, Vietnam/Vietnamese: one row, average monthly volume 27,100, 12-month volume chart, Ads competition and account-currency bids.
- Ideas request with limit 5: 5 of 158 available ideas. Changing mode created another saved session; the historical report remained intact.
- Sidebar pin persisted across reload. Direct SPA navigation between reports restored mode, targeting and row count; instrumented fetch count did not increase for keyword requests during replay.
- Switching to DataForSEO preserved the seed and restored its cost estimate and advanced controls. No paid DataForSEO requests were made.
- PDF and CSV buttons produced actual blobs: valid PDF header, CSV with full monthly history and account-currency metadata, no false dollar-denominated bids.
- URL-only ideas request succeeded with no keyword seed; saved report reopened with an empty keyword box and the original URL. Temporary URL/combined-seed test reports were removed; the two useful digital-marketing reports remain (historical pinned).
- No browser errors or alerts. Desktop viewport showed the shared source picker, charts, report exports and sidebar without horizontal overflow.
- Browser automation's empty `fill` did not trigger React state; verified the URL-only request after using the native textarea value setter with an input event. This was a test-driver issue, not a product change.

Screenshot: local ignored `.tmp/screenshot-1793130554840.png`.

## Limits and completion

Google does not supply SEO difficulty, search intent, average CPC, backlinks or SERP rankings here; those are not fabricated. Existing research history/pins are reused; no scheduled rank tracking was introduced. Google bids remain in the account's currency. No credentials changed in this integration, no commits or deployment performed, and the preexisting dev server was reused.

Plan reconciliation: adapter/metadata, shared console/navigation, documentation, and review/verification all completed. README and architecture describe the delivered behavior.
