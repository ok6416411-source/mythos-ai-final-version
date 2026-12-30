// Einfache Bildgenerierung: für das Startbild im VideoPlayer und /bild in der Code-App.
// Nutzt dieselbe Kette wie /image im Chat (Nano Banana über Lovable/Google -> FLUX über NVIDIA).
import { versionReply } from "../_shared/versionReply.ts";
import { onlyUsers } from "../_shared/onlyUsers.ts";
import { explainErrors, generateImage } from "../_shared/image.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  const stand = versionReply(req); if (stand) return stand;
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  const denied = await onlyUsers(req); if (denied) return denied;
  try {
    const { prompt } = await req.json();
    if (!prompt || typeof prompt !== "string") return json({ error: "prompt required" }, 400);
    const { url, provider, error } = await generateImage(prompt.slice(0, 1500), Deno.env.get("LOVABLE_API_KEY"));
    if (url) return json({ url, provider });
    console.error("[image-gen]", error);
    return json({ error: "Bild konnte nicht erstellt werden", reasons: explainErrors(error) }, 502);
  } catch (e) {
    console.error(e);
    return json({ error: e instanceof Error ? e.message : "unknown" }, 500);
  }
});
