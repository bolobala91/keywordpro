/*
 * SPDX-License-Identifier: Apache-2.0
 */

import 'server-only';

import { getGoogleAdsCredentials } from '@/lib/get-effective-credentials';
import { UserError } from './errors';
import {
  generateKeywordHistoricalMetrics,
  generateKeywordIdeas,
  type GoogleAdsClientCredentials,
  type KeywordPlanMetrics,
  type KeywordPlanMonthlySearchVolume,
  type KeywordPlanNetwork,
} from './clients/google-ads';
import {
  googleAdsLanguageLabel,
  googleAdsMarketLabel,
  GOOGLE_ADS_MAX_KEYWORDS,
} from './google-ads-targeting';

/**
 * Google Keyword Planner as a research source.
 *
 * This is the second provider in the app and it is deliberately *not* wired
 * into the DataForSEO dispatcher. A keyword endpoint there is one call with one
 * projected row shape; the Keyword Planner is one call with two methods and a
 * row shape of its own, sharing nothing with the DataForSEO projectors beyond
 * the idea of "a keyword with metrics". Adding it to the generated endpoint
 * catalog would mean pretending it is another DataForSEO endpoint.
 *
 * What this module owns:
 *   - credential resolution (Connections tab, then env)
 *   - the two request shapes
 *   - normalization into one row type, including micros -> account currency
 *
 * Ids are constants, not names. `languageConstants/1000` is English in every
 * account; nothing here is inferred from a country name, so a mistyped market
 * fails loudly at Google instead of quietly answering for another one.
 */

export type PlannerMode = 'ideas' | 'historical';

export type PlannerMonthlySearchVolume = {
  year: number;
  month: string;
  searches: number;
};

export type PlannerKeywordRow = {
  keyword: string;
  avgMonthlySearches: number | null;
  /** `LOW`, `MEDIUM`, `HIGH`, or `UNSPECIFIED`. */
  competition: string | null;
  /** 0-100, how many ad slots the query's auctions fill. */
  competitionIndex: number | null;
  /** Top-of-page bid range, in units of the Google Ads account's currency. */
  lowTopOfPageBid: number | null;
  highTopOfPageBid: number | null;
  monthlySearchVolumes: PlannerMonthlySearchVolume[];
};

export type KeywordPlannerRequest = {
  mode: PlannerMode;
  keywords: string[];
  /** Ideas mode only: seed from a landing page instead of, or with, keywords. */
  url?: string | null;
  /** Geo target constant id, e.g. 2840. */
  geo: number;
  /** Language constant id, e.g. 1000. */
  language: number;
  network: KeywordPlanNetwork;
  includeAdultKeywords: boolean;
  /** Maximum rows returned in ideas mode. */
  limit: number;
};

export type KeywordPlannerResult = {
  mode: PlannerMode;
  rows: PlannerKeywordRow[];
  /** How many ideas exist in total, as reported by Google. Ideas mode only. */
  totalSize: number | null;
  /** True when the idea set was larger than the requested limit. */
  truncated: boolean;
  targeting: {
    geo: number;
    geoLabel: string;
    language: number;
    languageLabel: string;
    network: KeywordPlanNetwork;
  };
};

const MICROS_PER_CURRENCY_UNIT = 1_000_000;
export const PLANNER_DEFAULT_LIMIT = 100;
export const PLANNER_MAX_LIMIT = 1000;
/** Google's own ceiling on `pageSize` for generateKeywordIdeas. */
const IDEAS_PAGE_SIZE = 1000;
/** Extra pages allowed beyond the theoretical minimum before giving up. */
const IDEAS_PAGE_GRACE = 2;

export async function runKeywordPlanner(
  request: KeywordPlannerRequest,
  options: { userId?: string; requestId?: string } = {},
): Promise<KeywordPlannerResult> {
  const resolved = await getGoogleAdsCredentials(options.userId);
  const credentials: GoogleAdsClientCredentials = {
    customerId: resolved.customerId,
    developerToken: resolved.developerToken,
    identity: resolved.identity,
    loginCustomerId: resolved.loginCustomerId,
  };
  const targeting = {
    geoTargetConstantIds: [request.geo],
    includeAdultKeywords: request.includeAdultKeywords,
    languageConstantId: request.language,
    network: request.network,
  };

  const keywords = normalizeKeywords(request.keywords);
  const url = request.url?.trim() ?? '';

  if (request.mode === 'ideas') {
    if (keywords.length === 0 && !url) {
      throw new UserError(
        'Enter at least one seed keyword, a landing page URL, or both.',
      );
    }

    const limit = clampLimit(request.limit);
    const collected: PlannerKeywordRow[] = [];
    let nextPageToken: string | null = null;
    let totalSize: number | null = null;

    // Page until the limit is met or Google stops offering a page.
    // `nextPageToken` is the only termination signal Google gives, and a page
    // that returns rows but no token ends the walk. `maxPages` is the belt to
    // that braces: a provider that kept returning a token while returning
    // fewer rows than asked for would otherwise loop forever.
    const maxPages =
      Math.ceil(limit / IDEAS_PAGE_SIZE) + IDEAS_PAGE_GRACE;
    for (let page = 0; page < maxPages && collected.length < limit; page += 1) {
      const response = await generateKeywordIdeas({
        credentials,
        pageSize: Math.min(IDEAS_PAGE_SIZE, limit - collected.length),
        pageToken: nextPageToken ?? undefined,
        requestId: options.requestId,
        seed: buildSeed(keywords, url),
        targeting,
      });

      for (const result of response.results) {
        if (collected.length >= limit) break;
        collected.push(toPlannerRow(result.text, result.metrics));
      }

      totalSize = response.totalSize ?? totalSize;
      nextPageToken = response.nextPageToken;
      if (!nextPageToken || response.results.length === 0) break;
    }

    return {
      mode: 'ideas',
      rows: collected,
      targeting: targetingSummary(request),
      totalSize,
      truncated:
        (totalSize !== null && totalSize > collected.length) ||
        nextPageToken !== null,
    };
  }

  if (keywords.length === 0) {
    throw new UserError('Enter at least one keyword to measure.');
  }

  const response = await generateKeywordHistoricalMetrics({
    credentials,
    keywords,
    requestId: options.requestId,
    targeting,
  });

  const rows = response.results.map((result) =>
    toPlannerRow(result.text, result.metrics),
  );

  // Google answers historical metrics per requested keyword, but it collapses
  // close variants: "running shoes" and "runing shoes" return one row. Keep the
  // rows it returned and say how many were asked for, so a short answer reads
  // as Google's grouping rather than as data that went missing.
  return {
    mode: 'historical',
    rows,
    targeting: targetingSummary(request),
    totalSize: rows.length,
    truncated: false,
  };
}

function targetingSummary(request: KeywordPlannerRequest) {
  return {
    geo: request.geo,
    geoLabel: googleAdsMarketLabel(request.geo),
    language: request.language,
    languageLabel: googleAdsLanguageLabel(request.language),
    network: request.network,
  };
}

function buildSeed(keywords: string[], url: string) {
  if (keywords.length > 0 && url) {
    return { keywords, kind: 'keywords_and_url' as const, url };
  }
  if (url) {
    return { kind: 'url' as const, url };
  }
  return { keywords, kind: 'keywords' as const };
}

function toPlannerRow(
  keyword: string,
  metrics: KeywordPlanMetrics,
): PlannerKeywordRow {
  return {
    avgMonthlySearches: metrics.avgMonthlySearches,
    competition: metrics.competition,
    competitionIndex: metrics.competitionIndex,
    highTopOfPageBid: toAccountCurrency(metrics.highTopOfPageBid),
    keyword,
    lowTopOfPageBid: toAccountCurrency(metrics.lowTopOfPageBid),
    monthlySearchVolumes: sortVolumesDescending(metrics.monthlySearchVolumes),
  };
}

function toAccountCurrency(micros: number | null): number | null {
  if (micros === null) return null;
  return Math.round((micros / MICROS_PER_CURRENCY_UNIT) * 100) / 100;
}

function sortVolumesDescending(
  volumes: KeywordPlanMonthlySearchVolume[],
): PlannerMonthlySearchVolume[] {
  const monthOrder = [
    'JANUARY',
    'FEBRUARY',
    'MARCH',
    'APRIL',
    'MAY',
    'JUNE',
    'JULY',
    'AUGUST',
    'SEPTEMBER',
    'OCTOBER',
    'NOVEMBER',
    'DECEMBER',
  ];
  return [...volumes].sort((a, b) => {
    if (a.year !== b.year) return b.year - a.year;
    return monthOrder.indexOf(b.month) - monthOrder.indexOf(a.month);
  });
}

function normalizeKeywords(keywords: string[]): string[] {
  const seen = new Set<string>();
  const normalized: string[] = [];

  for (const keyword of keywords) {
    const trimmed = keyword.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    normalized.push(trimmed);
  }

  return normalized.slice(0, GOOGLE_ADS_MAX_KEYWORDS);
}

function clampLimit(limit: number): number {
  if (!Number.isFinite(limit) || limit <= 0) return PLANNER_DEFAULT_LIMIT;
  return Math.min(Math.trunc(limit), PLANNER_MAX_LIMIT);
}
