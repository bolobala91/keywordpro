'use client';

import type { GoogleAdsResearchOptions } from '@/lib/research/google-ads-research';
import { GOOGLE_ADS_LANGUAGES, GOOGLE_ADS_MARKETS, GOOGLE_ADS_NETWORK_OPTIONS } from '@/lib/research/google-ads-targeting';

const fieldClass = 'h-9 min-w-0 w-full rounded-lg border border-foreground/10 bg-field px-2 text-foreground text-xs';

export function GoogleAdsOptions({ value, onChange, disabled }: {
  value: GoogleAdsResearchOptions;
  onChange: (value: GoogleAdsResearchOptions) => void;
  disabled: boolean;
}) {
  const change = (patch: Partial<GoogleAdsResearchOptions>) => onChange({ ...value, ...patch });
  return (
    <fieldset disabled={disabled} className="mt-3 grid min-w-0 gap-3 border-t border-foreground/8 pt-3 text-xs text-muted-foreground disabled:opacity-60">
      <legend className="sr-only">Google Ads research options</legend>
      <div className="grid gap-2 sm:grid-cols-3">
        <label className="grid gap-1">Research mode
          <select className={fieldClass} value={value.mode} onChange={(e) => change({ mode: e.target.value as GoogleAdsResearchOptions['mode'] })}>
            <option value="ideas">Keyword suggestions</option><option value="historical">Historical metrics</option>
          </select>
        </label>
        <label className="grid gap-1">Country
          <select className={fieldClass} value={value.geo} onChange={(e) => change({ geo: Number(e.target.value) })}>
            {!GOOGLE_ADS_MARKETS.some((item) => item.id === value.geo) && <option value={value.geo}>Custom target {value.geo || '—'}</option>}
            {GOOGLE_ADS_MARKETS.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
          </select>
        </label>
        <label className="grid gap-1">Language
          <select className={fieldClass} value={value.language} onChange={(e) => change({ language: Number(e.target.value) })}>
            {!GOOGLE_ADS_LANGUAGES.some((item) => item.id === value.language) && <option value={value.language}>Custom language {value.language || '—'}</option>}
            {GOOGLE_ADS_LANGUAGES.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
          </select>
        </label>
      </div>
      <details>
        <summary className="w-fit cursor-pointer py-1 hover:text-foreground">More options</summary>
        <div className="mt-2 grid gap-3 sm:grid-cols-2">
          {value.mode === 'ideas' && <>
            <label className="grid gap-1">Landing page URL (optional)
              <input className={fieldClass} type="url" placeholder="https://example.com" value={value.url ?? ''} onChange={(e) => change({ url: e.target.value })} />
            </label>
            <label className="grid gap-1">Result limit
              <input className={fieldClass} type="number" min={1} max={1000} value={value.limit || ''} onChange={(e) => change({ limit: Number(e.target.value) })} />
            </label>
          </>}
          <label className="grid gap-1">Search network
            <select className={fieldClass} value={value.network} onChange={(e) => change({ network: e.target.value as GoogleAdsResearchOptions['network'] })}>
              {GOOGLE_ADS_NETWORK_OPTIONS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
            </select>
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={value.includeAdultKeywords} onChange={(e) => change({ includeAdultKeywords: e.target.checked })} />
            Include adult keywords
          </label>
          <label className="grid gap-1">Custom geographic target ID
            <input className={fieldClass} type="number" min={1} value={value.geo || ''} onChange={(e) => change({ geo: Number(e.target.value) })} />
          </label>
          <label className="grid gap-1">Custom language ID
            <input className={fieldClass} type="number" min={1} value={value.language || ''} onChange={(e) => change({ language: Number(e.target.value) })} />
          </label>
        </div>
      </details>
      <p className="text-[11px] leading-4">Keyword suggestions expands seed keywords into a list with search metrics. Historical metrics measures keywords you already have. Separate seeds with commas or new lines. Google Ads uses your API quota; there is no DataForSEO charge.</p>
    </fieldset>
  );
}
