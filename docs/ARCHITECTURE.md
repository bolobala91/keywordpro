# Keyword Pro architecture

Keyword Pro is a single-user Next.js application for local keyword research.
The browser never receives stored provider credentials.

```mermaid
flowchart LR
  UI[Keyword console] --> API[Keyword-only route boundary]
  API --> AUTH[Local user and credential resolution]
  AUTH --> DFS[DataForSEO]
  DFS --> PROJECT[Projectors and keyword merge]
  PROJECT --> UI
  PROJECT --> DB[(PostgreSQL saved reports)]
  API --> RATE[(Redis idempotency and rate limits)]
  UI --> ACTION[Google Ads server action]
  ACTION --> AUTH
  AUTH --> GADS[Google Ads KeywordPlanIdeaService]
  GADS --> ADAPTER[Google metrics adapter]
  ADAPTER --> UI
  UI --> DB
```

The console selects one provider per run and shares result charts, tables,
exports and saved sessions. DataForSEO is reached through
the keyword route boundary, which admits only reviewed keyword endpoints, and
its answers pass through projectors and the keyword merge. The Google Ads
Keyword Planner is reached through its own server action and is normalized into
its own row type, then adapted to the shared result envelope; it shares no
endpoint identifiers with that catalog. Source and Planner options live in the
saved selection JSON, while results retain source/targeting metadata. Reopening
uses cached results. A change of provider or Planner settings creates a new
session. Missing SEO metrics remain absent, and bid values retain account
currency semantics in table, CSV/JSON and PDF.

## Keyword discovery and appearance

Keyword suggestions reuse the provider boundaries and shared `ResultPanel`.
Google Ads calls the ideas action after a 1.5-second typing pause; DataForSEO
calls `labs.google.related_keywords.live` only after an explicit priced submit.
The response retains metrics and monthly history rather than reducing ideas to
autocomplete strings. An explicit save stores that exact envelope with source,
mode and targeting; preview requests never write reports. The optional
`keywordDiscovery` selection field preserves the DataForSEO discovery workflow
on replay; Google uses its existing `ideas` mode.

`use-keyword-suggestions.ts` serializes requests within a composer, deduplicates
pending requests, ignores stale completions and uses a five-minute cache bounded
to ten result envelopes. Cache keys cover source, seed and all effective
provider settings. Historical reports and initial saved-report mounts do not
automatically fetch suggestions. IME composition pauses automatic requests.

`next-themes` owns the persistent Light/Dark/System choice. Shared research
surface/status tokens live in `src/styles/research-theme.css`; chart surfaces,
axes, tooltips and notifications follow the resolved theme. Static categorical
chart/export palettes retain hexadecimal colors for PDF compatibility.

## Trust boundaries

1. The API rejects non-keyword endpoint and module identifiers before provider
   credentials are resolved or a paid call can begin. Targeted calls also
   validate the country-language pair and known search-engine availability at
   the shared dispatcher boundary.
2. DataForSEO and Google Ads credentials come from server environment
   variables or encrypted database fields. Saved credentials are write-only
   from the browser's point of view. Google Ads authenticates as either an
   OAuth2 refresh token or a service-account key file, both of which are
   exchanged inside the server process for a short-lived bearer token that is
   never sent to the browser; the bearer is cached in process, not in
   PostgreSQL or Redis. A service-account private key is the one credential the
   application does not copy: only the path is stored, and the key is read from
   its file on demand. API access levels belong to the identity's Google Cloud
   project. A developer token is an optional legacy setting and is omitted
   from request headers when empty; it does not determine connection readiness.
3. The encryption key remains in the server environment and is never stored in
   PostgreSQL.
4. Redis supports idempotency and rate limiting. The application has bounded
   in-process fallbacks for local development.
5. Saved keyword reports may contain business-sensitive research. Backups and
   exports should be handled as private data.
6. The development and production server commands bind to loopback. Database
   TLS is an explicit deployment setting because the bundled local database is
   plaintext on loopback while hosted databases should require TLS.

## Main application surfaces

- `src/app/[locale]/(protected)/keyword-pro`: console and saved report routes
- `src/app/api/v1/research`: keyword endpoint and curated module APIs
- `src/lib/research/keyword-pro-boundary.ts`: hard product boundary
- `src/lib/research/keyword-bundle-runner.ts`: guided bundle orchestration
- `src/lib/research/locations-languages.generated.ts`: provider-derived market,
  language, and family-specific Bing compatibility catalogs
- `src/lib/research/endpoint-targeting.generated.ts`: locale fields read by
  each executable provider request
- `src/lib/research/google-ads-research.ts`: adapts Google metrics for the
  shared dashboard and identifies provider/settings for saved reports
- `src/app/[locale]/(protected)/keyword-pro/keyword-planner`: compatibility
  redirect to the common research console with Google Ads selected
- `src/lib/research/clients/google-ads.ts`: Google Ads API client (OAuth token
  exchange plus the two KeywordPlanIdeaService methods)
- `src/components/research-console/results`: tables, charts, and exports
- `src/keyword-pro`: encrypted credential storage
- `src/db/migrations`: versioned, transactional database compatibility bridge
- `src/db/legacy-data.ts`: count-only inventory and explicit private export

## Distribution and compatibility boundary

The distributed endpoint allowlist, executable catalog, metadata, targeting,
browser modes, API routes, and provider dispatcher are Keyword Pro only. The
verification suite checks exact equality between the 332 allowlisted endpoint
identifiers and every executable or visible endpoint artifact.

The first database migration renames private-preview tables, constraints, and
indexes in place. It preserves table object identifiers, rows, JSON payloads,
foreign-key cascades, and encrypted bytes. Fresh installations receive only
canonical Keyword Pro objects. Upgraded databases may retain dormant legacy
credential columns until the owner explicitly exports or deletes them, but the
application schema never reads or rewrites those fields. The compatibility
inventory reports counts only. Its opt-in export copies raw ciphertext and
cached records to a new mode `0600` file outside the repository without
decrypting any value. Export and deletion remain separate owner decisions.
