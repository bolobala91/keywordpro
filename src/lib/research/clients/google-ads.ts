/*
 * SPDX-License-Identifier: Apache-2.0
 */

import 'server-only';

import { logger as appLogger } from '@/lib/logger';
import { GoogleAdsError } from '../google-ads-error';
import { buildServiceAccountAssertion } from '../google-ads-service-account';
import { TransientError } from '../errors';

/**
 * Google Ads API client, scoped to the Keyword Planner.
 *
 * Keyword Planner data is served by `KeywordPlanIdeaService`, a JSON/REST
 * successor to the old AdWords targeting idea service:
 *
 *   POST {host}/v26/customers/{customerId}:generateKeywordIdeas
 *   POST {host}/v26/customers/{customerId}:generateKeywordHistoricalMetrics
 *
 * Two things make this materially different from the DataForSEO client next to
 * it, and both are handled here rather than leaking into callers:
 *
 * 1. Requests use a short-lived OAuth2 bearer minted from a service-account
 *    assertion or refresh token. API access belongs to that identity's Google
 *    Cloud project. Developer tokens were sunset on September 9, 2026 and are
 *    optional. The bearer is cached in process for its lifetime.
 *
 * 2. int64 fields (`avgMonthlySearches`, the micros bid ranges, `totalSize`)
 *    arrive as JSON *strings* to survive JavaScript's 53-bit float. They are
 *    parsed to numbers on the way out, because every consumer of these rows
 *    sorts, charts or averages them.
 *
 * The API version is pinned rather than floated. Google sunsets Ads API
 * versions roughly a year after release; v26 is current and v25 stays supported
 * into 2027. `GOOGLE_ADS_API_VERSION` overrides the pin without a code change.
 */

const GOOGLE_ADS_HOST = 'https://googleads.googleapis.com';
const GOOGLE_OAUTH_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const DEFAULT_API_VERSION = 'v26';
const DEFAULT_TIMEOUT_MS = 60_000;

/**
 * Refresh the bearer this long before it actually expires. A token that dies
 * mid-request turns a working run into a retry, and the exchange is one HTTP
 * round trip against a service that answers in tens of milliseconds.
 */
const ACCESS_TOKEN_SAFETY_MS = 60_000;

/**
 * The Ads API accepts two kinds of caller identity and nothing else.
 *
 * `oauth` is a real user who consented once, represented by a refresh token
 * exchanged for a bearer. `service_account` is an app-owned account whose email
 * was added as a user inside the Ads account; it signs a JWT instead of holding
 * a refresh token. Which one is configured is decided once, upstream, and the
 * shape here says so rather than leaving four mutually-exclusive fields to be
 * guessed at.
 */
export type GoogleAdsOAuthIdentity = {
  kind: 'oauth';
  clientId: string;
  clientSecret: string;
  refreshToken: string;
};

export type GoogleAdsServiceAccountIdentity = {
  kind: 'service_account';
  serviceAccount: {
    clientEmail: string;
    privateKey: string;
    privateKeyId: string | null;
    fingerprint: string;
    tokenUri: string;
  };
};

export type GoogleAdsIdentity =
  | GoogleAdsOAuthIdentity
  | GoogleAdsServiceAccountIdentity;

export type GoogleAdsClientCredentials = {
  identity: GoogleAdsIdentity;
  /** Optional legacy setting; access is controlled by the Cloud project. */
  developerToken?: string;
  /** The Ads account whose Keyword Planner data is requested, digits only. */
  customerId: string;
  /** The manager account the call is made through, digits only, if any. */
  loginCustomerId?: string | null;
};

// The error type lives beside the client, not inside it, so the
// service-account helper can throw it without creating an import cycle.
export { GoogleAdsError } from '../google-ads-error';
export type { GoogleAdsErrorDetails } from '../google-ads-error';

export type GoogleAdsLogEvent = {
  provider: 'google_ads';
  operation: string;
  ok: boolean;
  duration_ms: number;
  http_status?: number;
  google_status?: string;
  error_class?: string;
  request_id?: string;
  customer_id: string;
};

export type GoogleAdsClientOptions = {
  credentials: GoogleAdsClientCredentials;
  requestId?: string;
  timeoutMs?: number;
  logger?: (event: GoogleAdsLogEvent) => void;
  fetchImpl?: typeof fetch;
};

export type KeywordPlanNetwork =
  | 'GOOGLE_SEARCH'
  | 'GOOGLE_SEARCH_AND_PARTNERS';

export type KeywordPlanTargeting = {
  /** e.g. 1000 for English. Sent as `languageConstants/1000`. */
  languageConstantId: number;
  /** e.g. 2840 for the United States. Sent as `geoTargetConstants/2840`. */
  geoTargetConstantIds: number[];
  network?: KeywordPlanNetwork;
  includeAdultKeywords?: boolean;
};

export type KeywordPlanMonthlySearchVolume = {
  year: number;
  /** `JANUARY` … `DECEMBER`, as the API spells them. */
  month: string;
  searches: number;
};

export type KeywordPlanMetrics = {
  avgMonthlySearches: number | null;
  competition: string | null;
  competitionIndex: number | null;
  lowTopOfPageBid: number | null;
  highTopOfPageBid: number | null;
  monthlySearchVolumes: KeywordPlanMonthlySearchVolume[];
};

export type KeywordIdeaResult = {
  text: string;
  closeVariants: string[];
  metrics: KeywordPlanMetrics;
};

export type KeywordHistoricalMetricsResult = {
  text: string;
  closeVariants: string[];
  metrics: KeywordPlanMetrics;
};

export type KeywordSeed =
  | { kind: 'keywords'; keywords: string[] }
  | { kind: 'url'; url: string }
  | { kind: 'keywords_and_url'; keywords: string[]; url: string };

export type GenerateKeywordIdeasOptions = GoogleAdsClientOptions & {
  seed: KeywordSeed;
  targeting: KeywordPlanTargeting;
  pageSize?: number;
  pageToken?: string;
};

export type GenerateKeywordIdeasResponse = {
  results: KeywordIdeaResult[];
  totalSize: number | null;
  nextPageToken: string | null;
};

export type GenerateKeywordHistoricalMetricsOptions = GoogleAdsClientOptions & {
  keywords: string[];
  targeting: KeywordPlanTargeting;
};

export type GenerateKeywordHistoricalMetricsResponse = {
  results: KeywordHistoricalMetricsResult[];
};

function apiVersion(): string {
  const configured = process.env.GOOGLE_ADS_API_VERSION?.trim();
  return configured || DEFAULT_API_VERSION;
}

/**
 * Access-token cache.
 *
 * Keyed by the OAuth client and the refresh token that produced the bearer, so
 * rotating either invalidates the entry naturally. Never keyed by developer
 * token or customer id: those do not affect a bearer's validity.
 */
const accessTokenCache = new Map<
  string,
  { token: string; expiresAt: number }
>();

export function clearGoogleAdsAccessTokenCache(): void {
  accessTokenCache.clear();
}

export function googleAdsAccessTokenCacheSize(): number {
  return accessTokenCache.size;
}

/**
 * Get a bearer for whichever identity is configured, reusing a live one when
 * possible.
 *
 * Google returns `expires_in` in seconds; `expiresAt` is stored as an absolute
 * epoch millisecond value with the safety margin already subtracted, so the
 * check on the hot path is one comparison.
 */
export async function getGoogleAdsAccessToken(
  credentials: GoogleAdsIdentity,
  options: {
    fetchImpl?: typeof fetch;
    timeoutMs?: number;
  } = {},
): Promise<string> {
  const cacheKey = identityCacheKey(credentials);
  const cached = accessTokenCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.token;
  }

  const token = await mintAccessToken(credentials, options);
  const expiresAt = Date.now() + token.expiresInSeconds * 1000 - ACCESS_TOKEN_SAFETY_MS;
  accessTokenCache.set(cacheKey, { expiresAt, token: token.accessToken });
  return token.accessToken;
}

/**
 * Keyed by what actually distinguishes one bearer from another: the OAuth
 * client plus its refresh token, or the service account's key material. Keying
 * on `client_email` alone would serve a stale bearer after a key rotation.
 */
function identityCacheKey(identity: GoogleAdsIdentity): string {
  if (identity.kind === 'service_account') {
    return `sa:${identity.serviceAccount.clientEmail}:${identity.serviceAccount.fingerprint}`;
  }
  return `oauth:${identity.clientId}:${identity.refreshToken}`;
}

async function mintAccessToken(
  identity: GoogleAdsIdentity,
  options: { fetchImpl?: typeof fetch; timeoutMs?: number },
): Promise<{ accessToken: string; expiresInSeconds: number }> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  const request =
    identity.kind === 'service_account'
      ? {
          body: new URLSearchParams({
            assertion: buildServiceAccountAssertion(identity.serviceAccount),
            grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
          }),
          url: identity.serviceAccount.tokenUri,
        }
      : {
          body: new URLSearchParams({
            client_id: identity.clientId,
            client_secret: identity.clientSecret,
            grant_type: 'refresh_token',
            refresh_token: identity.refreshToken,
          }),
          url: GOOGLE_OAUTH_TOKEN_URL,
        };

  let response: Response;
  try {
    response = await fetchWithTimeout(
      request.url,
      {
        body: request.body.toString(),
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        method: 'POST',
      },
      timeoutMs,
      fetchImpl,
    );
  } catch (caught) {
    throw asTransientIfAborted(caught, 'Google OAuth token exchange');
  }

  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    // A 400 here names the actual problem in `error_description`:
    // `invalid_grant` versus `unauthorized_client` is the whole diagnosis, and
    // for a service account it says whether the signature or the account is at
    // fault. Repeat it rather than replacing it with "authorization failed".
    throw new GoogleAdsError(
      `Google OAuth token exchange failed (${response.status}): ${summarize(detail)}`,
      { httpStatus: response.status },
    );
  }

  const payload = (await response.json().catch(() => null)) as {
    access_token?: unknown;
    expires_in?: unknown;
  } | null;
  const token = typeof payload?.access_token === 'string' ? payload.access_token : '';
  if (!token) {
    throw new GoogleAdsError(
      'Google OAuth token exchange returned no access_token.',
      { httpStatus: response.status },
    );
  }

  return {
    accessToken: token,
    expiresInSeconds:
      typeof payload?.expires_in === 'number' && Number.isFinite(payload.expires_in)
        ? payload.expires_in
        : 3600,
  };
}

export async function generateKeywordIdeas(
  options: GenerateKeywordIdeasOptions,
): Promise<GenerateKeywordIdeasResponse> {
  const payload: Record<string, unknown> = {
    ...targetingPayload(options.targeting),
    ...seedPayload(options.seed),
  };
  if (typeof options.pageSize === 'number' && options.pageSize > 0) {
    payload.pageSize = Math.min(Math.trunc(options.pageSize), 10_000);
  }
  if (options.pageToken) {
    payload.pageToken = options.pageToken;
  }

  const body = await callKeywordPlanIdeaService(options, {
    method: 'generateKeywordIdeas',
    payload,
  });

  const results = readArray(body, 'results')
    .map((entry) => {
      const record = asRecord(entry);
      if (!record) return null;
      const text = readString(record.text);
      if (!text) return null;
      return {
        closeVariants: readStringArray(record.closeVariants),
        metrics: readMetrics(record.keywordIdeaMetrics),
        text,
      } satisfies KeywordIdeaResult;
    })
    .filter((entry): entry is KeywordIdeaResult => entry !== null);

  return {
    nextPageToken: readString(body?.nextPageToken) || null,
    results,
    totalSize: readInt(body?.totalSize),
  };
}

export async function generateKeywordHistoricalMetrics(
  options: GenerateKeywordHistoricalMetricsOptions,
): Promise<GenerateKeywordHistoricalMetricsResponse> {
  const keywords = options.keywords
    .map((keyword) => keyword.trim())
    .filter(Boolean);
  if (keywords.length === 0) {
    throw new GoogleAdsError(
      'generateKeywordHistoricalMetrics needs at least one keyword.',
    );
  }

  const body = await callKeywordPlanIdeaService(options, {
    method: 'generateKeywordHistoricalMetrics',
    payload: {
      ...targetingPayload(options.targeting),
      keywords,
    },
  });

  const results = readArray(body, 'results')
    .map((entry) => {
      const record = asRecord(entry);
      if (!record) return null;
      const text = readString(record.text);
      if (!text) return null;
      return {
        closeVariants: readStringArray(record.closeVariants),
        metrics: readMetrics(record.keywordMetrics),
        text,
      } satisfies KeywordHistoricalMetricsResult;
    })
    .filter((entry): entry is KeywordHistoricalMetricsResult => entry !== null);

  return { results };
}

function targetingPayload(targeting: KeywordPlanTargeting): Record<string, unknown> {
  if (targeting.geoTargetConstantIds.length === 0) {
    throw new GoogleAdsError(
      'Keyword Planner needs at least one geo target constant.',
    );
  }

  return {
    geoTargetConstants: targeting.geoTargetConstantIds.map(
      (id) => `geoTargetConstants/${id}`,
    ),
    includeAdultKeywords: targeting.includeAdultKeywords ?? false,
    keywordPlanNetwork: targeting.network ?? 'GOOGLE_SEARCH',
    language: `languageConstants/${targeting.languageConstantId}`,
  };
}

function seedPayload(seed: KeywordSeed): Record<string, unknown> {
  switch (seed.kind) {
    case 'keywords':
      return { keywordSeed: { keywords: seed.keywords } };
    case 'url':
      return { urlSeed: { url: seed.url } };
    case 'keywords_and_url':
      return {
        keywordAndUrlSeed: { keywords: seed.keywords, url: seed.url },
      };
  }
}

async function callKeywordPlanIdeaService(
  options: GoogleAdsClientOptions,
  request: { method: string; payload: Record<string, unknown> },
): Promise<Record<string, unknown>> {
  const startedAt = Date.now();
  const fetchImpl = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const customerId = normalizeCustomerId(options.credentials.customerId);

  if (!customerId) {
    throw new GoogleAdsError(
      'Google Ads customer id is required. Set it in Settings → Connections.',
    );
  }

  const url = `${GOOGLE_ADS_HOST}/${apiVersion()}/customers/${customerId}:${request.method}`;

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  const developerToken = options.credentials.developerToken?.trim();
  if (developerToken) headers['developer-token'] = developerToken;
  // Only sent when a manager account is configured. Sending an empty
  // `login-customer-id` is rejected, and sending a wrong one raises a
  // PERMISSION_DENIED even when the OAuth identity is valid.
  const loginCustomerId = options.credentials.loginCustomerId
    ? normalizeCustomerId(options.credentials.loginCustomerId)
    : '';
  if (loginCustomerId) {
    headers['login-customer-id'] = loginCustomerId;
  }

  let response: Response;
  try {
    const accessToken = await getGoogleAdsAccessToken(
      options.credentials.identity,
      { fetchImpl, timeoutMs },
    );
    response = await fetchWithTimeout(
      url,
      {
        body: JSON.stringify(request.payload),
        headers: { ...headers, Authorization: `Bearer ${accessToken}` },
        method: 'POST',
      },
      timeoutMs,
      fetchImpl,
    );
  } catch (caught) {
    const error = asTransientIfAborted(caught, request.method);
    emitProviderEvent(options, {
      customer_id: customerId,
      duration_ms: Date.now() - startedAt,
      error_class: error instanceof Error ? error.name : 'UnknownError',
      ok: false,
      operation: request.method,
      provider: 'google_ads',
      request_id: options.requestId,
    });
    throw error;
  }

  const durationMs = Date.now() - startedAt;
  const rawBody = await response.text().catch(() => '');

  if (!response.ok) {
    const parsed = safeParse(rawBody);
    const googleError = asRecord(asRecord(parsed)?.error);
    const googleStatus = readString(googleError?.status);
    const googleRequestId =
      response.headers.get('request-id')?.trim() ||
      readString(asRecord(parsed)?.['request-id']) ||
      '';

    const error = new GoogleAdsError(
      `Google Ads ${request.method} failed (${response.status}${googleStatus ? ` ${googleStatus}` : ''}): ${summarize(googleError?.message ?? rawBody)}`,
      {
        googleRequestId,
        googleStatus,
        httpStatus: response.status,
      },
    );
    emitProviderEvent(options, {
      customer_id: customerId,
      duration_ms: durationMs,
      error_class: 'GoogleAdsError',
      google_status: googleStatus || undefined,
      http_status: response.status,
      ok: false,
      operation: request.method,
      provider: 'google_ads',
      request_id: options.requestId,
    });
    throw error;
  }

  const parsed = safeParse(rawBody);
  const body = asRecord(parsed);
  if (!body) {
    const error = new GoogleAdsError(
      `Google Ads ${request.method} returned a non-JSON body.`,
      { httpStatus: response.status },
    );
    emitProviderEvent(options, {
      customer_id: customerId,
      duration_ms: durationMs,
      error_class: 'GoogleAdsError',
      http_status: response.status,
      ok: false,
      operation: request.method,
      provider: 'google_ads',
      request_id: options.requestId,
    });
    throw error;
  }

  emitProviderEvent(options, {
    customer_id: customerId,
    duration_ms: durationMs,
    http_status: response.status,
    ok: true,
    operation: request.method,
    provider: 'google_ads',
    request_id: options.requestId,
  });

  return body;
}

function readMetrics(value: unknown): KeywordPlanMetrics {
  const record = asRecord(value);
  return {
    avgMonthlySearches: readInt(record?.avgMonthlySearches),
    competition: readString(record?.competition) || null,
    competitionIndex: readInt(record?.competitionIndex),
    highTopOfPageBid: readInt(record?.highTopOfPageBidMicros),
    lowTopOfPageBid: readInt(record?.lowTopOfPageBidMicros),
    monthlySearchVolumes: readArray(record, 'monthlySearchVolumes').flatMap(
      (entry) => {
        const volume = asRecord(entry);
        if (!volume) return [];
        const year = readInt(volume.year);
        const month = readString(volume.month);
        if (year === null || !month) return [];
        return [
          { month, searches: readInt(volume.monthlySearches) ?? 0, year },
        ];
      },
    ),
  };
}

function normalizeCustomerId(value: string): string {
  return value.replace(/[^0-9]/g, '');
}

/**
 * int64 fields arrive as strings. A missing field and a zero both mean "no
 * data reported", and the Keyword Planner genuinely returns zero searches for
 * real queries, so both become `null` only when absent.
 */
function readInt(value: unknown): number | null {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value !== 'string' || !value.trim()) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function readString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function readStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((entry): entry is string => typeof entry === 'string');
}

function readArray(
  record: Record<string, unknown> | null | undefined,
  key: string,
): unknown[] {
  const value = record?.[key];
  return Array.isArray(value) ? value : [];
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function safeParse(text: string): unknown {
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** Keep provider words intact but bounded, so one blob cannot flood a log. */
function summarize(value: unknown): string {
  const text = typeof value === 'string' ? value : String(value ?? '');
  return text.replace(/\s+/g, ' ').trim().slice(0, 300) || 'no detail';
}

function asTransientIfAborted(caught: unknown, operation: string): unknown {
  if (caught instanceof Error && caught.name === 'AbortError') {
    return new TransientError(
      `Google Ads did not answer ${operation} within the client timeout`,
    );
  }
  return caught;
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
  fetchImpl: typeof fetch,
): Promise<Response> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await fetchImpl(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timeout);
  }
}

function emitProviderEvent(
  options: GoogleAdsClientOptions,
  event: GoogleAdsLogEvent,
): void {
  options.logger?.(event);
  appLogger.info('Keyword Planner provider call', {
    customer_id: event.customer_id,
    duration_ms: event.duration_ms,
    error_class: event.error_class,
    event: 'research.provider.call',
    google_status: event.google_status,
    http_status: event.http_status,
    operation: event.operation,
    provider: event.provider,
    requestId: event.request_id,
    success: event.ok,
  });
}
