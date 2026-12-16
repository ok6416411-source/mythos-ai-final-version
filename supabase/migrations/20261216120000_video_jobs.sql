-- Video-Export: HTML-Animationen werden auf GitHub Actions als MP4 gerendert (Funktion render-video).
CREATE TABLE IF NOT EXISTS public.video_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  status text NOT NULL DEFAULT 'queued',
  progress real NOT NULL DEFAULT 0,
  title text,
  format text,
  voice text,
  secret text NOT NULL,
  video_path text,
  seconds real,
  error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS video_jobs_user_idx ON public.video_jobs (user_id, created_at DESC);
ALTER TABLE public.video_jobs ENABLE ROW LEVEL SECURITY;
-- Nur die Funktion (Service-Rolle) liest und schreibt; das Geheimnis des Renderers bleibt so serverseitig.

INSERT INTO storage.buckets (id, name, public) VALUES ('videos', 'videos', false)
ON CONFLICT (id) DO NOTHING;
