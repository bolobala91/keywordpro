'use client';

import { Loader2, Save, X } from 'lucide-react';
import type { useKeywordSuggestions } from './use-keyword-suggestions';
import { ResultPanel } from './results/ResultPanel';

export function KeywordSuggestions({ suggestions, onSave }: {
  suggestions: ReturnType<typeof useKeywordSuggestions>;
  onSave: () => void;
}) {
  if (!suggestions.open) return null;
  const { result, loading, error } = suggestions;
  return (
    <section aria-label="Keyword suggestions" className="mt-3 grid w-full min-w-0 gap-3 text-left">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-panel px-4 py-3">
        <div><h2 className="text-sm font-medium text-foreground">Keyword suggestions</h2>
          <p className="mt-1 text-xs text-muted-foreground">Related keywords from your seed. Review the metrics below, export, or save this report.</p>
        </div>
        <div className="flex items-center gap-2">
          {result && <button type="button" onClick={onSave} className="inline-flex items-center gap-2 rounded-lg bg-research-accent px-3 py-2 text-xs font-medium text-on-accent hover:bg-research-accent-hover"><Save className="size-4" />Save report</button>}
          <button aria-label="Close keyword suggestions" className="rounded p-2 text-muted-foreground hover:bg-foreground/5" type="button" onClick={suggestions.dismiss}><X className="size-4" /></button>
        </div>
      </div>
      {loading && <p role="status" className="flex items-center gap-2 px-4 py-6 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" />Finding related keywords and search metrics…</p>}
      {error && <p role="alert" className="rounded-xl border border-negative/25 bg-negative/10 px-4 py-3 text-sm text-negative">{error}</p>}
      {result && <ResultPanel response={result.response} />}
    </section>
  );
}
