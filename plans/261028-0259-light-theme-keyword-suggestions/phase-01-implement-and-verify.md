# Implement and verify

- [x] Enable theme switch and replace fixed UI colors with theme tokens; cover chart/tooltips/native controls.
- [x] Add suggestions using existing provider boundaries; show full related-keyword lists in shared results; preserve paid-call consent and explicit saving.
- [x] Test query normalization, result filtering, caching, stale requests and provider/locale changes; verify real Google seed-to-list discovery and Light/Dark/System in browser.
- [x] Run regression/type/lint/build checks, review changes, update owning docs and record evidence.

Risk: broad color replacement could affect selected/action contrast; inspect light/dark desktop and mobile. Suggestion requests can race edits or reports; debounce, deduplicate, bound cache, ignore stale results and suppress on busy/unmount. Preserve all existing uncommitted work in any rollback.
