/** Offline discovery contracts. Synthetic inputs only; no provider calls. */
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import { KeywordSuggestions } from '@/components/research-console/keyword-suggestions';
import { DEFAULT_RESEARCH_FILTERS, type ResearchRunResult } from '@/lib/research/console-types';
import { DEFAULT_GOOGLE_ADS_OPTIONS } from '@/lib/research/google-ads-research';
import { createSuggestionCache, suggestionInputIssue, suggestionKey, SUGGESTION_ENDPOINT, SUGGESTION_TTL_MS, type SuggestionRequest } from '@/lib/research/keyword-suggestions';
import { getEndpointByType } from '@/lib/research/endpoint-catalog';
import { estimateBatchCents } from '@/lib/research/cost-table';

const request: SuggestionRequest = { provider: 'google_ads', seed: 'sample seed', filters: DEFAULT_RESEARCH_FILTERS, googleAds: DEFAULT_GOOGLE_ADS_OPTIONS };
const result: ResearchRunResult = { type: 'google_ads.ideas', label: 'Sample related keywords', error: null,
  response: { ok: true, data: { type: 'google_ads.ideas', count: 2, results: [
    { keyword: 'sample alpha', search_volume: 150, competition_index: 12, monthly_searches: [{ year: 2026, month: 1, search_volume: 150 }] },
    { keyword: 'sample beta', search_volume: null, competition_index: null, monthly_searches: [] },
  ] } },
};
let passed = 0;
function check(name: string, test: () => void) { test(); passed++; console.log(`PASS ${name}`); }
check('Google accepts seeds and a URL-only seed; rejects invalid limits and targeting', () => {
  assert.equal(suggestionInputIssue(request), null);
  assert.equal(suggestionInputIssue({ ...request, seed: '', googleAds: { ...request.googleAds, url: 'https://example.com' } }), null);
  for (const googleAds of [{ ...request.googleAds, limit: 0 }, { ...request.googleAds, geo: 0 }, { ...request.googleAds, url: 'invalid' }]) assert.ok(suggestionInputIssue({ ...request, googleAds }));
  assert.ok(suggestionInputIssue({ ...request, seed: 'x'.repeat(201) }));
  assert.ok(suggestionInputIssue({ ...request, seed: Array.from({ length: 101 }, (_, i) => `seed ${i}`).join(',') }));
});
check('DataForSEO takes one seed, with supported targeting', () => {
  const dfs = { ...request, provider: 'dataforseo' as const };
  assert.equal(suggestionInputIssue(dfs), null);
  for (const seed of ['', 'a,b', 'a\nb', 'https://example.com', 'x'.repeat(201)]) assert.ok(suggestionInputIssue({ ...dfs, seed }));
  assert.ok(suggestionInputIssue({ ...dfs, filters: { location: 'INVALID', language: 'en' } }));
});
check('Cache identity normalizes seed but distinguishes every effective Google setting', () => {
  const key = suggestionKey(request);
  assert.equal(suggestionKey({ ...request, seed: ' SAMPLE SEED ' }), key);
  assert.equal(suggestionKey({ ...request, filters: { location: 'VN', language: 'vi' } }), key);
  for (const patch of [{ geo: 2704 }, { language: 1040 }, { network: 'GOOGLE_SEARCH_AND_PARTNERS' as const }, { includeAdultKeywords: true }, { limit: 50 }, { url: 'https://example.com' }]) {
    assert.notEqual(suggestionKey({ ...request, googleAds: { ...request.googleAds, ...patch } }), key);
  }
});
check('DataForSEO cache uses its locale, and isolates provider results', () => {
  const dfs = { ...request, provider: 'dataforseo' as const };
  assert.notEqual(suggestionKey(dfs), suggestionKey(request));
  assert.notEqual(suggestionKey({ ...dfs, filters: { location: 'VN', language: 'vi' } }), suggestionKey(dfs));
  assert.equal(suggestionKey({ ...dfs, googleAds: { ...dfs.googleAds, geo: 2704 } }), suggestionKey(dfs));
});
check('Preview cache preserves full metric envelopes and protects them from mutation', () => {
  const cache = createSuggestionCache(); cache.set('seed', result, 0);
  const copy = cache.get('seed', 1); assert.deepEqual(copy, result);
  assert.ok(copy); copy.label = 'changed';
  assert.equal(cache.get('seed', 2)?.label, result.label);
  assert.equal(cache.get('seed', SUGGESTION_TTL_MS), undefined);
});
check('Preview cache is bounded and refreshes expiration on replacement', () => {
  const cache = createSuggestionCache();
  for (let i = 0; i < 11; i++) cache.set(String(i), result, 0);
  assert.equal(cache.get('0', 1), undefined); assert.ok(cache.get('1', 1));
  cache.set('1', result, SUGGESTION_TTL_MS - 1);
  assert.ok(cache.get('1', SUGGESTION_TTL_MS));
});
check('Paid discovery uses a metric endpoint and advertises a nonzero estimate', () => {
  const endpoint = getEndpointByType(SUGGESTION_ENDPOINT);
  assert.ok(endpoint && !endpoint.stub);
  assert.ok(estimateBatchCents([SUGGESTION_ENDPOINT], getEndpointByType) > 0);
  assert.notEqual(SUGGESTION_ENDPOINT, 'serp.google.autocomplete.live');
});
const base = { open: true, result, issue: null, loading: false, error: null, dismiss() {}, inputChanged() {}, show() {} };
check('Discovery renders the shared keyword table, metrics, charts and exports', () => {
  const html = renderToStaticMarkup(<KeywordSuggestions suggestions={base} onSave={() => {}} />);
  for (const text of ['sample alpha', 'sample beta', 'Save report', 'CSV', 'PDF', '150']) assert.ok(html.includes(text), text);
  assert.ok(!html.includes('role="listbox"'));
});
check('Loading, errors and a closed preview never render a stale keyword list', () => {
  assert.equal(renderToStaticMarkup(<KeywordSuggestions suggestions={{ ...base, open: false }} onSave={() => {}} />), '');
  const loading = renderToStaticMarkup(<KeywordSuggestions suggestions={{ ...base, result: null, loading: true }} onSave={() => {}} />);
  assert.ok(loading.includes('Finding related keywords')); assert.ok(!loading.includes('sample alpha'));
  const error = renderToStaticMarkup(<KeywordSuggestions suggestions={{ ...base, result: null, error: 'Access denied' }} onSave={() => {}} />);
  assert.ok(error.includes('Access denied')); assert.ok(!error.includes('Save report'));
});
console.log(`${passed} discovery checks passed.`);
