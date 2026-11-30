# Keyword Pro

<p align="center">
  <img src="public/images/logo-keyword-pro.svg" alt="Keyword Pro" width="88" height="88">
</p>

Keyword Pro is a standalone, local keyword research console. It combines a
guided keyword report with an advanced endpoint explorer, saved research
sessions, charts, and exports.

There is no signup, billing layer, or hosted account system. One local user owns
the database and supplies their own DataForSEO credentials.

## Application

The screenshots below were captured from the actual local application using a
deterministic synthetic report. They contain no account data, credentials, or
captured provider results. Live results vary by query, market, language, and
available provider data.

### Research workspace

![Keyword Pro research workspace with report overview, demand trend, and search intent](public/images/screenshots/report-overview.png)

### Opportunity and difficulty

![Keyword Pro opportunity map, difficulty spread, highest-volume keywords, and easiest wins](public/images/screenshots/opportunity-difficulty.png)

### Trends and history

![Keyword Pro interest trends and historical volume, CPC, and competition](public/images/screenshots/trends-history.png)

### Audience and regional demand

![Keyword Pro audience demographics and regional demand](public/images/screenshots/audience-regions.png)

### Search discovery

![Keyword Pro autocomplete, people-also-ask, and related-search findings](public/images/screenshots/query-discovery.png)

### Keyword table

![Keyword Pro keyword table with volume, trends, difficulty, intent, CPC, and competition](public/images/screenshots/keyword-table.png)

### Keyword details

![Keyword Pro expanded keyword details and monthly history](public/images/screenshots/keyword-details.png)

### Connections

![Keyword Pro DataForSEO connection settings](public/images/screenshots/connections.png)

## What it does

- Runs a guided, market-aware report with up to 19 calls covering volume, CPC,
  difficulty, intent, trends, SERP competitors, and related terms.
- Reads the Google Ads Keyword Planner for keyword ideas and historical metrics
  as a separate source, with its own market and language targeting.
- Offers 94 markets and all 46 languages supported by the guided keyword
  report. The picker shows the complete report catalog, prevents invalid
  country-language pairs, and skips unsupported Bing or Amazon calls before
  they can spend money.
- Exposes 332 keyword-oriented DataForSEO endpoint definitions in
  Advanced mode.
- Saves completed reports locally so reopening a report makes no paid API call.
- Expands a seed into a full related-keyword list with search metrics, charts,
  exports and optional saved reports.
- Offers persistent Light, Dark and System appearance from the header theme menu.
- Exports keyword results as PDF, CSV, and JSON.
- Displays the estimated cost before a paid run begins.

Keyword Pro admits keyword endpoints only. Website, Social, and Commerce modes
are not available in the interface or through the run APIs.

## Discover related keywords

Choose **Research mode → Keyword suggestions**, enter a seed keyword, and select
the market and language. Google Ads loads ideas after a 1.5-second typing pause;
**Find keywords** also starts the lookup. DataForSEO runs only when you click
**Find keywords** or press Enter, with the estimated price shown on the button.
Its discovery mode requests up to 100 related keywords instead of running the
full report bundle. Advanced mode remains available for individual endpoints.

Results appear in the shared keyword table and charts, with PDF/CSV/JSON export.
Expand a keyword row to see **Monthly searches** as a chronological bar chart;
hover or tap a month for its exact search count. This also works in saved reports.
Google defaults to 100 ideas; change **More options → Result limit** to request
up to 1,000 when available. **Save report** saves the displayed results without
another provider call. Typing alone does not add reports to the sidebar.
Reopening a saved report restores its source, discovery mode and targeting.
Previews are cached for five minutes; edits or targeting changes cannot display
an older request as the current result.

Use the sun/moon button at the top right to select **Light**, **Dark** or
**System**. The choice persists across reloads and applies to research, saved
reports, settings, charts and notifications.

## Run locally

Requirements: Node.js 24, pnpm 9, OpenSSL, and Podman or Docker.

```bash
cp .env.example .env
openssl rand -base64 32
pnpm install --frozen-lockfile --ignore-workspace
```

Paste the OpenSSL output into `KEYWORD_PRO_ENCRYPTION_KEY` in `.env` before
starting the app. To keep the key outside `.env`, leave that value empty and set
`KEYWORD_PRO_ENCRYPTION_KEY_FILE` to a private file containing the generated
key. For rotation, configure `KEYWORD_PRO_ENCRYPTION_KEYS` with named keys and
select the write key with `KEYWORD_PRO_ENCRYPTION_KEY_ACTIVE`. Then run:

```bash
./dev-up.sh
```

The startup script validates the required settings before starting local
services.

In another terminal, initialize the local database on the first run:

```bash
pnpm --ignore-workspace db:migrate
pnpm --ignore-workspace seed
```

`db:migrate` creates a fresh canonical schema or transactionally upgrades the
legacy private-preview table names without rewriting saved reports or encrypted
credential values. It stops on a mixed or ambiguous schema instead of guessing.

After upgrading a private-preview database, inspect retained compatibility data
without printing record identifiers, cached payloads, or encrypted values:

```bash
pnpm --ignore-workspace legacy:inventory
```

If you choose to preserve that data outside PostgreSQL, create a private
directory outside the repository and provide an explicit new filename:

```bash
mkdir -m 700 ../keyword-pro-private
pnpm --ignore-workspace legacy:export -- \
  --output ../keyword-pro-private/legacy-compatibility.json
```

The export includes all saved sessions and opportunities plus retained legacy
credential ciphertext. It excludes current DataForSEO credentials, never
decrypts values, writes mode `0600`, refuses overwrites, and refuses paths
inside the repository. Treat the resulting file as private. No export or
deletion happens automatically.

Open `http://localhost:3002/keyword-pro`.

Keyword Pro binds to `127.0.0.1` by default. It is a local, single-user tool,
not a hardened hosted or multi-user service. Do not expose it directly to a LAN
or the internet without adding authentication and a deployment-specific
security review.

## Routes

```text
/keyword-pro                        keyword console
/keyword-pro/research/[sessionId]   saved keyword report
/keyword-pro/keyword-planner        Redirect to research with Google Ads selected
/settings/connections               provider credentials
/settings/profile                   local profile
/api/v1/research/run                one keyword endpoint
/api/v1/research/module/run         curated keyword module
/api/health                         database check
```

## Credentials and cost

DataForSEO and Google Ads credentials can be entered under Settings,
Connections or supplied through `.env`. Saved values are encrypted with
AES-256-GCM and are never sent back to the browser in plaintext.

Live DataForSEO calls spend money from the connected DataForSEO account. The
available report sources and estimate vary by country and language. The offline
verification commands do not call a provider and do not spend money.

### Google Keyword Planner

Choose **Source → Google Ads · Keyword Planner** inside `/keyword-pro` to read
the Google Ads API `KeywordPlanIdeaService` and returns Google's own average
monthly searches, competition level, competition index, top-of-page bid range,
and a 12-month volume history. Two modes are exposed: **Keyword suggestions**
expands a seed keyword or landing page URL, and **Historical metrics** measures
a keyword list you already have.

Both providers use the same research console, volume/history charts, sortable
table, CSV/JSON/PDF exports, saved reports and sidebar pins. Google reports keep
their provider, mode, targeting and other options when reopened, without another
API call. Changing provider or Google options saves a new report rather than
replacing the previous one. The old Planner URL redirects to this console.

Metrics keep their original meaning: Google Ads competition measures ad
competition, not SEO difficulty; top-of-page bids are not average CPC. Google
does not supply difficulty, intent, backlinks or SERP rankings, so their charts
are omitted for this source. Saved reports provide research history; this does
not add scheduled rank tracking.

Setup is entered under Settings, Connections or through `.env`. Two values are
always required:

| Setting | Where it comes from |
| --- | --- |
| Google Cloud API access | Enable the Google Ads API in the identity's Cloud project; production accounts need Explorer, Basic, or Standard access |
| Customer ID | The Ads account to query, with or without dashes |
| Manager account ID | Optional; only when reaching the account through a manager |

Then one of two identities:

| Identity | What it needs |
| --- | --- |
| **Service account** (recommended) | A key file path. The service account's `client_email` must also be added as a user inside the Google Ads account (Admin → Access and security), or every call fails with `NOT_ADS_USER`. The key is read from that path and never copied into the database or the repository. |
| OAuth2 refresh token | A client created in the Google **Cloud console** → APIs & Services → Credentials, plus a refresh token issued by a consent flow with the `adwords` scope. Ignored while a service-account key file is set. |

Developer tokens are optional legacy settings. Google sunset them on September
9, 2026; access levels now belong to the Google Cloud project that owns the
OAuth client or service account. Manage access on the project's Google Ads API
Overview page, following [Google's migration guide](https://developers.google.com/google-ads/api/docs/api-policy/developer-token).
The app does not send a developer-token header when the field is empty.

Google Ads API calls are quota-metered rather than billed per request, so this
source shows no cost estimate. The API version is pinned in code (currently
`v26`) and can be overridden with `GOOGLE_ADS_API_VERSION` without a code change.
Bid amounts use the Google Ads account's currency, regardless of the selected
search market; they are not converted to USD.

Keyword Pro is an independent project and is not affiliated with or endorsed
by DataForSEO or Google.

## Community

- [AI Marketing Hub, free community](https://www.skool.com/ai-marketing-hub)
- [AI Marketing Hub Pro](https://www.skool.com/ai-marketing-hub-pro)

## Verify

```bash
pnpm --ignore-workspace run ci
```

The CI suite performs linting, type checking, offline behavioral verification,
and a production build. These checks do not make paid provider calls.

To run the built application locally, use the validated package command:

```bash
pnpm --ignore-workspace start
```

It checks the database TLS decision and encryption-key material before opening
the loopback application port.

## Project documentation

- [Architecture and trust boundaries](docs/ARCHITECTURE.md)
- [Distribution provenance](docs/DISTRIBUTION-PROVENANCE.md)
- [Contributing](CONTRIBUTING.md)
- [Code of conduct](CODE_OF_CONDUCT.md)
- [Support](SUPPORT.md)
- [Governance](GOVERNANCE.md)
- [Security policy](SECURITY.md)
- [Public readiness report](docs/PUBLIC-READINESS-REPORT-2026-08-28.md)
- [Release checklist](docs/RELEASING.md)
- [v1.0.0-rc.1 release notes](docs/releases/v1.0.0-rc.1.md)
- [Future v1.0.0 release draft](docs/releases/v1.0.0.md)
- [Third-party notices](THIRD_PARTY_NOTICES.md)

## License

Keyword Pro is open source under the [Apache License 2.0](LICENSE).

## Release status

The package version is `v1.0.0-rc.1`, the first public release candidate.
Published releases come from immutable annotated tags after the tagged commit
passes GitHub Actions. See the
[GitHub Releases page](https://github.com/AgriciDaniel/keywordpro/releases) for
the latest published build.
