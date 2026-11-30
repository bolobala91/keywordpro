/*
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * The Google Ads provider error, on its own so the API client and the
 * service-account helper can both throw it without importing each other.
 *
 * The three fields mirror what Google actually returns and what a support
 * thread needs: the HTTP status, Google's own error status (`PERMISSION_DENIED`,
 * `NOT_ADS_USER`, …), and the request id Google's engineers ask for. Collapsing
 * them into a message string loses the one that says what to fix.
 */

export type GoogleAdsErrorDetails = {
  httpStatus?: number;
  /** Google's own error status, e.g. `INVALID_ARGUMENT`, `PERMISSION_DENIED`. */
  googleStatus?: string;
  /** Google's request id, quoted in support tickets. */
  googleRequestId?: string;
};

export class GoogleAdsError extends Error {
  readonly httpStatus: number;
  readonly googleStatus: string;
  readonly googleRequestId: string;

  constructor(message: string, details: GoogleAdsErrorDetails = {}) {
    super(message);
    this.name = 'GoogleAdsError';
    this.httpStatus = details.httpStatus ?? 0;
    this.googleStatus = details.googleStatus ?? '';
    this.googleRequestId = details.googleRequestId ?? '';
  }
}
