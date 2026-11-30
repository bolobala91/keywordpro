-- Google Ads (Keyword Planner) credentials on the Connections tab.
--
-- Google's Keyword Planner is served by the Google Ads API's
-- KeywordPlanIdeaService. Unlike DataForSEO it needs five pieces of
-- configuration rather than a login and password: a developer token approved in
-- the Google Ads API Center, an OAuth2 client created in the Google Cloud
-- console, the refresh token that client issued, the Ads account the call bills
-- against, and optionally the manager account to reach it through.
--
-- Every value except the two numeric identifiers is a secret and is encrypted
-- by `@/keyword-pro/crypto` before it lands in this table, exactly like the
-- DataForSEO columns beside them. The model account identifiers are stored in
-- the clear for the same reason the login is: they are not secrets, and a
-- masked read-back would make "which account am I billing?" unanswerable.
--
-- This migration is additive and idempotent. It changes no existing column and
-- moves no row, so an installation upgraded from the compatibility bridge keeps
-- its DataForSEO credentials and saved sessions untouched.

DO $keyword_pro_google_ads$
BEGIN
  IF to_regclass('public.keyword_pro_api_credentials') IS NULL THEN
    RAISE EXCEPTION
      'keyword_pro_api_credentials is missing. Apply 0001_keyword_pro_compatibility_bridge first.';
  END IF;
END;
$keyword_pro_google_ads$;

ALTER TABLE public.keyword_pro_api_credentials
  ADD COLUMN IF NOT EXISTS google_ads_developer_token text,
  ADD COLUMN IF NOT EXISTS google_ads_client_id text,
  ADD COLUMN IF NOT EXISTS google_ads_client_secret text,
  ADD COLUMN IF NOT EXISTS google_ads_refresh_token text,
  ADD COLUMN IF NOT EXISTS google_ads_customer_id text,
  ADD COLUMN IF NOT EXISTS google_ads_login_customer_id text;

DO $keyword_pro_google_ads_verify$
DECLARE
  missing integer;
BEGIN
  SELECT count(*) INTO missing
  FROM unnest(ARRAY[
    'google_ads_developer_token',
    'google_ads_client_id',
    'google_ads_client_secret',
    'google_ads_refresh_token',
    'google_ads_customer_id',
    'google_ads_login_customer_id'
  ]) AS expected(column_name)
  WHERE NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'keyword_pro_api_credentials'
      AND columns.column_name = expected.column_name
  );

  IF missing <> 0 THEN
    RAISE EXCEPTION
      'Google Ads credential migration left % column(s) missing.', missing;
  END IF;
END;
$keyword_pro_google_ads_verify$;
