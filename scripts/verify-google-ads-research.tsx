/**
 * Offline regression checks for Google Ads in the shared research console.
 * All sample inputs below are deterministic test data; no provider requests,
 * credentials, saved sessions, or production data are read or written.
 *
 * pnpm exec tsx --tsconfig tsconfig.json scripts/verify-google-ads-research.tsx
 */
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';

import { ResultPanel } from '@/components/research-console/results/ResultPanel';
import { computeKeywordAnalytics, hasKeywordShape } from '@/components/research-console/results/charts/analytics';
import { DIFFICULTY_COLORS, intentColor } from '@/components/research-console/results/charts/palette';
import { resolveKeywordColumns } from '@/components/research-console/results/keyword-columns';
import { safeStringify, toCsv } from '@/lib/research/export';
import {
  DEFAULT_GOOGLE_ADS_OPTIONS,
  type GoogleAdsResearchOptions,
  googleAdsInputIssue,
  googleAdsResearchResult,
  researchSourceIdentity,
} from '@/lib/research/google-ads-research';
import { parseKeywordList } from '@/lib/research/google-ads-targeting';
import type { KeywordPlannerResult, PlannerKeywordRow } from '@/lib/research/google-keyword-planner';
import { buildKeywordReport } from '@/lib/research/pdf-report';

const palette = { intentColor, difficultyColors: DIFFICULTY_COLORS };
const options = { ...DEFAULT_GOOGLE_ADS_OPTIONS };
const emptyMetrics: PlannerKeywordRow = {
  keyword: 'sample unavailable keyword',
  avgMonthlySearches: null,
  competition: null,
  competitionIndex: null,
  lowTopOfPageBid: null,
  highTopOfPageBid: null,
  monthlySearchVolumes: [],
};

function plannerResult(rows: PlannerKeywordRow[], mode: KeywordPlannerResult['mode'] = 'ideas'): KeywordPlannerResult {
  return {
    mode,
    rows,
    totalSize: mode === 'ideas' ? 31 : rows.length,
    truncated: mode === 'ideas',
    targeting: {
      geo: 2704, geoLabel: 'Vietnam', language: 1040,
      languageLabel: 'Vietnamese', network: 'GOOGLE_SEARCH_AND_PARTNERS',
    },
  };
}

const input = plannerResult([
  {
    keyword: 'sample alpha keyword',
    avgMonthlySearches: 900,
    competition: 'HIGH',
    competitionIndex: 68,
    lowTopOfPageBid: 123.45,
    highTopOfPageBid: 678.9,
    monthlySearchVolumes: [
      { year: 2026, month: 'MARCH', searches: 180 },
      { year: 2025, month: 'DECEMBER', searches: 100 },
      { year: 2026, month: 'JANUARY', searches: 80 },
      { year: 2026, month: 'FEBRUARY', searches: 120 },
      { year: 2026, month: 'UNSPECIFIED', searches: 999 },
      { year: Number.NaN, month: 'APRIL', searches: 999 },
      { year: 2026.5, month: 'APRIL', searches: 999 },
      { year: 0, month: 'APRIL', searches: 999 },
      { year: 2026, month: 'APRIL', searches: Number.POSITIVE_INFINITY },
    ],
  },
  {
    keyword: 'sample beta keyword',
    avgMonthlySearches: 300,
    competition: 'LOW',
    competitionIndex: 0,
    lowTopOfPageBid: 0,
    highTopOfPageBid: 10,
    monthlySearchVolumes: [
      { year: 2026, month: 'MARCH', searches: 60 },
      { year: 2026, month: 'FEBRUARY', searches: 40 },
      { year: 2026, month: 'JANUARY', searches: 40 },
    ],
  },
  emptyMetrics,
]);

const adapted = googleAdsResearchResult(input, 'sample seed');
const rows = adapted.response.data.results;
const stats = computeKeywordAnalytics(rows, palette);
let passed = 0;
const failures: string[] = [];

function check(name: string, verify: () => void) {
  try {
    verify();
    passed += 1;
    console.log(`  PASS  ${name}`);
  } catch (error) {
    failures.push(`${name}: ${error instanceof Error ? error.message : String(error)}`);
    console.log(`  FAIL  ${name}`);
  }
}

console.log('Offline Google Ads research regression checks\n');

check('the shared envelope preserves provider, mode, targeting, count and truncation', () => {
  assert.equal(adapted.type, 'google_ads.ideas');
  assert.equal(adapted.response.data.type, adapted.type);
  assert.equal(adapted.error, null);
  assert.equal(adapted.response.ok, true);
  assert.equal(adapted.response.data.success, true);
  assert.equal(adapted.response.data.count, 3);
  assert.deepEqual(adapted.response.data.meta, {
    provider: 'google_ads', seed: 'sample seed', mode: 'ideas',
    targeting: input.targeting, totalSize: 31, truncated: true,
  });
  assert.equal(googleAdsResearchResult(plannerResult([], 'historical'), 'sample').type, 'google_ads.historical');
});

check('monthly enums become numeric calendar months, sorted across years with invalid points excluded', () => {
  assert.deepEqual(rows[0].monthly_searches, [
    { year: 2025, month: 12, search_volume: 100 },
    { year: 2026, month: 1, search_volume: 80 },
    { year: 2026, month: 2, search_volume: 120 },
    { year: 2026, month: 3, search_volume: 180 },
  ]);
  assert.equal(rows[0].monthly_trend, 50);
  assert.equal(input.rows[0].monthlySearchVolumes[0].month, 'MARCH', 'adaptation must not reorder the provider input');
});

check('every Google month enum maps to its correct calendar month', () => {
  const months = ['JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE', 'JULY', 'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER'];
  const result = googleAdsResearchResult(plannerResult([{
    ...emptyMetrics,
    monthlySearchVolumes: months.map((month, index) => ({ year: 2026, month, searches: index + 1 })).reverse(),
  }]), 'sample');
  assert.deepEqual(result.response.data.results[0].monthly_searches,
    months.map((_, index) => ({ year: 2026, month: index + 1, search_volume: index + 1 })));
});

check('volume, Ads competition, bids and genuine zero values survive without invented SEO metrics', () => {
  assert.equal(rows[0].search_volume, 900);
  assert.equal(rows[0].competition_index, 68);
  assert.equal(rows[0].competition_level, 'HIGH');
  assert.equal(rows[0].low_top_of_page_bid, 123.45);
  assert.equal(rows[0].high_top_of_page_bid, 678.9);
  assert.equal(rows[0].bid_currency, 'account currency');
  assert.equal(rows[0].source, 'Google Ads');
  assert.equal(rows[1].competition_index, 0);
  assert.equal(rows[1].low_top_of_page_bid, 0);
  for (const row of rows) {
    for (const unavailable of ['cpc', 'difficulty', 'main_intent']) {
      assert.equal(unavailable in row, false, `${unavailable} must not be inferred from Ads metrics`);
    }
  }
});

check('missing metrics remain null and do not become zero volume or trend', () => {
  const row = rows[2];
  for (const key of ['search_volume', 'competition_index', 'competition_level', 'low_top_of_page_bid', 'high_top_of_page_bid', 'monthly_trend'] as const) {
    assert.equal(row[key], null, key);
  }
  assert.deepEqual(row.monthly_searches, []);
  const missing = computeKeywordAnalytics([row], palette);
  assert.equal(missing.medianVolume, null);
  assert.equal(missing.trendCoverage, 0);
  assert.deepEqual(missing.monthly, []);
  assert.deepEqual(missing.topByVolume, []);
});

check('gaps and zero baselines cannot masquerade as month-over-month growth', () => {
  for (const [points, expected] of [
    [[{ year: 2026, month: 'JANUARY', searches: 100 }, { year: 2026, month: 'MARCH', searches: 150 }], null],
    [[{ year: 2026, month: 'FEBRUARY', searches: 0 }, { year: 2026, month: 'MARCH', searches: 10 }], null],
    [[{ year: 2025, month: 'DECEMBER', searches: 100 }, { year: 2026, month: 'JANUARY', searches: 150 }], 50],
    [[{ year: 2026, month: 'FEBRUARY', searches: 100 }, { year: 2026, month: 'MARCH', searches: 0 }], -100],
  ] as const) {
    const result = googleAdsResearchResult(plannerResult([{ ...emptyMetrics, monthlySearchVolumes: [...points] }]), 'sample');
    assert.equal(result.response.data.results[0].monthly_trend, expected);
    assert.equal(computeKeywordAnalytics(result.response.data.results, palette).aggregateTrend.monthly, expected);
  }
});

check('shared analytics uses volume and consistent month coverage without SEO opportunities', () => {
  assert.equal(hasKeywordShape(rows), true);
  assert.equal(stats.count, 3);
  assert.equal(stats.totalVolume, 1200);
  assert.equal(stats.medianVolume, 600);
  assert.equal(stats.partialMonths, 1);
  assert.deepEqual(stats.monthly.map(({ key, volume, coverage }) => ({ key, volume, coverage })), [
    { key: '2026-01', volume: 120, coverage: 2 },
    { key: '2026-02', volume: 160, coverage: 2 },
    { key: '2026-03', volume: 240, coverage: 2 },
  ]);
  assert.deepEqual(stats.aggregateTrend, { monthly: 50, quarterly: null, yearly: null });
  assert.equal(stats.rising, 2);
  assert.equal(stats.trendCoverage, 2);
  assert.equal(stats.medianCpc, null);
  assert.equal(stats.medianDifficulty, null);
  assert.deepEqual(stats.scatter, []);
  assert.deepEqual(stats.easiestWins, []);
  assert.deepEqual(stats.difficultyBands, []);
  assert.equal(stats.intentSplit.every((slice) => slice.name === 'unknown'), true);
});

check('shared table renders account-currency bids without a dollar symbol', () => {
  const columns = resolveKeywordColumns(rows);
  for (const [key, amount] of [['low_top_of_page_bid', '123.45'], ['high_top_of_page_bid', '678.9']] as const) {
    const column = [...columns.primary, ...columns.extra].find((item) => item.key === key);
    assert.ok(column, `${key} must remain visible in the shared table`);
    const html = renderToStaticMarkup(column.render(rows[0]));
    assert.ok(html.includes(amount));
    assert.equal(/\$\s*[\d,.]+/.test(html), false, 'account currency is not necessarily USD');
  }
});

check('shared result renders provenance, honest metric notes, volume charts and export controls', () => {
  const html = renderToStaticMarkup(<ResultPanel response={adapted.response} />);
  for (const expected of ['Google Ads', 'sample alpha keyword', 'sample beta keyword', 'Total volume', 'Search demand over time', 'Highest volume', 'CSV', 'JSON', 'PDF']) {
    assert.ok(html.includes(expected), expected);
  }
  assert.match(html, /account(?:&#x27;s|'s)? currency/i, 'the report must identify bid currency');
  assert.match(html, /SEO difficulty/i, 'the report must disclose missing SEO difficulty');
  assert.match(html, /intent/i, 'the report must disclose missing intent');
  assert.match(html, /CPC/i, 'the report must disclose missing CPC');
  for (const unavailable of ['Opportunity map', 'Difficulty spread', 'Easiest wins', 'Median CPC', 'Median difficulty']) {
    assert.equal(html.includes(unavailable), false, `${unavailable} must not be fabricated`);
  }
  assert.equal(/\$\s*[\d,.]+/.test(html), false);
});

check('empty results give a friendly success state', () => {
  const empty = googleAdsResearchResult(plannerResult([]), 'sample');
  assert.equal(empty.response.data.count, 0);
  assert.deepEqual(empty.response.data.results, []);
  const html = renderToStaticMarkup(<ResultPanel response={empty.response} />);
  assert.match(html, /(?:no|zero) (?:keyword|result|row)/i, 'an empty result must explain there are no rows');
  assert.equal(html.includes('<pre'), false, 'successful empty results should not fall back to raw JSON');
});

check('all-null Google rows retain PDF and other exports without fabricated volume charts', () => {
  const missing = googleAdsResearchResult(plannerResult([emptyMetrics]), 'sample');
  const missingHtml = renderToStaticMarkup(<ResultPanel response={missing.response} />);
  assert.equal(hasKeywordShape(missing.response.data.results), false, 'the sample must not qualify for a dashboard');
  assert.ok(missingHtml.includes(emptyMetrics.keyword));
  for (const format of ['PDF', 'CSV', 'JSON']) {
    assert.ok(missingHtml.includes(`>${format}</button>`), `${format} export must remain available for rows without metrics`);
  }
  assert.ok(missingHtml.includes('Google Ads'));
  assert.equal(missingHtml.includes('Total volume'), false, 'missing metrics must not appear as a zero-volume dashboard');
  assert.equal(missingHtml.includes('Search demand over time'), false);
  assert.equal(missingHtml.includes('Highest volume'), false);
});

check('CSV and saved/exported JSON preserve source, currency, competition and full monthly history', () => {
  const csv = toCsv(rows);
  const [header] = csv.split('\r\n');
  for (const expected of ['keyword', 'search_volume', 'monthly_searches', 'competition_index', 'competition_level', 'low_top_of_page_bid', 'high_top_of_page_bid', 'bid_currency', 'source']) {
    assert.ok(header.split(',').includes(expected), expected);
  }
  assert.equal(csv.split('\r\n').length, rows.length + 1);
  assert.ok(csv.includes('123.45'));
  assert.ok(csv.includes('678.9'));
  assert.ok(csv.includes('account currency'));
  assert.ok(csv.includes('Google Ads'));
  assert.ok(csv.includes('""year"":2025,""month"":12,""search_volume"":100'));
  assert.equal(header.split(',').includes('cpc'), false);
  assert.equal(header.split(',').includes('difficulty'), false);
  assert.deepEqual(JSON.parse(safeStringify(adapted)), adapted);
  assert.equal(toCsv([]), '');
});

check('keyword parsing accepts commas/newlines, trims and deduplicates case-insensitively', () => {
  assert.deepEqual(parseKeywordList(' alpha, ALPHA\n beta, ,\nGamma '), ['alpha', 'beta', 'Gamma']);
  assert.equal(googleAdsInputIssue('alpha, ALPHA\n beta', options), null);
  const keywords = Array.from({ length: 100 }, (_, index) => `sample ${index}`);
  assert.equal(googleAdsInputIssue(keywords.join(','), options), null);
  assert.ok(googleAdsInputIssue([...keywords, 'sample 100'].join(','), options));
  assert.equal(googleAdsInputIssue([...keywords, 'SAMPLE 0'].join(','), options), null);
  assert.equal(googleAdsInputIssue('a'.repeat(200), options), null);
  assert.ok(googleAdsInputIssue('a'.repeat(201), options));
});

check('ideas accepts URL-only seeds while historical mode requires keywords', () => {
  assert.ok(googleAdsInputIssue(' ,\n ', options));
  assert.equal(googleAdsInputIssue('', { ...options, url: ' https://example.com/sample ' }), null);
  assert.ok(googleAdsInputIssue('', { ...options, mode: 'historical', url: 'https://example.com' }));
  assert.equal(googleAdsInputIssue('sample', { ...options, mode: 'historical' }), null);
  for (const url of ['example.com', 'ftp://example.com', 'javascript:alert(1)', `https://example.com/${'a'.repeat(2048)}`]) {
    assert.ok(googleAdsInputIssue('sample', { ...options, url }), url);
  }
});

check('target IDs and result limits reject invalid numbers at the UI boundary', () => {
  for (const field of ['geo', 'language'] as const) {
    for (const value of [0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      assert.ok(googleAdsInputIssue('sample', { ...options, [field]: value }), `${field}=${value}`);
    }
  }
  for (const limit of [0, -1, 1.5, 1001, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.ok(googleAdsInputIssue('sample', { ...options, limit }), `limit=${limit}`);
  }
  for (const limit of [1, 1000]) {
    assert.equal(googleAdsInputIssue('sample', { ...options, limit }), null);
  }
});

check('historical mode ignores an unused invalid ideas limit while retaining keyword and targeting validation', () => {
  for (const limit of [0, -1, 1.5, 1001, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.equal(googleAdsInputIssue('sample', { ...options, mode: 'historical', limit }), null, `unused limit=${limit}`);
    assert.ok(googleAdsInputIssue('sample', { ...options, mode: 'ideas', limit }), `ideas still validates limit=${limit}`);
  }
  assert.ok(googleAdsInputIssue('', { ...options, mode: 'historical', limit: 0 }));
  assert.ok(googleAdsInputIssue('sample', { ...options, mode: 'historical', limit: 0, geo: 0 }));
  assert.equal(researchSourceIdentity('google_ads', { ...options, mode: 'historical', limit: 0 }),
    researchSourceIdentity('google_ads', { ...options, mode: 'historical', limit: 100 }));
});

check('provider and every effective Planner setting change saved-report identity', () => {
  const base = researchSourceIdentity('google_ads', options);
  assert.notEqual(researchSourceIdentity('dataforseo', options), base);
  const changes: Partial<GoogleAdsResearchOptions>[] = [
    { mode: 'historical' }, { geo: 2704 }, { language: 1040 },
    { network: 'GOOGLE_SEARCH_AND_PARTNERS' }, { includeAdultKeywords: true },
    { limit: 200 }, { url: 'https://example.com' },
  ];
  for (const change of changes) {
    assert.notEqual(researchSourceIdentity('google_ads', { ...options, ...change }), base, JSON.stringify(change));
  }
  assert.equal(researchSourceIdentity('google_ads', { ...options }), base);
  assert.equal(researchSourceIdentity('dataforseo', { ...options, geo: 2704 }), 'dataforseo');
});

check('irrelevant settings and URL whitespace do not split equivalent saved reports', () => {
  const historical: GoogleAdsResearchOptions = { ...options, mode: 'historical' };
  assert.equal(researchSourceIdentity('google_ads', historical), researchSourceIdentity('google_ads', {
    ...historical, url: 'https://example.com', limit: 500,
  }));
  assert.equal(researchSourceIdentity('google_ads', { ...options, url: 'https://example.com' }), researchSourceIdentity('google_ads', {
    ...options, url: ' https://example.com ',
  }));
});

async function verifyPdf() {
  const doc = await buildKeywordReport({
    endpointType: adapted.type,
    rows,
    stats,
    title: 'Sample Google Ads research',
    sourceNote: 'Google Ads test sample. Bids are in account currency. Average CPC, SEO difficulty and search intent are not supplied.',
  });
  const content = Buffer.from(doc.output('arraybuffer')).toString('latin1');
  check('PDF builds with every keyword, source disclosure, Ads competition and account-currency bids', () => {
    assert.ok(content.startsWith('%PDF-'));
    assert.ok(doc.getNumberOfPages() >= 2);
    for (const expected of ['google_ads.ideas', 'account currency', 'ADS COMP.', 'BID LOW', 'BID HIGH', '123.45', '678.9', ...rows.map((row) => row.keyword)]) {
      assert.ok(content.includes(expected), `${expected} missing from the PDF`);
    }
    assert.equal(/\$\s*[\d,.]+/.test(content), false);
    assert.equal(content.includes('MEDIAN CPC'), false);
    assert.equal(content.includes('MEDIAN DIFFICULTY'), false);
  });

  // Check the rendered headline next to its label, rather than merely finding
  // a dash anywhere in the PDF: null table cells also contain dashes.
  const volumeHeadlines: Array<{ volume: number | null; rendered: string }> = [];
  for (const volume of [null, 0]) {
    const sample = googleAdsResearchResult(plannerResult([{ ...emptyMetrics, avgMonthlySearches: volume }], 'historical'), 'sample');
    const sampleRows = sample.response.data.results;
    const sampleDoc = await buildKeywordReport({
      endpointType: sample.type,
      rows: sampleRows,
      stats: computeKeywordAnalytics(sampleRows, palette),
      title: 'Sample missing or zero volume',
    });
    const sampleContent = Buffer.from(sampleDoc.output('arraybuffer')).toString('latin1');
    const textRuns = [...sampleContent.matchAll(/\(([^()]*)\) Tj/g)].map((match) => match[1]);
    const labelIndex = textRuns.indexOf('TOTAL VOLUME');
    assert.notEqual(labelIndex, -1, 'the PDF total-volume headline must be present');
    volumeHeadlines.push({ volume, rendered: textRuns[labelIndex + 1] });
  }
  check('PDF distinguishes all-missing search volumes from a reported zero', () => {
    assert.deepEqual(volumeHeadlines, [{ volume: null, rendered: '-' }, { volume: 0, rendered: '0' }]);
  });

  const knownIntentRows = [{ keyword: 'sample intent keyword', search_volume: 100, main_intent: 'informational' }];
  const knownIntentDoc = await buildKeywordReport({
    endpointType: 'labs.google.keyword_overview.live',
    rows: knownIntentRows,
    stats: computeKeywordAnalytics(knownIntentRows, palette),
    title: 'Sample known intent',
  });
  const knownIntentContent = Buffer.from(knownIntentDoc.output('arraybuffer')).toString('latin1');
  check('PDF omits an unknown-only intent section while preserving known provider intent', () => {
    assert.equal(stats.intentSplit.every((slice) => slice.name === 'unknown'), true);
    assert.equal(content.includes('(Search intent) Tj'), false);
    assert.ok(knownIntentContent.includes('(Search intent) Tj'));
    assert.ok(knownIntentContent.includes('(Informational) Tj'));
  });
}

verifyPdf().catch((error) => {
  check('PDF builds without throwing', () => { throw error; });
}).finally(() => {
  console.log(`\n${passed} passed, ${failures.length} failed`);
  for (const failure of failures) console.error(`  - ${failure}`);
  process.exitCode = failures.length > 0 ? 1 : 0;
});
