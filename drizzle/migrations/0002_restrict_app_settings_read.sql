DROP POLICY IF EXISTS "Anyone reads settings" ON public.app_settings;
CREATE POLICY "Public reads allowed settings" ON public.app_settings
FOR SELECT TO anon, authenticated
USING (key IN ('codeprogram_download_url','handyapp_download_url') OR key LIKE 'token\_limit\_%' OR (select public.has_role((select auth.uid()), 'admin')));