/*
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Targeting constants for the Google Ads Keyword Planner.
 *
 * The Keyword Planner does not take ISO country codes or BCP-47 language tags.
 * It takes *constant ids*: `geoTargetConstants/2840` for the United States,
 * `languageConstants/1000` for English. Those ids are Google's own numbering
 * and cannot be derived from an ISO code, so a table is unavoidable.
 *
 * The ids below are taken from Google's published geo target constant list
 * (https://developers.google.com/google-ads/api/reference/data/geotargets) and
 * language constant list. Only country-level targets are offered: the full list
 * has tens of thousands of cities and regions, and a curated country table is
 * what a keyword planner is actually used with.
 *
 * Both pickers accept a typed id as well as a listed one, so an account that
 * needs a target outside this table is not blocked by it. An unknown id is
 * rejected by Google with an explicit error rather than being silently ignored,
 * which is why a short table is safe here: a wrong picker cannot quietly answer
 * for the wrong market.
 *
 * This module is deliberately free of `server-only` so the picker can import it.
 */

export type GoogleAdsTarget = {
  id: number;
  label: string;
};

export const GOOGLE_ADS_MARKETS: GoogleAdsTarget[] = [
  { id: 2840, label: 'United States' },
  { id: 2124, label: 'Canada' },
  { id: 2036, label: 'Australia' },
  { id: 2554, label: 'New Zealand' },
  { id: 2826, label: 'United Kingdom' },
  { id: 2372, label: 'Ireland' },
  { id: 2276, label: 'Germany' },
  { id: 2250, label: 'France' },
  { id: 2724, label: 'Spain' },
  { id: 2380, label: 'Italy' },
  { id: 2620, label: 'Portugal' },
  { id: 2528, label: 'Netherlands' },
  { id: 2056, label: 'Belgium' },
  { id: 2756, label: 'Switzerland' },
  { id: 2040, label: 'Austria' },
  { id: 2752, label: 'Sweden' },
  { id: 2578, label: 'Norway' },
  { id: 2208, label: 'Denmark' },
  { id: 2246, label: 'Finland' },
  { id: 2616, label: 'Poland' },
  { id: 2203, label: 'Czechia' },
  { id: 2300, label: 'Greece' },
  { id: 2642, label: 'Romania' },
  { id: 2348, label: 'Hungary' },
  { id: 2804, label: 'Ukraine' },
  { id: 2792, label: 'Turkey' },
  { id: 2643, label: 'Russia' },
  { id: 2376, label: 'Israel' },
  { id: 2784, label: 'United Arab Emirates' },
  { id: 2682, label: 'Saudi Arabia' },
  { id: 2818, label: 'Egypt' },
  { id: 2710, label: 'South Africa' },
  { id: 2566, label: 'Nigeria' },
  { id: 2404, label: 'Kenya' },
  { id: 2356, label: 'India' },
  { id: 2586, label: 'Pakistan' },
  { id: 2050, label: 'Bangladesh' },
  { id: 2360, label: 'Indonesia' },
  { id: 2458, label: 'Malaysia' },
  { id: 2702, label: 'Singapore' },
  { id: 2764, label: 'Thailand' },
  { id: 2704, label: 'Vietnam' },
  { id: 2608, label: 'Philippines' },
  { id: 2392, label: 'Japan' },
  { id: 2410, label: 'South Korea' },
  { id: 2156, label: 'China' },
  { id: 2158, label: 'Taiwan' },
  { id: 2076, label: 'Brazil' },
  { id: 2484, label: 'Mexico' },
  { id: 2032, label: 'Argentina' },
  { id: 2152, label: 'Chile' },
  { id: 2170, label: 'Colombia' },
  { id: 2604, label: 'Peru' },
];

export const GOOGLE_ADS_LANGUAGES: GoogleAdsTarget[] = [
  { id: 1000, label: 'English' },
  { id: 1001, label: 'German' },
  { id: 1002, label: 'French' },
  { id: 1003, label: 'Spanish' },
  { id: 1004, label: 'Italian' },
  { id: 1005, label: 'Japanese' },
  { id: 1009, label: 'Danish' },
  { id: 1010, label: 'Dutch' },
  { id: 1011, label: 'Finnish' },
  { id: 1012, label: 'Korean' },
  { id: 1013, label: 'Norwegian' },
  { id: 1014, label: 'Portuguese' },
  { id: 1015, label: 'Swedish' },
  { id: 1017, label: 'Chinese (simplified)' },
  { id: 1018, label: 'Chinese (traditional)' },
  { id: 1019, label: 'Arabic' },
  { id: 1021, label: 'Czech' },
  { id: 1022, label: 'Greek' },
  { id: 1023, label: 'Hindi' },
  { id: 1024, label: 'Hungarian' },
  { id: 1025, label: 'Indonesian' },
  { id: 1027, label: 'Hebrew' },
  { id: 1030, label: 'Polish' },
  { id: 1031, label: 'Russian' },
  { id: 1032, label: 'Romanian' },
  { id: 1036, label: 'Ukrainian' },
  { id: 1037, label: 'Turkish' },
  { id: 1040, label: 'Vietnamese' },
  { id: 1042, label: 'Filipino' },
  { id: 1044, label: 'Thai' },
  { id: 1045, label: 'Bengali' },
  { id: 1046, label: 'Persian' },
  { id: 1047, label: 'Malay' },
];

export const DEFAULT_GOOGLE_ADS_MARKET_ID = 2840;
export const DEFAULT_GOOGLE_ADS_LANGUAGE_ID = 1000;

export type GoogleAdsNetwork = 'GOOGLE_SEARCH' | 'GOOGLE_SEARCH_AND_PARTNERS';

export const GOOGLE_ADS_NETWORK_OPTIONS: Array<{
  value: GoogleAdsNetwork;
  label: string;
}> = [
  { value: 'GOOGLE_SEARCH', label: 'Google search' },
  {
    value: 'GOOGLE_SEARCH_AND_PARTNERS',
    label: 'Google search and partners',
  },
];

export const GOOGLE_ADS_KEYWORD_SEPARATOR = ',';

/** The most keywords one historical-metrics request accepts from this UI. */
export const GOOGLE_ADS_MAX_KEYWORDS = 100;

export function googleAdsMarketLabel(id: number): string {
  return (
    GOOGLE_ADS_MARKETS.find((market) => market.id === id)?.label ??
    `Geo target ${id}`
  );
}

export function googleAdsLanguageLabel(id: number): string {
  return (
    GOOGLE_ADS_LANGUAGES.find((language) => language.id === id)?.label ??
    `Language ${id}`
  );
}

/**
 * Split the textarea contents into keywords.
 *
 * Accepts commas and newlines, because both are what people paste. Blank
 * entries and case-insensitive duplicates are dropped rather than sent: the
 * Keyword Planner returns one row per distinct keyword, so a duplicate would
 * come back as a row the user did not ask for twice.
 */
export function parseKeywordList(input: string, maxKeywords = GOOGLE_ADS_MAX_KEYWORDS): string[] {
  const seen = new Set<string>();
  const keywords: string[] = [];

  for (const part of input.split(/[\n,]+/)) {
    const keyword = part.trim();
    if (!keyword) continue;
    const key = keyword.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    keywords.push(keyword);
  }

  return keywords.slice(0, maxKeywords);
}
