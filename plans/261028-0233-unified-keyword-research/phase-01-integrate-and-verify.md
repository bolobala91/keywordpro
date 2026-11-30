# Integrate and verify

Progress: all checklist items verified; see [verification](reports/verification.md).

Read: ResearchConsole, console-types, Google action/service/targeting, shared result analytics/table/PDF, saved session actions, root route/sidebar, README and architecture.

Implementation:
- Add provider and Planner settings to saved selection. Add a pure adapter mapping Google metrics to shared row fields and preserving targeting/provenance.
- Add source selector and compact Planner controls inside ResearchConsole, call existing server action, persist through existing saved-research flow.
- Route the old URL to the console; remove duplicate screen and sidebar entry. Update owning documentation.
- Review boundary conditions: switching source, blank/error/empty output, changed settings, saved replay, bid currency, invalid months, missing metrics and in-flight navigation.

Validation: focused adapter/render/export checks; existing result/analytics/bundle/keyword boundary tests; types/lint/build; live browser Google historical and ideas with saved replay and export. Do not run paid DataForSEO requests for verification.

Risk: saved metadata incorrectly selecting provider or replacing another report. Mitigation: explicit provider/options identity, backward-compatible default, saved replay checks. Rollback: revert only integration edits; preserve configured credentials and saved sessions.

Checklist:
- [x] Adapter and metadata
- [x] Shared console and navigation
- [x] Documentation
- [x] Review and verification
