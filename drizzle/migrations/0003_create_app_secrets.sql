CREATE TABLE IF NOT EXISTS public.app_secrets (name text PRIMARY KEY, value text NOT NULL, updated_at timestamptz NOT NULL DEFAULT now());
GRANT ALL ON public.app_secrets TO service_role;
REVOKE ALL ON public.app_secrets FROM anon, authenticated;
ALTER TABLE public.app_secrets ENABLE ROW LEVEL SECURITY;