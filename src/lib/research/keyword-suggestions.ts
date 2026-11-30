import type { ResearchFilters, ResearchProvider, ResearchRunResult } from './console-types';
import { googleAdsInputIssue, type GoogleAdsResearchOptions } from './google-ads-research';
import { parseKeywordList } from './google-ads-targeting';
import { endpointTargetingCompatibility } from './locations-languages';

export const SUGGESTION_ENDPOINT = 'labs.google.related_keywords.live';
export const SUGGESTION_LIMIT = 100;
export const SUGGESTION_TTL_MS = 5 * 60_000;

export type SuggestionRequest = {
  provider: ResearchProvider;
  seed: string;
  filters: Pick<ResearchFilters, 'location' | 'language'>;
  googleAds: GoogleAdsResearchOptions;
};

export function suggestionInputIssue(request: SuggestionRequest): string | null {
  if (request.provider === 'google_ads') return googleAdsInputIssue(request.seed, { ...request.googleAds, mode: 'ideas' });
  const seed = request.seed.trim();
  if (!seed) return 'Enter a seed keyword to discover related keywords.';
  if (seed.length > 200 || /[,\n]/.test(seed) || /^https?:\/\//i.test(seed)) return 'Enter one seed keyword, up to 200 characters.';
  const targeting = endpointTargetingCompatibility({ type: SUGGESTION_ENDPOINT, required: ['country', 'language'], optional: [] }, request.filters.location, request.filters.language);
  return targeting.supported ? null : targeting.reason;
}

/** All settings that affect the returned list belong in the cache identity. */
export function suggestionKey({ provider, seed, filters, googleAds }: SuggestionRequest): string {
  return JSON.stringify([provider, parseKeywordList(seed).map((keyword) => keyword.toLowerCase()), ...(provider === 'google_ads'
    ? [googleAds.geo, googleAds.language, googleAds.network, googleAds.includeAdultKeywords, googleAds.limit, googleAds.url?.trim() || null]
    : [filters.location, filters.language])]);
}

/** Bounded, short-lived report previews; no credentials or automatic saves. */
export function createSuggestionCache() {
  const entries = new Map<string, { expires: number; result: ResearchRunResult }>();
  return {
    get(key: string, now = Date.now()): ResearchRunResult | undefined {
      const entry = entries.get(key);
      if (!entry) return undefined;
      if (entry.expires <= now) { entries.delete(key); return undefined; }
      return structuredClone(entry.result);
    },
    set(key: string, result: ResearchRunResult, now = Date.now()) {
      entries.delete(key);
      entries.set(key, { result: structuredClone(result), expires: now + SUGGESTION_TTL_MS });
      while (entries.size > 10) entries.delete(entries.keys().next().value as string);
    },
  };
}
