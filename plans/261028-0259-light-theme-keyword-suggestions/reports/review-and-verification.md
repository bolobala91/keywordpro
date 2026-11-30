# Light appearance and keyword discovery verification

Date: 2026-10-28
Status: complete

## Scope review

- User clarified that suggestions means seed-to-list keyword discovery. Removed the draft autocomplete dropdown and replacement/add-all behavior.
- Google ideas preview returns full metric rows through the shared result panel after a 1.5-second pause. DataForSEO discovery explicitly submits one related-keywords request with an estimate; full report and advanced workflows remain available.
- Explicit saving stores the displayed envelope without a new provider request. DataForSEO discovery selection survives replay; provider/mode/targeting changes do not overwrite unrelated saved reports.
- Light/Dark/System uses the existing next-themes provider and switcher. Shared surface/status tokens cover the console, sidebar, settings, tables, chart axes/tooltips and notifications.

## Review fixes

- Removed a nested `dark` class from the keyword route layout that overrode the global Light setting.
- Replaced fixed pale statistic colors and collapsed-sidebar text with theme-aware values.
- Preserved hexadecimal categorical chart palettes used by PDF rendering.
- Cache keys include all effective targeting, network, adult, URL and result-limit options. Preview cache is bounded to ten envelopes for five minutes and copies stored values.
- Preview completions are ignored after input/provider changes; pending requests are deduplicated and serialized per composer. IME composition suppresses automatic requests.
- Save guard prevents duplicate submissions; failed saves preserve the visible results and existing error notification.

## Verification

- `pnpm verify:suggestions`: 9 checks passed (input validation, provider/targeting identities, full-envelope cache, bounds/expiry/copy isolation, paid endpoint/cost, shared results, loading/error/closed rendering).
- `pnpm verify`: exit 0, including TypeScript and all existing regression suites. Runtime validation errors in the log are expected negative cases.
- `pnpm lint`: 199 files, no errors.
- `pnpm build`: exit 0 on Node 24.22.1, Next.js 16.3.3.
- `git diff --check`: passed.
- Live Google Ads: seed `digital marketing`, Vietnam/Vietnamese, returned 100 of 158 ideas with volume/history/competition/bids. Full table, charts and export controls displayed.
- Cached re-open did not issue another ideas request. Save, navigate to New research, reopen the saved report: original source/targeting and 100-row result restored without an ideas call.
- Delayed a real `content marketing` response, then changed back to cached `digital marketing`: late completion did not replace the current result. No mocked provider data was used.
- DataForSEO discovery typing caused zero endpoint calls; explicit button showed `~$0.04`. No live paid DataForSEO request was made in this verification.
- Light and Dark rendered correct foreground/background colors. System followed emulated light/dark changes. Explicit Light persisted after full reload.
- Mobile 390px: page width remained 390px; composer controls fit and keyword table retained its horizontal scroll. Desktop chart/metrics inspected visually; connection inputs verified with light foreground/background values.
- Browser error log empty.

Local evidence (ignored): `.tmp/light-discovery-verify.log`, `.tmp/light-discovery-build.log`, `.tmp/screenshot-1793132596657.png` (light chart/report), `.tmp/screenshot-1793132344050.png` (mobile).

Existing application reused at 127.0.0.1:3002, PID 29265. No duplicate server, commit, deployment or credential change made for this task. Existing reports preserved; one live discovery verification report saved.

Unresolved questions: none.
