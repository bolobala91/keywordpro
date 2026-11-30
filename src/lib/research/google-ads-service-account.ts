/*
 * SPDX-License-Identifier: Apache-2.0
 */

import 'server-only';

import { createHash, createSign } from 'node:crypto';
import { readFileSync, statSync } from 'node:fs';
import { GoogleAdsError } from './google-ads-error';

/**
 * Service-account authentication for the Google Ads API.
 *
 * Google's own service-account workflow, not a workaround: the key never
 * arrives by refresh token. Its holder signs a short-lived RS256 JWT and
 * exchanges it for an `adwords`-scoped bearer at `oauth2.googleapis.com/token`.
 * No human consent step and no domain-wide delegation are involved.
 *
 * Two things that article-length tutorials get wrong and that decide whether
 * this works at all:
 *
 * 1. The service account's *email* has to be added as a user inside the Google
 *    Ads account, under Admin → Access and security. A key that is valid, and
 *    mints a valid token, still fails with `NOT_ADS_USER` until that is done.
 *    Nothing on this side can detect it in advance, so the provider's own error
 *    is passed through verbatim.
 * 2. The service account's Google Cloud project must have production API access
 *    to query production accounts. A project with Test access cannot do so.
 *
 * The key file is read from the path the user configured. It is deliberately
 * not copied into PostgreSQL or the repository: a private key is the one
 * credential that should keep living where the user already keeps it, and the
 * repo's own safety check refuses committed key material.
 */

const MAX_KEY_FILE_BYTES = 64 * 1024;
const DEFAULT_TOKEN_URI = 'https://oauth2.googleapis.com/token';

/** The only scope the Keyword Planner needs. */
export const GOOGLE_ADS_SCOPE = 'https://www.googleapis.com/auth/adwords';

export type ServiceAccountKey = {
  clientEmail: string;
  privateKey: string;
  privateKeyId: string | null;
  /** `private_key_id` of the certificate, stable per key. Used for caching. */
  fingerprint: string;
  tokenUri: string;
};

/**
 * Read and validate a service-account key file.
 *
 * Every failure here is a configuration mistake the user can fix, so each one
 * names the file and what was wrong with it. A truncated download and a
 * wrong-file-picked are by far the most common, and both look identical if the
 * only message is "invalid key".
 */
export function loadServiceAccountKey(path: string): ServiceAccountKey {
  const trimmed = path.trim();
  if (!trimmed) {
    throw new GoogleAdsError('No service account key file path is configured.');
  }

  let stats: ReturnType<typeof statSync>;
  try {
    stats = statSync(trimmed);
  } catch {
    throw new GoogleAdsError(
      `Service account key file not found: ${trimmed}`,
    );
  }
  if (!stats.isFile()) {
    throw new GoogleAdsError(
      `Service account key path is not a file: ${trimmed}`,
    );
  }
  if (stats.size > MAX_KEY_FILE_BYTES) {
    throw new GoogleAdsError(
      `Service account key file is larger than ${MAX_KEY_FILE_BYTES} bytes: ${trimmed}`,
    );
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(trimmed, 'utf8'));
  } catch {
    throw new GoogleAdsError(
      `Service account key file is not readable JSON: ${trimmed}`,
    );
  }

  const record =
    typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  if (!record) {
    throw new GoogleAdsError(
      `Service account key file is not a JSON object: ${trimmed}`,
    );
  }

  const clientEmail = readString(record.client_email);
  const privateKey = readString(record.private_key);
  if (!clientEmail.includes('@')) {
    throw new GoogleAdsError(
      `Service account key file has no client_email: ${trimmed}`,
    );
  }
  if (!privateKey.includes('BEGIN PRIVATE KEY')) {
    throw new GoogleAdsError(
      `Service account key file has no PEM private_key: ${trimmed}`,
    );
  }

  return {
    clientEmail,
    fingerprint: privateKeyIdOrHash(privateKey, record.private_key_id),
    privateKey,
    privateKeyId: readString(record.private_key_id) || null,
    tokenUri: readString(record.token_uri) || DEFAULT_TOKEN_URI,
  };
}

function privateKeyIdOrHash(privateKey: string, keyId: unknown): string {
  const explicit = readString(keyId);
  if (explicit) return explicit;
  // A key rotated out and back in should not reuse a cached bearer, and the
  // key material itself is the only thing that distinguishes the two.
  return createHash('sha256').update(privateKey).digest('hex').slice(0, 16);
}

/**
 * Build the signed JWT assertion Google exchanges for an access token.
 *
 * `aud` is the token endpoint and `iss` is the service account, per Google's
 * service-account flow. `exp` is one hour out, which is the documented ceiling;
 * the token this buys lasts the same hour, so there is no reason to ask for
 * less.
 */
export function buildServiceAccountAssertion(
  key: ServiceAccountKey,
  now: number = Math.floor(Date.now() / 1000),
): string {
  const header: Record<string, string> = { alg: 'RS256', typ: 'JWT' };
  if (key.privateKeyId) header.kid = key.privateKeyId;

  const claims = {
    aud: key.tokenUri,
    exp: now + 3600,
    iat: now,
    iss: key.clientEmail,
    scope: GOOGLE_ADS_SCOPE,
  };

  const signingInput = `${base64url(JSON.stringify(header))}.${base64url(
    JSON.stringify(claims),
  )}`;

  let signature: Buffer;
  try {
    const signer = createSign('RSA-SHA256');
    signer.update(signingInput);
    signature = signer.sign(key.privateKey);
  } catch {
    throw new GoogleAdsError(
      `Service account private key could not sign for ${key.clientEmail}. The key material is malformed or truncated.`,
    );
  }

  return `${signingInput}.${base64url(signature)}`;
}

function base64url(input: Buffer | string): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=+$/, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function readString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}
