-- Connectoren (MCP) am Konto statt nur im Browser: einmal verbunden, überall verbunden
-- (Website, Mythos Code). Eine Zeile pro Connector-Adresse und Nutzer.
-- config: Header, API-Schlüssel und OAuth-Client-Einstellungen; oauth: Zugangs- und Erneuerungs-Token.
-- Nur der Nutzer selbst (RLS) und der Server (Service-Role, für Mythos Code über cli-auth) sehen die Zeilen.

CREATE TABLE IF NOT EXISTS public.user_connectors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  url text NOT NULL CHECK (url ~* '^https://' AND length(url) <= 500),
  name text NOT NULL CHECK (length(name) BETWEEN 1 AND 80),
  enabled boolean NOT NULL DEFAULT true,
  config jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (pg_column_size(config) <= 16384),
  oauth jsonb CHECK (oauth IS NULL OR pg_column_size(oauth) <= 16384),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, url)
);

ALTER TABLE public.user_connectors ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Eigene Connectoren lesen" ON public.user_connectors;
CREATE POLICY "Eigene Connectoren lesen" ON public.user_connectors
  FOR SELECT TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "Eigene Connectoren anlegen" ON public.user_connectors;
CREATE POLICY "Eigene Connectoren anlegen" ON public.user_connectors
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "Eigene Connectoren ändern" ON public.user_connectors;
CREATE POLICY "Eigene Connectoren ändern" ON public.user_connectors
  FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "Eigene Connectoren löschen" ON public.user_connectors;
CREATE POLICY "Eigene Connectoren löschen" ON public.user_connectors
  FOR DELETE TO authenticated USING (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.user_connectors_touch()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS user_connectors_touch ON public.user_connectors;
CREATE TRIGGER user_connectors_touch
  BEFORE UPDATE ON public.user_connectors
  FOR EACH ROW EXECUTE FUNCTION public.user_connectors_touch();
