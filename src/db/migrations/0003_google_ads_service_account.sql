-- Service-account authentication mode for the Google Keyword Planner.
--
-- Google accepts two kinds of caller identity for the Ads API. The columns in
-- 0002 cover the first: a user who consented once, represented by an OAuth2
-- client and a refresh token. This column covers the second: an app-owned
-- service account whose email was added as a user inside the Ads account.
--
-- Only the *path* to the key file is stored, never the key itself. A private
-- key should keep living where the user already keeps it, and the repository's
-- own safety check refuses committed key material; copying one into PostgreSQL
-- would create a second copy to rotate and leak. The path is encrypted like
-- every other value on this table.
--
-- Additive and idempotent, like 0002.

DO $keyword_pro_google_ads_service_account$
BEGIN
  IF to_regclass('public.keyword_pro_api_credentials') IS NULL THEN
    RAISE EXCEPTION
      'keyword_pro_api_credentials is missing. Apply 0001_keyword_pro_compatibility_bridge first.';
  END IF;
END;
$keyword_pro_google_ads_service_account$;

ALTER TABLE public.keyword_pro_api_credentials
  ADD COLUMN IF NOT EXISTS google_ads_service_account_path text;

DO $keyword_pro_google_ads_service_account_verify$
DECLARE
  present boolean;
BEGIN
  SELECT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'keyword_pro_api_credentials'
      AND column_name = 'google_ads_service_account_path'
  ) INTO present;

  IF NOT present THEN
    RAISE EXCEPTION
      'Google Ads service account migration left google_ads_service_account_path missing.';
  END IF;
END;
$keyword_pro_google_ads_service_account_verify$;
