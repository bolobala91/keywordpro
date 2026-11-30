'use client';

import {
  clearConnection,
  getConnections,
  saveConnections,
  testConnection,
} from '@/actions/settings-actions';
import { cn } from '@/lib/utils';
import {
  AlertTriangle,
  BookOpen,
  Check,
  CircleDollarSign,
  ExternalLink,
  KeyRound,
  Loader2,
  Trash2,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';

type ProviderId = 'dataforseo' | 'google_ads';

type FieldId =
  | 'dataforseoLogin'
  | 'dataforseoPassword'
  | 'googleAdsDeveloperToken'
  | 'googleAdsClientId'
  | 'googleAdsClientSecret'
  | 'googleAdsRefreshToken'
  | 'googleAdsCustomerId'
  | 'googleAdsLoginCustomerId'
  | 'googleAdsServiceAccountPath';

type ProviderLink = {
  label: string;
  url: string;
  icon: 'keys' | 'docs' | 'pricing';
};

type ProviderDef = {
  id: ProviderId;
  title: string;
  /** One line: what this key unlocks. */
  powers: string;
  /** The accent the console's charts use for this provider's data. */
  accent: string;
  fields: {
    id: FieldId;
    label: string;
    placeholder: string;
    /** One line under the input, for a field whose behaviour needs saying. */
    hint?: string;
  }[];
  links: ProviderLink[];
  /** Set to hold the provider behind "Coming soon". Fields stay read-only. */
  locked?: string;
};

/**
 * Connections.
 *
 * Only the providers the research console actually calls. Values are stored
 * AES-256-GCM encrypted and are never sent back to the browser: a saved field
 * renders as a mask, and typing over it replaces it. An empty field falls
 * back to the matching environment variable, so a .env-only setup works
 * with no UI step.
 *
 * Drawn with the console's own palette (see results/charts/palette.ts) rather
 * than the shadcn defaults, so Settings reads as the same product as the
 * dashboards: the same surfaces, the same amber accent, the same green and
 * red for good and bad.
 */
const PROVIDERS: ProviderDef[] = [
  {
    id: 'dataforseo',
    title: 'DataForSEO',
    powers: 'Keyword research, SERP analysis, volume, CPC, intent, trends, and AI search visibility.',
    accent: '#F2A65A',
    fields: [
      { id: 'dataforseoLogin', label: 'Login', placeholder: 'you@example.com' },
      { id: 'dataforseoPassword', label: 'Password', placeholder: 'API password' },
    ],
    links: [
      { label: 'API access', url: 'https://app.dataforseo.com/api-access', icon: 'keys' },
      { label: 'Docs', url: 'https://docs.dataforseo.com/v3/', icon: 'docs' },
      { label: 'Pricing', url: 'https://dataforseo.com/pricing', icon: 'pricing' },
    ],
  },
  {
    id: 'google_ads',
    title: 'Google Keyword Planner',
    powers:
      'The original Google Ads Keyword Planner: average monthly searches, competition, and top-of-page bids, straight from the source.',
    accent: '#7FA8D9',
    fields: [
      {
        id: 'googleAdsDeveloperToken',
        label: 'Developer token (optional, legacy)',
        placeholder: 'Not required for Google Ads API access',
        hint: 'API access is managed in your Google Cloud project.',
      },
      {
        id: 'googleAdsCustomerId',
        label: 'Customer ID',
        placeholder: '123-456-7890',
      },
      {
        id: 'googleAdsServiceAccountPath',
        hint: 'Recommended. This account must also be added as a user inside the Google Ads account.',
        label: 'Service account key file (path)',
        placeholder: '/path/to/service-account.json',
      },
      {
        id: 'googleAdsLoginCustomerId',
        label: 'Manager account ID (optional)',
        placeholder: 'Only when reaching the account through a manager',
      },
      {
        hint: 'Ignored while a service account key file is set.',
        id: 'googleAdsClientId',
        label: 'OAuth client ID',
        placeholder: 'Google Cloud console, alternative to the key file',
      },
      {
        id: 'googleAdsClientSecret',
        label: 'OAuth client secret',
        placeholder: 'GOCSPX-...',
      },
      {
        id: 'googleAdsRefreshToken',
        hint: 'Or use the service account key file above, which takes precedence.',
        label: 'Refresh token',
        placeholder: 'From your OAuth consent flow',
      },
    ],
    links: [
      {
        label: 'Google Cloud console',
        url: 'https://console.cloud.google.com/apis/credentials',
        icon: 'keys',
      },
      { label: 'API access', url: 'https://console.cloud.google.com/apis/api/googleads.googleapis.com/overview', icon: 'docs' },
      {
        label: 'Docs',
        url: 'https://developers.google.com/google-ads/api/docs/keyword-planning/generate-keyword-ideas',
        icon: 'docs',
      },
    ],
  },
];

const PROVIDER_FIELDS: Record<ProviderId, FieldId[]> = {
  dataforseo: ['dataforseoLogin', 'dataforseoPassword'],
  google_ads: [
    'googleAdsDeveloperToken',
    'googleAdsCustomerId',
    'googleAdsClientId',
    'googleAdsClientSecret',
    'googleAdsRefreshToken',
    'googleAdsLoginCustomerId',
    'googleAdsServiceAccountPath',
  ],
};

const LINK_ICONS = {
  keys: KeyRound,
  docs: BookOpen,
  pricing: CircleDollarSign,
} as const;

const COMMUNITIES = [
  {
    title: 'AI Marketing Hub',
    tier: 'Free community',
    url: 'https://www.skool.com/ai-marketing-hub',
    colors: ['#F1B43C', '#3D8FD1', '#D64A43'],
  },
  {
    title: 'AI Marketing Hub Pro',
    tier: 'Pro community',
    url: 'https://www.skool.com/ai-marketing-hub-pro',
    colors: ['#D64A43', '#E2A33A', '#4D9B65'],
  },
] as const;

type TestOutcome = { ok: boolean; text: string };

export function ConnectionsView() {
  const [values, setValues] = useState<Record<string, string>>({});
  const [configured, setConfigured] = useState<Record<string, boolean>>({});
  const [fromEnv, setFromEnv] = useState<Record<string, boolean>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [savingProvider, setSavingProvider] = useState<ProviderId | null>(null);
  const [testingProvider, setTestingProvider] = useState<ProviderId | null>(null);
  const [outcomes, setOutcomes] = useState<Partial<Record<ProviderId, TestOutcome>>>({});

  const load = useCallback(async () => {
    setIsLoading(true);
    try {
      const result = await getConnections();
      const data = result?.data;
      if (data?.success) {
        setConfigured(data.configured as Record<string, boolean>);
        setFromEnv(data.env as unknown as Record<string, boolean>);
      }
    } catch {
      toast.error('Could not load connections.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleSave = async (provider: ProviderDef) => {
    setSavingProvider(provider.id);
    try {
      const payload = Object.fromEntries(
        provider.fields
          .map((field) => [field.id, values[field.id]?.trim()])
          .filter(([, value]) => Boolean(value)),
      );
      if (Object.keys(payload).length === 0) {
        toast.error('Nothing to save.');
        return;
      }
      const result = await saveConnections(payload);
      if (!result?.data?.success) {
        toast.error('Could not save.');
        return;
      }
      setValues((current) => {
        const next = { ...current };
        for (const field of provider.fields) delete next[field.id];
        return next;
      });
      await load();
      toast.success(`${provider.title} saved`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not save.');
    } finally {
      setSavingProvider(null);
    }
  };

  const handleTest = async (provider: ProviderDef) => {
    setTestingProvider(provider.id);
    try {
      const result = await testConnection({ provider: provider.id });
      const data = result?.data;
      const outcome: TestOutcome = data?.success
        ? { ok: true, text: data.message ?? 'Connection works.' }
        : { ok: false, text: data?.error ?? 'Test failed.' };
      setOutcomes((current) => ({ ...current, [provider.id]: outcome }));
    } catch (error) {
      setOutcomes((current) => ({
        ...current,
        [provider.id]: {
          ok: false,
          text: error instanceof Error ? error.message : 'Test failed.',
        },
      }));
    } finally {
      setTestingProvider(null);
    }
  };

  const handleClear = async (provider: ProviderDef) => {
    setSavingProvider(provider.id);
    try {
      await clearConnection({ fields: PROVIDER_FIELDS[provider.id] });
      await load();
      setOutcomes((current) => ({ ...current, [provider.id]: undefined }));
      toast.success(`${provider.title} cleared`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not clear.');
    } finally {
      setSavingProvider(null);
    }
  };

  if (isLoading) {
    return (
      <div className="flex w-full items-center justify-center py-16">
        <Loader2 className="size-4 animate-spin text-subtle" />
      </div>
    );
  }

  return (
    <div className="grid w-full max-w-3xl gap-3">
      {PROVIDERS.map((provider) => {
        const providerConfigured = provider.id === 'google_ads'
          ? Boolean(
              configured.googleAdsCustomerId &&
              (configured.googleAdsServiceAccountPath ||
                (configured.googleAdsClientId &&
                  configured.googleAdsClientSecret &&
                  configured.googleAdsRefreshToken)),
            )
          : PROVIDER_FIELDS[provider.id].every((field) => configured[field]);
        const usingEnv = !providerConfigured && fromEnv[provider.id];
        const locked = provider.locked ?? null;
        const busy = savingProvider === provider.id;
        const testing = testingProvider === provider.id;
        const outcome = outcomes[provider.id];

        return (
          <section
            aria-label={provider.title}
            className={cn(
              'group/provider relative min-w-0 overflow-hidden rounded-2xl border border-foreground/8 bg-panel transition',
              locked && 'select-none',
            )}
            key={provider.id}
            title={locked ?? undefined}
          >
            {/* The provider's chart colour as a thin identifying rule. */}
            <span
              aria-hidden
              className="absolute inset-y-0 left-0 w-0.5"
              style={{ backgroundColor: provider.accent, opacity: locked ? 0.35 : 1 }}
            />

            <div className={cn('p-4 pl-5 sm:p-5 sm:pl-6', locked && 'opacity-55')}>
              <header className="grid gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-medium text-foreground text-sm">{provider.title}</h2>
                    {locked ? (
                      <Pill tone="muted">{locked}</Pill>
                    ) : providerConfigured ? (
                      <Pill icon={Check} tone="good">
                        Saved
                      </Pill>
                    ) : usingEnv ? (
                      <Pill tone="info">Using .env</Pill>
                    ) : (
                      <Pill icon={AlertTriangle} tone="warn">
                        Not set
                      </Pill>
                    )}
                  </div>
                  <p className="mt-1 text-muted-foreground text-xs leading-5">{provider.powers}</p>
                </div>

                {/* Where the key comes from, what it does, what it costs: one
                    row, always in the same place. */}
                <ul className="flex flex-wrap items-center gap-1">
                  {provider.links.map((link) => {
                    const Icon = LINK_ICONS[link.icon];
                    return (
                      <li key={link.url}>
                        <a
                          className="inline-flex items-center gap-1 rounded-lg border border-foreground/8 bg-foreground/[0.03] px-2 py-1 text-muted-foreground text-[11px] transition hover:border-foreground/20 hover:text-foreground"
                          href={link.url}
                          rel="noopener noreferrer"
                          target="_blank"
                        >
                          <Icon className="size-3" style={{ color: provider.accent }} />
                          {link.label}
                          <ExternalLink className="size-2.5 opacity-50" />
                        </a>
                      </li>
                    );
                  })}
                </ul>
              </header>

              <div
                className={cn(
                  'mt-4 grid gap-3',
                  provider.fields.length > 1 && 'sm:grid-cols-2',
                )}
              >
                {provider.fields.map((field) => (
                  <label className="grid gap-1" key={field.id}>
                    <span className="text-subtle text-[10px] uppercase tracking-[0.1em]">
                      {field.label}
                    </span>
                    <input
                      autoComplete="off"
                      className="h-9 w-full rounded-lg border border-foreground/10 bg-panel px-3 text-foreground text-sm outline-none transition placeholder:text-faint focus-visible:border-research-accent/60 focus-visible:ring-2 focus-visible:ring-research-accent/25 disabled:cursor-not-allowed"
                      disabled={busy || locked !== null}
                      onChange={(event) =>
                        setValues((current) => ({
                          ...current,
                          [field.id]: event.target.value,
                        }))
                      }
                      placeholder={
                        configured[field.id] ? 'Saved, write-only. Type to replace.' : field.placeholder
                      }
                      type="password"
                      value={values[field.id] ?? ''}
                    />
                    {field.hint ? (
                      <span className="text-faint text-[11px] leading-4">
                        {field.hint}
                      </span>
                    ) : null}
                  </label>
                ))}
              </div>

              <footer className="mt-4 flex flex-wrap items-center gap-2">
                <button
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-foreground/10 bg-foreground/[0.03] px-3 text-foreground text-xs transition hover:border-foreground/20 hover:bg-foreground/[0.06] disabled:cursor-not-allowed disabled:opacity-50"
                  disabled={testing || locked !== null}
                  onClick={() => handleTest(provider)}
                  type="button"
                >
                  {testing ? <Loader2 className="size-3 animate-spin" /> : null}
                  Test
                </button>

                {outcome ? (
                  <span
                    className={cn(
                      'inline-flex min-w-0 items-center gap-1.5 text-xs',
                      outcome.ok ? 'text-positive' : 'text-negative',
                    )}
                    role="status"
                  >
                    {outcome.ok ? (
                      <Check className="size-3 shrink-0" />
                    ) : (
                      <AlertTriangle className="size-3 shrink-0" />
                    )}
                    <span className="truncate">{outcome.text}</span>
                  </span>
                ) : null}

                <div className="ml-auto flex items-center gap-2">
                  {providerConfigured && !locked ? (
                    <button
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-subtle text-xs transition hover:bg-foreground/[0.04] hover:text-negative disabled:opacity-50"
                      disabled={busy}
                      onClick={() => handleClear(provider)}
                      type="button"
                    >
                      <Trash2 className="size-3" />
                      Clear
                    </button>
                  ) : null}
                  <button
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-research-accent px-3.5 font-medium text-on-selected text-xs transition hover:bg-research-accent-hover disabled:cursor-not-allowed disabled:opacity-40"
                    disabled={busy || locked !== null}
                    onClick={() => handleSave(provider)}
                    type="button"
                  >
                    {busy ? <Loader2 className="size-3 animate-spin" /> : null}
                    Save
                  </button>
                </div>
              </footer>
            </div>

            {locked ? (
              <span
                aria-hidden
                className="pointer-events-none absolute top-3 right-3 rounded-lg border border-foreground/10 bg-raised px-2.5 py-1 text-foreground text-[11px] opacity-0 shadow-[0_12px_32px_rgba(0,0,0,0.45)] transition-opacity duration-150 group-hover/provider:opacity-100"
              >
                {locked}
              </span>
            ) : null}
          </section>
        );
      })}

      <p className="px-1 text-faint text-[11px] leading-5">
        Keys are encrypted at rest and never sent back to the browser. An empty
        field falls back to the matching variable in <code className="text-subtle">.env</code>.
      </p>

      <section
        aria-labelledby="community-heading"
        className="mt-3 rounded-2xl border border-foreground/8 bg-panel p-4 sm:p-5"
      >
        <div>
          <h2
            className="font-medium text-foreground text-sm"
            id="community-heading"
          >
            Join the community
          </h2>
          <p className="mt-1 text-muted-foreground text-xs leading-5">
            Connect with AI marketers, share what you learn, and get support.
          </p>
        </div>

        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          {COMMUNITIES.map((community) => (
            <a
              aria-label={`Join ${community.title}, ${community.tier}`}
              className="group/community flex min-w-0 items-center gap-3 rounded-xl border border-foreground/8 bg-foreground/[0.025] p-3 transition hover:border-foreground/18 hover:bg-foreground/[0.055] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-research-accent/55"
              href={community.url}
              key={community.url}
              rel="noopener noreferrer"
              target="_blank"
            >
              <CommunityMark colors={community.colors} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium text-foreground text-sm">
                  {community.title}
                </span>
                <span className="mt-0.5 block text-subtle text-xs">
                  {community.tier}
                </span>
              </span>
              <ExternalLink className="size-3.5 shrink-0 text-faint transition group-hover/community:text-research-accent" />
            </a>
          ))}
        </div>
      </section>
    </div>
  );
}

function CommunityMark({
  colors,
}: {
  colors: readonly [string, string, string];
}) {
  const heights = ['h-3', 'h-5', 'h-4'] as const;

  return (
    <span
      aria-hidden
      className="flex size-10 shrink-0 items-end justify-center gap-1 rounded-xl border border-foreground/8 bg-[#101010] px-2 pb-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]"
    >
      {colors.map((color, index) => (
        <span
          className={cn('w-1 rounded-full', heights[index])}
          key={color}
          style={{ backgroundColor: color }}
        />
      ))}
    </span>
  );
}

function Pill({
  children,
  icon: Icon,
  tone,
}: {
  children: React.ReactNode;
  icon?: React.ComponentType<{ className?: string }>;
  tone: 'good' | 'warn' | 'info' | 'muted';
}) {
  const tones = {
    good: 'border-positive/35 bg-positive/10 text-positive',
    warn: 'border-warning/35 bg-warning/10 text-warning',
    info: 'border-info/35 bg-info/10 text-info',
    muted: 'border-foreground/12 bg-foreground/[0.04] text-muted-foreground',
  };
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] uppercase tracking-[0.08em]',
        tones[tone],
      )}
    >
      {Icon ? <Icon className="size-2.5" /> : null}
      {children}
    </span>
  );
}
