-- Anmeldung über Firebase (Google oder E-Mail): welches Firebase-Konto gehört zu welchem Mythos-Konto.
CREATE TABLE IF NOT EXISTS public.firebase_accounts (
  uid text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS firebase_accounts_user_idx ON public.firebase_accounts (user_id);
ALTER TABLE public.firebase_accounts ENABLE ROW LEVEL SECURITY; -- keine Regeln: nur der Server liest und schreibt
REVOKE ALL ON public.firebase_accounts FROM anon, authenticated;
GRANT ALL ON public.firebase_accounts TO service_role;

-- Konto zu einer E-Mail finden (nur für den Server). „confirmed“ sagt, ob die Adresse je bestätigt wurde.
CREATE OR REPLACE FUNCTION public.account_by_email(_email text)
RETURNS TABLE (id uuid, confirmed boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT u.id, u.email_confirmed_at IS NOT NULL FROM auth.users u WHERE lower(u.email) = lower(_email) LIMIT 1
$$;
REVOKE ALL ON FUNCTION public.account_by_email(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.account_by_email(text) TO service_role;
