-- Welcher KI-Anbieter gerade kein Kontingent mehr hat. Jede Server-Instanz sieht das sofort,
-- statt bei jeder Antwort wieder beim leeren Anbieter anzuklopfen. Nur Edge Functions lesen und schreiben.
CREATE TABLE IF NOT EXISTS public.provider_pause (
  id text PRIMARY KEY,
  until timestamptz NOT NULL
);
REVOKE ALL ON public.provider_pause FROM anon, authenticated;
GRANT ALL ON public.provider_pause TO service_role;
ALTER TABLE public.provider_pause ENABLE ROW LEVEL SECURITY;
