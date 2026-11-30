'use client';

import { runKeywordPlannerAction } from '@/actions/google-keyword-planner-actions';
import type { ResearchRunResult } from '@/lib/research/console-types';
import { googleAdsResearchResult } from '@/lib/research/google-ads-research';
import { parseKeywordList } from '@/lib/research/google-ads-targeting';
import { createSuggestionCache, suggestionKey, suggestionInputIssue, SUGGESTION_ENDPOINT, SUGGESTION_LIMIT, type SuggestionRequest } from '@/lib/research/keyword-suggestions';
import { augmentParamsForDispatcher } from './dfs-params';
import { useEffect, useRef, useState } from 'react';

const cache = createSuggestionCache();
const pending = new Map<string, Promise<ResearchRunResult>>();

async function loadSuggestions(request: SuggestionRequest): Promise<ResearchRunResult> {
  const key = suggestionKey(request);
  const cached = cache.get(key);
  if (cached) return cached;
  const existing = pending.get(key);
  if (existing) return existing;
  const work = (async () => {
    let result: ResearchRunResult;
    if (request.provider === 'google_ads') {
      const response = await runKeywordPlannerAction({
        ...request.googleAds, mode: 'ideas', keywords: parseKeywordList(request.seed), url: request.googleAds.url?.trim() || null,
      });
      const data = response?.data;
      if (!data) throw new Error(response?.serverError?.error || 'Could not find related keywords. Check Connections and targeting.');
      if (!data.success) throw new Error(data.error);
      result = googleAdsResearchResult(data, request.seed.trim() || request.googleAds.url?.trim() || '');
    } else {
      const response = await fetch('/api/v1/research/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': crypto.randomUUID() },
        body: JSON.stringify({
          endpointId: SUGGESTION_ENDPOINT,
          params: augmentParamsForDispatcher({ keyword: request.seed.trim(), country: request.filters.location, language: request.filters.language, limit: SUGGESTION_LIMIT }),
        }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok || data?.ok !== true || !Array.isArray(data.data?.results)) throw new Error(data?.error?.message || 'Could not find related keywords. Check DataForSEO Connections.');
      // The projected envelope retains metrics, history and cost for the common
      // table/charts/exports. Raw provider payloads are unnecessary for previews.
      result = { type: SUGGESTION_ENDPOINT, label: `Related keywords: ${request.seed.trim()}`, response: { ok: true, data: data.data, cost: data.cost }, error: null };
    }
    cache.set(key, result);
    return result;
  })();
  pending.set(key, work);
  try { return await work; } finally { pending.delete(key); }
}

type SuggestionState = { key: string; result: ResearchRunResult | null; loading: boolean; error: string | null };

export function useKeywordSuggestions(request: SuggestionRequest, enabled: boolean) {
  const key = suggestionKey(request);
  const issue = suggestionInputIssue(request);
  const requestRef = useRef(request);
  requestRef.current = request;
  const inFlightRef = useRef<Promise<ResearchRunResult> | null>(null);
  const [engaged, setEngaged] = useState(false);
  const [manual, setManual] = useState<{ key: string; revision: number } | null>(null);
  const [state, setState] = useState<SuggestionState>({ key: '', result: null, loading: false, error: null });
  const open = enabled && engaged && !issue && (request.provider === 'google_ads' || manual?.key === key);
  const visible = open && state.key === key;

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const cached = cache.get(key);
    if (cached) { setState({ key, result: cached, loading: false, error: null }); return; }
    setState({ key, result: null, loading: true, error: null });
    const timer = setTimeout(async () => {
      // Serialize previews; discard edited queries waiting behind an older call.
      await inFlightRef.current?.catch(() => undefined);
      if (cancelled) return;
      const work = loadSuggestions(requestRef.current);
      inFlightRef.current = work;
      try {
        const result = await work;
        if (!cancelled) setState({ key, result, loading: false, error: null });
      } catch (error) {
        if (!cancelled) setState({ key, result: null, loading: false,
          error: error instanceof Error ? error.message : 'Could not find related keywords.',
        });
      } finally {
        if (inFlightRef.current === work) inFlightRef.current = null;
      }
    }, manual?.key === key ? 0 : 1500);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [key, open, manual]);

  function dismiss() { setEngaged(false); setManual(null); }
  function inputChanged() { setEngaged(true); setManual(null); }
  function show() { setEngaged(true); setManual((current) => ({ key, revision: (current?.revision ?? 0) + 1 })); }

  return { open, result: visible ? state.result : null, issue,
    loading: open && (!visible || state.loading), error: visible ? state.error : null,
    dismiss, inputChanged, show };
}
