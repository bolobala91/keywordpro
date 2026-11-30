import type { KeywordPlannerRequest, KeywordPlannerResult } from './google-keyword-planner';
import type { ResearchProvider } from './console-types';
import { parseKeywordList } from './google-ads-targeting';

export type GoogleAdsResearchOptions = Omit<KeywordPlannerRequest, 'keywords'>;

export const DEFAULT_GOOGLE_ADS_OPTIONS: GoogleAdsResearchOptions = {
  mode: 'ideas', geo: 2840, language: 1000, network: 'GOOGLE_SEARCH',
  includeAdultKeywords: false, limit: 100, url: '',
};

const MONTHS = [
  'JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE',
  'JULY', 'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER',
];

/** Different providers/settings must never replace the open saved report. */
export function researchSourceIdentity(provider: ResearchProvider, options: GoogleAdsResearchOptions): string {
  return provider === 'google_ads'
    ? JSON.stringify([provider, options.mode, options.geo, options.language,
        options.network, options.includeAdultKeywords,
        options.mode === 'ideas' ? options.limit : null,
        options.mode === 'ideas' ? options.url?.trim() || null : null])
    : provider;
}

export function googleAdsInputIssue(input: string, options: GoogleAdsResearchOptions): string | null {
  const keywords = parseKeywordList(input, Number.POSITIVE_INFINITY);
  if (keywords.some((keyword) => keyword.length > 200)) return 'Keep each keyword under 201 characters.';
  if (keywords.length > 100) return 'Enter at most 100 keywords.';
  if (!keywords.length && (options.mode === 'historical' || !options.url?.trim())) {
    return options.mode === 'ideas' ? 'Enter a keyword or landing page URL.' : 'Enter at least one keyword.';
  }
  if (!Number.isInteger(options.geo) || options.geo <= 0 || !Number.isInteger(options.language) || options.language <= 0) {
    return 'Choose a valid country and language target.';
  }
  if (options.mode === 'ideas' && (!Number.isInteger(options.limit) || options.limit < 1 || options.limit > 1000)) return 'Choose a result limit from 1 to 1,000.';
  if (options.mode === 'ideas' && options.url?.trim()) {
    try {
      const url = new URL(options.url.trim());
      if (!['http:', 'https:'].includes(url.protocol) || options.url.trim().length > 2048) throw new Error();
    } catch { return 'Enter a full http:// or https:// landing page URL.'; }
  }
  return null;
}

/** Adapt metrics to the existing dashboard; Ads competition is not SEO difficulty. */
export function googleAdsResearchResult(result: KeywordPlannerResult, seed: string) {
  const type = `google_ads.${result.mode}`;
  const rows = result.rows.map((row) => {
    const monthly = row.monthlySearchVolumes.flatMap((point) => {
      const month = MONTHS.indexOf(point.month) + 1;
      return month && Number.isInteger(point.year) && point.year > 0 && Number.isFinite(point.searches)
        ? [{ year: point.year, month, search_volume: point.searches }]
        : [];
    }).sort((a, b) => a.year - b.year || a.month - b.month);
    const last = monthly.at(-1);
    const previous = monthly.at(-2);
    const consecutive = last && previous && (last.year * 12 + last.month) - (previous.year * 12 + previous.month) === 1;
    return {
      keyword: row.keyword,
      search_volume: row.avgMonthlySearches,
      monthly_searches: monthly,
      monthly_trend: consecutive && previous.search_volume > 0
        ? ((last.search_volume - previous.search_volume) / previous.search_volume) * 100 : null,
      competition_index: row.competitionIndex,
      competition_level: row.competition,
      low_top_of_page_bid: row.lowTopOfPageBid,
      high_top_of_page_bid: row.highTopOfPageBid,
      bid_currency: 'account currency',
      source: 'Google Ads',
    };
  });
  return {
    type,
    label: `Google Ads: ${seed}`,
    error: null,
    response: {
      ok: true,
      data: {
        success: true, type, count: rows.length, results: rows,
        meta: { provider: 'google_ads', seed, mode: result.mode, targeting: result.targeting,
          totalSize: result.totalSize, truncated: result.truncated },
      },
    },
  };
}
