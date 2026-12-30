-- Diese Teile gab es bisher nur in drizzle/migrations (Lovable). Für das eigene Supabase-Projekt gehören sie hierher.
-- Darf auch auf dem alten Server laufen: Vorhandenes bleibt.

CREATE TABLE IF NOT EXISTS public.ad_campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product text NOT NULL,
  link text NOT NULL,
  ad_text text NOT NULL,
  budget text NOT NULL,
  contact text NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  weight integer NOT NULL DEFAULT 1,
  ai_note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  approved_at timestamptz
);
GRANT INSERT ON public.ad_campaigns TO anon, authenticated;
GRANT SELECT, UPDATE, DELETE ON public.ad_campaigns TO authenticated;
GRANT ALL ON public.ad_campaigns TO service_role;
ALTER TABLE public.ad_campaigns ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Anyone can request an ad" ON public.ad_campaigns;
CREATE POLICY "Anyone can request an ad" ON public.ad_campaigns FOR INSERT TO anon, authenticated
  WITH CHECK (status = 'pending' AND weight = 1 AND approved_at IS NULL AND char_length(product) <= 200 AND char_length(link) <= 300 AND char_length(ad_text) <= 500 AND char_length(budget) <= 300 AND char_length(contact) <= 255);
DROP POLICY IF EXISTS "Admins manage ads" ON public.ad_campaigns;
CREATE POLICY "Admins manage ads" ON public.ad_campaigns FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- Öffentliche, sichere Ansicht nur der freigegebenen Werbungen (ohne Kontaktdaten)
CREATE OR REPLACE FUNCTION public.active_ads()
RETURNS TABLE(id uuid, product text, link text, ad_text text, weight integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT id, product, link, ad_text, weight FROM public.ad_campaigns WHERE status = 'approved'
$$;
GRANT EXECUTE ON FUNCTION public.active_ads() TO anon, authenticated;

CREATE TABLE IF NOT EXISTS public.mythos_tasks (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL,
  source text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.mythos_tasks TO authenticated;
GRANT ALL ON public.mythos_tasks TO service_role;
ALTER TABLE public.mythos_tasks ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users view own tasks" ON public.mythos_tasks;
CREATE POLICY "Users view own tasks" ON public.mythos_tasks FOR SELECT TO authenticated USING (auth.uid() = user_id);

CREATE TABLE IF NOT EXISTS public.mythos_token_usage (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  task_id uuid,
  source text NOT NULL,
  model text,
  input_tokens integer,
  output_tokens integer,
  total_tokens integer,
  measured boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS mythos_token_usage_user_time ON public.mythos_token_usage (user_id, created_at DESC);
GRANT SELECT ON public.mythos_token_usage TO authenticated;
GRANT ALL ON public.mythos_token_usage TO service_role;
ALTER TABLE public.mythos_token_usage ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users view own token usage" ON public.mythos_token_usage;
CREATE POLICY "Users view own token usage" ON public.mythos_token_usage FOR SELECT TO authenticated USING (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.mythos_token_summary(_user_id uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object(
    'hour', COALESCE(SUM(total_tokens) FILTER (WHERE created_at > now() - interval '1 hour'), 0),
    'week', COALESCE(SUM(total_tokens) FILTER (WHERE created_at > now() - interval '7 days'), 0),
    'month', COALESCE(SUM(total_tokens) FILTER (WHERE created_at > now() - interval '30 days'), 0),
    'unmeasured', COUNT(*) FILTER (WHERE NOT measured AND created_at > now() - interval '30 days')
  ) FROM public.mythos_token_usage WHERE user_id = _user_id
$$;
REVOKE ALL ON FUNCTION public.mythos_token_summary(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mythos_token_summary(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.mythos_admit_task(_user_id uuid, _task_id uuid, _source text, _tier text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE s jsonb; lim_h bigint; lim_w bigint; lim_m bigint; owner uuid;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended(_user_id::text, 0));
  SELECT user_id INTO owner FROM mythos_tasks WHERE id = _task_id;
  IF owner IS NOT NULL THEN
    IF owner <> _user_id THEN RETURN jsonb_build_object('allowed', false, 'reason', 'task_owner'); END IF;
    UPDATE mythos_tasks SET last_seen_at = now() WHERE id = _task_id;
    RETURN jsonb_build_object('allowed', true, 'continued', true, 'usage', mythos_token_summary(_user_id));
  END IF;
  s := mythos_token_summary(_user_id);
  SELECT NULLIF(value, '')::bigint INTO lim_h FROM app_settings WHERE key = 'token_limit_' || _tier || '_hour';
  SELECT NULLIF(value, '')::bigint INTO lim_w FROM app_settings WHERE key = 'token_limit_' || _tier || '_week';
  SELECT NULLIF(value, '')::bigint INTO lim_m FROM app_settings WHERE key = 'token_limit_' || _tier || '_month';
  IF (lim_h IS NOT NULL AND (s->>'hour')::bigint >= lim_h) OR (lim_w IS NOT NULL AND (s->>'week')::bigint >= lim_w)
     OR (lim_m IS NOT NULL AND (s->>'month')::bigint >= lim_m) THEN
    RETURN jsonb_build_object('allowed', false, 'reason', 'token_limit', 'usage', s, 'limits', jsonb_build_object('hour', lim_h, 'week', lim_w, 'month', lim_m));
  END IF;
  INSERT INTO mythos_tasks(id, user_id, source) VALUES (_task_id, _user_id, left(_source, 20));
  RETURN jsonb_build_object('allowed', true, 'continued', false, 'usage', s, 'limits', jsonb_build_object('hour', lim_h, 'week', lim_w, 'month', lim_m));
END $$;
REVOKE ALL ON FUNCTION public.mythos_admit_task(uuid, uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mythos_admit_task(uuid, uuid, text, text) TO service_role;

DROP POLICY IF EXISTS "Anyone reads settings" ON public.app_settings;
DROP POLICY IF EXISTS "Public reads allowed settings" ON public.app_settings;
CREATE POLICY "Public reads allowed settings" ON public.app_settings
FOR SELECT TO anon, authenticated
USING (key IN ('codeprogram_download_url','handyapp_download_url') OR key LIKE 'token\_limit\_%' OR (select public.has_role((select auth.uid()), 'admin')));
