import 'server-only';

import { getApiCredentials } from '@/keyword-pro/credentials-db';
import { ByokKeysRequiredError } from './byok-guard';
import { loadServiceAccountKey } from './research/google-ads-service-account';
import type { GoogleAdsIdentity } from './research/clients/google-ads';
import { getSession } from './server';

/**
 * Credential resolution for the standalone build.
 *
 * The original app had a `cloud` vs `byok` split on the user record: cloud mode
 * used platform env vars, byok mode used the user's stored keys and never mixed
 * the two. There is no platform here, so that distinction is gone.
 *
 * Resolution order is now simply:
 *   1. the key saved on the Connections tab (encrypted in the database)
 *   2. the matching environment variable
 *
 * Falling back to env keeps a `.env`-only setup working with no UI step, while
 * the Connections tab takes precedence once a key is entered there.
 */

async function resolveUserId(userId?: string) {
  if (userId) return userId;
  const session = await getSession();
  return session?.user?.id ?? null;
}

async function storedCredentials(userId?: string) {
  const resolvedUserId = await resolveUserId(userId);
  if (!resolvedUserId) return null;
  return getApiCredentials(resolvedUserId);
}

/**
 * Google Ads account identifiers are printed with dashes (`123-456-7890`) and
 * accepted by the API without them (`1234567890`). Normalise on the way out so
 * a value pasted from the Google Ads UI works without editing.
 */
export function normalizeGoogleAdsCustomerId(value: string): string {
  return value.replace(/[^0-9]/g, '');
}

export type EffectiveGoogleAdsCredentials = {
  developerToken?: string;
  customerId: string;
  loginCustomerId: string | null;
  identity: GoogleAdsIdentity;
};

/**
 * Google Ads credentials for the Keyword Planner, resolved the same way the
 * DataForSEO pair is: the Connections tab first, then `.env`.
 *
 * Each saved field takes precedence over its environment fallback. Google Cloud
 * project access replaces the former developer-token requirement.
 *
 * Two identities are supported, and a configured service-account key path wins:
 * it is the more specific setting, and a user who kept the key file around
 * while also having older OAuth fields on disk clearly means the key file. The
 * alternative — trying OAuth first and falling through — would spend an
 * exchange against Google before reporting the identity they asked for.
 */
export async function getGoogleAdsCredentials(
  userId?: string,
): Promise<EffectiveGoogleAdsCredentials> {
  const creds = await storedCredentials(userId);
  const developerToken =
    creds?.googleAdsDeveloperToken?.trim() ||
    process.env.GOOGLE_ADS_DEVELOPER_TOKEN;
  const customerId = normalizeGoogleAdsCustomerId(
    creds?.googleAdsCustomerId?.trim() ||
      process.env.GOOGLE_ADS_CUSTOMER_ID ||
      '',
  );
  const loginCustomerId = normalizeGoogleAdsCustomerId(
    creds?.googleAdsLoginCustomerId?.trim() ||
      process.env.GOOGLE_ADS_LOGIN_CUSTOMER_ID ||
      '',
  );
  const serviceAccountPath =
    creds?.googleAdsServiceAccountPath?.trim() ||
    process.env.GOOGLE_ADS_SERVICE_ACCOUNT_FILE ||
    '';
  const clientId =
    creds?.googleAdsClientId?.trim() || process.env.GOOGLE_ADS_CLIENT_ID;
  const clientSecret =
    creds?.googleAdsClientSecret?.trim() || process.env.GOOGLE_ADS_CLIENT_SECRET;
  const refreshToken =
    creds?.googleAdsRefreshToken?.trim() || process.env.GOOGLE_ADS_REFRESH_TOKEN;

  const missingCredentials = (fields: string[]) =>
    new ByokKeysRequiredError(
      'google_ads',
      fields,
      'Google Ads credentials required. Add them in Settings → Connections.',
    );

  if (!customerId) {
    throw missingCredentials(['google_ads_customer_id']);
  }

  let identity: GoogleAdsIdentity;
  if (serviceAccountPath) {
    // A configured key path that turns out to be unusable is not a *missing*
    // field, so it is not reported as one: the loader names the file and what
    // is wrong with it, which is the thing the user has to fix.
    identity = {
      kind: 'service_account',
      serviceAccount: loadServiceAccountKey(serviceAccountPath),
    };
  } else if (clientId && clientSecret && refreshToken) {
    identity = { clientId, clientSecret, kind: 'oauth', refreshToken };
  } else {
    throw missingCredentials([
      ...(clientId ? [] : ['google_ads_client_id']),
      ...(clientSecret ? [] : ['google_ads_client_secret']),
      ...(refreshToken ? [] : ['google_ads_refresh_token']),
    ]);
  }

  return {
    customerId,
    developerToken,
    identity,
    loginCustomerId: loginCustomerId || null,
  };
}

export async function getDataForSeoCredentials(userId?: string): Promise<{
  login: string;
  password: string;
}> {
  const creds = await storedCredentials(userId);

  const login = creds?.dataforseoLogin?.trim() || process.env.DATAFORSEO_LOGIN;
  const password =
    creds?.dataforseoPassword?.trim() || process.env.DATAFORSEO_PASSWORD;

  if (!login || !password) {
    throw new ByokKeysRequiredError(
      'dataforseo',
      ['dataforseo_login', 'dataforseo_password'],
      'DataForSEO credentials required. Add them in Settings → Connections.',
    );
  }

  return { login, password };
}
