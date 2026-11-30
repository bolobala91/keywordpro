# Google Ads console integration review

Status: DONE

Scope: the shared console, Google adapter/options, result table/export/PDF, saved research metadata, root/legacy routes, and sidebar. Provider credentials and unrelated preexisting changes were excluded. Source was read-only; no live provider requests were made by this reviewer.

## Findings and resolution

1. **P2 — Hidden ideas limit blocked Historical metrics; fixed and rechecked.** The validator originally checked `limit` for both modes, while the options component renders its input only for ideas. Reproduction was ideas → clear Result limit → Historical metrics → enter keyword; Run remained disabled because the hidden limit was `0`. The validator now checks limits only for ideas, and `runGoogleAdsResearch` sends the default limit for historical requests. Fresh execution confirmed historical mode with limit `0` returns no validation issue, while ideas still returns the limit error. The action-input normalization was verified in source.

2. **P2 — A Google keyword report with unavailable metrics lost PDF export; fixed and rechecked.** Numeric-measure availability originally gated both PDF entry points. A nonempty historical result whose metrics were all `null` rendered its keyword and CSV, but no PDF control. The view now permits Google report actions independently of chart eligibility and suppresses misleading fallback summary tiles. Fresh static rendering of the real adapter and ResultPanel confirmed `hasKeyword=true`, `hasCsv=true`, `hasPdf=true`. The PDF also uses a dash for wholly unavailable Google volume and omits an unknown-only intent split.

## Resolved during review

- The keyboard shortcut effect retained a mount-time handler whose busy state was false. Pressing `1` outside an input during a run could reset endpoint state and re-enable controls while the provider request was still running. The controller fixed this by rebinding on `isBusy` and checking `runningRef.current` in `handleCommandModeSelect`; both changes were verified in source.
- A possible missing React key issue on saved-session navigation was rejected after the controller's live SPA check: switching an ideas session to a pinned historical session restored the correct mode and row count without another provider request/save. Next route behavior supplied the required remount; no key change is requested.

## Contract checks

- Google source selection, ideas/historical modes, URL seed, limit, network, adult inclusion, and custom targeting are present.
- URL-only replay stores `keywordText: ''` separately from the report title/input and restores the blank keyword field; Google provider/options override the normal defaults.
- Cached Google envelopes survive saved-result reprojection because they contain no raw DataForSEO envelope; mount effects preserve nonempty cached results.
- Saved identity includes Google mode, market, language, network, adult inclusion, effective ideas limit and URL. Provider/settings changes do not reuse the open saved report ID.
- The adapter supplies volume, chronological monthly data, advertiser competition, and account-currency bids; it does not synthesize SEO difficulty, search intent, or CPC. Table/CSV/JSON preserve currency semantics; Google PDF uses bid columns rather than CPC/difficulty.
- Legacy Planner URL redirects to the shared console. Sidebar has no duplicate Planner navigation entry.
- Existing DataForSEO dispatch and bundle paths remain provider-specific and retain their request boundary.

## Validation evidence

- Ran the real Google input validator and actual adapter → ResultPanel static render via `node --import tsx --input-type=module`. Reproduced both edge defects and reran the same probes after the fixes: historical hidden-limit validation is `null`, ideas invalid-limit validation remains an error, and the missing-metrics report exposes PDF/CSV and its keyword. No provider requests, credentials, or database writes were involved.
- Controller reports full verification suite and production build passed, plus live saved-history/pinned-session replay checks. Those are controller-owned checks, not duplicated here.
- Runtime hook denied bundled Next.js `node_modules` documentation/source access. No source was changed or hook bypass attempted; the questionable route behavior was resolved by the controller's empirical navigation check.

Unresolved questions: none. No confirmed findings remain in the reviewed scope. The controller owns final aggregate verification after the latest fixes.
