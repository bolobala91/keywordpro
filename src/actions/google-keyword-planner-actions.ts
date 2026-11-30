'use server';

import { enforceUserRateLimit } from '@/lib/api/rate-limit';
import { BYOK_KEYS_REQUIRED_CODE, ByokKeysRequiredError } from '@/lib/byok-guard';
import {
  PLANNER_DEFAULT_LIMIT,
  PLANNER_MAX_LIMIT,
  runKeywordPlanner,
  type KeywordPlannerResult,
} from '@/lib/research/google-keyword-planner';
import { GOOGLE_ADS_MAX_KEYWORDS } from '@/lib/research/google-ads-targeting';
import { ApiError } from '@/lib/api/errors';
import { UserError } from '@/lib/research/errors';
import { userActionClient } from '@/lib/safe-action';
import { z } from 'zod';

type Ctx = { user: { id: string } };

/**
 * The Keyword Planner source.
 *
 * A server action rather than a `/api/v1/research/*` route on purpose: those
 * routes admit only endpoints from the reviewed DataForSEO keyword allowlist,
 * and the Keyword Planner is not one of them. Routing it through the action
 * keeps the endpoint boundary intact instead of widening it for a provider that
 * shares none of that catalog's contract.
 *
 * Failures come back as `{ success: false }` envelopes rather than throws so
 * the console can show Google's own wording. A thrown error would be rewritten
 * into a generic message by the action client, and "PERMISSION_DENIED: the
 * customer account has not signed the Google Ads terms" is exactly the sentence
 * the user needs.
 */

const plannerModeSchema = z.enum(['ideas', 'historical']);

const runKeywordPlannerSchema = z.object({
  includeAdultKeywords: z.boolean().default(false),
  keywords: z.array(z.string().min(1).max(200)).max(GOOGLE_ADS_MAX_KEYWORDS),
  /** Geo target constant id, e.g. 2840. */
  geo: z.number().int().positive(),
  /** Language constant id, e.g. 1000. */
  language: z.number().int().positive(),
  limit: z.number().int().min(1).max(PLANNER_MAX_LIMIT).default(PLANNER_DEFAULT_LIMIT),
  mode: plannerModeSchema,
  network: z.enum(['GOOGLE_SEARCH', 'GOOGLE_SEARCH_AND_PARTNERS']),
  url: z.string().max(2048).optional().nullable(),
});

export type RunKeywordPlannerInput = z.infer<typeof runKeywordPlannerSchema>;

export type RunKeywordPlannerResponse =
  | ({ success: true } & KeywordPlannerResult)
  | { success: false; error: string; code?: string };

export const runKeywordPlannerAction = userActionClient
  .schema(runKeywordPlannerSchema)
  .action(async ({ parsedInput, ctx }): Promise<RunKeywordPlannerResponse> => {
    const userId = (ctx as Ctx).user.id;

    try {
      await enforceUserRateLimit(userId);
    } catch (error) {
      return {
        code: error instanceof ApiError ? error.code : undefined,
        error:
          error instanceof Error
            ? error.message
            : 'Rate limit exceeded. Try again later.',
        success: false,
      };
    }

    try {
      const result = await runKeywordPlanner(
        {
          geo: parsedInput.geo,
          includeAdultKeywords: parsedInput.includeAdultKeywords,
          keywords: parsedInput.keywords,
          language: parsedInput.language,
          limit: parsedInput.limit,
          mode: parsedInput.mode,
          network: parsedInput.network,
          url: parsedInput.url ?? null,
        },
        { userId },
      );

      return { success: true, ...result };
    } catch (error) {
      if (error instanceof ByokKeysRequiredError) {
        return {
          code: BYOK_KEYS_REQUIRED_CODE,
          error: error.message,
          success: false,
        };
      }
      if (error instanceof UserError) {
        return { error: error.message, success: false };
      }
      return {
        error:
          error instanceof Error
            ? error.message
            : 'The Keyword Planner request failed.',
        success: false,
      };
    }
  });
