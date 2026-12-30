-- Routinen: Zeitzone des Nutzers (7 Uhr bleibt 7 Uhr) und höchstens 20 aktive je Konto.
ALTER TABLE public.agent_tasks ADD COLUMN IF NOT EXISTS tz text NOT NULL DEFAULT 'Europe/Berlin';
CREATE OR REPLACE FUNCTION public.agent_tasks_limit() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF (SELECT count(*) FROM public.agent_tasks WHERE user_id = NEW.user_id AND status IN ('pending','paused','running')) >= 20 THEN
    RAISE EXCEPTION 'Höchstens 20 Routinen';
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.agent_tasks_limit() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS agent_tasks_limit ON public.agent_tasks;
CREATE TRIGGER agent_tasks_limit BEFORE INSERT ON public.agent_tasks FOR EACH ROW EXECUTE FUNCTION public.agent_tasks_limit();
