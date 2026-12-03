-- Premium recorded per provider.
--
-- Until now premium.premium was one flag that Stripe's code wrote. With the iOS
-- app a member can pay through Apple as well as Stripe, and each provider only
-- knows about its own subscription: a Stripe subscription ending (webhook or
-- the manual /api/cron/reconcile-premium) would switch off an Apple member, and
-- an Apple expiry an active Stripe member.
--
-- premium.premium_sources lists what currently grants Premium:
--   'stripe'  a Stripe subscription (lib/subscription.ts, /api/webhooks/stripe)
--   'apple'   an App Store subscription, through RevenueCat (/api/webhooks/revenuecat)
--   'legacy'  premium set directly: SQL by hand, or code that still writes the flag
-- and premium is 'true' exactly when the list is not empty. Every reader of
-- premium keeps working unchanged.
--
-- Providers write their own source with public.set_premium_source(). A direct
-- write of premium sets or clears the 'legacy' source only, so it cannot end a
-- Stripe or Apple membership. To revoke Premium by hand, empty the list:
--   UPDATE public.premium SET premium_sources = '{}' WHERE uid = '<uid>';
--
-- A browser (the anon or authenticated role) can never grant itself Premium:
-- its inserts start without a source and its updates keep the old values.
--
-- premium is TEXT ('true'/'false') in production although the first migration
-- made it BOOLEAN; everything here works with either.
--
-- Safe to run again. Run it in the Supabase SQL editor before deploying the
-- code that calls set_premium_source (until then that code falls back to
-- writing the flag directly, as before).

-- ===== 1. The column, filled from today's flag =====
ALTER TABLE public.premium ADD COLUMN IF NOT EXISTS premium_sources text[] NOT NULL DEFAULT '{}';

COMMENT ON COLUMN public.premium.premium_sources IS
  'What grants Premium now: stripe, apple, legacy. premium = true exactly when not empty (trigger premium_derive). Providers write it with set_premium_source().';

-- Every member today was granted by Stripe's code (the webhook, the checkout
-- return or the Stripe lookup), so Stripe can still end them as before. Only
-- rows not filled yet, so running this again changes nothing.
UPDATE public.premium
SET premium_sources = ARRAY['stripe']
WHERE coalesce(premium::text, 'false') = 'true' AND premium_sources = '{}';

-- ===== 2. premium follows the list =====
CREATE OR REPLACE FUNCTION public.derive_premium()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  NEW.premium_sources := coalesce(NEW.premium_sources, '{}');

  IF coalesce(auth.role(), '') IN ('anon', 'authenticated') THEN
    -- A browser: no Premium of its own making.
    IF TG_OP = 'INSERT' THEN
      NEW.premium_sources := '{}';
    ELSE
      NEW.premium_sources := OLD.premium_sources;
    END IF;
  ELSIF TG_OP = 'INSERT' THEN
    IF coalesce(NEW.premium::text, 'false') = 'true' AND cardinality(NEW.premium_sources) = 0 THEN
      NEW.premium_sources := ARRAY['legacy'];
    END IF;
  ELSIF NEW.premium_sources IS NOT DISTINCT FROM OLD.premium_sources THEN
    -- premium recomputed only when the list or premium itself is written, so a
    -- row that is merely edited (marketing_opt_out, email) keeps its value.
    IF coalesce(NEW.premium::text, 'false') IS NOT DISTINCT FROM coalesce(OLD.premium::text, 'false') THEN
      RETURN NEW;
    END IF;
    -- premium written directly: that is the 'legacy' source.
    IF coalesce(NEW.premium::text, 'false') = 'true' THEN
      NEW.premium_sources := array_append(array_remove(NEW.premium_sources, 'legacy'), 'legacy');
    ELSE
      NEW.premium_sources := array_remove(NEW.premium_sources, 'legacy');
    END IF;
  END IF;

  -- Assigned as text; PL/pgSQL converts it if the column is boolean.
  NEW.premium := CASE WHEN cardinality(NEW.premium_sources) > 0 THEN 'true' ELSE 'false' END;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.derive_premium() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS premium_derive ON public.premium;
CREATE TRIGGER premium_derive BEFORE INSERT OR UPDATE ON public.premium
  FOR EACH ROW EXECUTE FUNCTION public.derive_premium();

-- ===== 3. How a provider writes its source =====
-- Adds or removes p_source on the account's row. When the account has no row
-- yet and p_active is true, the row is created with p_email (premium.email is
-- NOT NULL). Returns the new list, or null when there was nothing to update.
CREATE OR REPLACE FUNCTION public.set_premium_source(p_uid uuid, p_source text, p_active boolean, p_email text DEFAULT NULL)
RETURNS text[] LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE sources text[];
BEGIN
  IF p_source IS NULL OR p_source NOT IN ('stripe', 'apple') THEN
    RAISE EXCEPTION 'Unknown premium source: %', p_source;
  END IF;

  UPDATE public.premium SET
    premium_sources = CASE WHEN p_active THEN array_append(array_remove(premium_sources, p_source), p_source)
                           ELSE array_remove(premium_sources, p_source) END,
    updated_at = now()
  WHERE uid = p_uid
  RETURNING premium_sources INTO sources;

  IF NOT FOUND AND p_active AND nullif(trim(coalesce(p_email, '')), '') IS NOT NULL THEN
    INSERT INTO public.premium (uid, email, premium_sources)
    VALUES (p_uid, trim(p_email), ARRAY[p_source])
    ON CONFLICT (uid) DO UPDATE
      SET premium_sources = array_append(array_remove(public.premium.premium_sources, p_source), p_source),
          updated_at = now()
    RETURNING premium_sources INTO sources;
  END IF;

  RETURN sources;
END;
$$;
REVOKE ALL ON FUNCTION public.set_premium_source(uuid, text, boolean, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_premium_source(uuid, text, boolean, text) TO service_role;

-- Verify: no member without a source, and nobody with a source but not a member (both 0).
SELECT count(*) FILTER (WHERE coalesce(premium::text, 'false') = 'true' AND cardinality(premium_sources) = 0) AS members_without_source,
       count(*) FILTER (WHERE coalesce(premium::text, 'false') <> 'true' AND cardinality(premium_sources) > 0) AS sources_without_membership
FROM public.premium;
