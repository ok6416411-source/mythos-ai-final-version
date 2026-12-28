// Echtes Marken-Logo eines Connectors auf neutraler Kachel (wie im Connector-Verzeichnis von Claude).
// Unbekannte, eigene Connectoren bekommen das Stecker-Symbol.
import { Plug } from "lucide-react";
import { BRAND_FILES, BRAND_LOGOS } from "@/lib/connectorLogos";
import { cn } from "@/lib/utils";

export default function ConnectorLogo({ id, name, size = "md", className }: { id?: string; name: string; size?: "xs" | "sm" | "md"; className?: string }) {
  const logo = id ? BRAND_LOGOS[id] : undefined;
  const file = id ? BRAND_FILES[id] : undefined;
  const box = size === "xs" ? "h-[18px] w-[18px] rounded-[5px]" : size === "sm" ? "h-8 w-8 rounded-lg" : "h-11 w-11 rounded-xl";
  const inner = size === "xs" ? "h-3 w-3" : size === "sm" ? "h-[18px] w-[18px]" : "h-6 w-6";
  return (
    <div className={cn("grid shrink-0 place-items-center overflow-hidden border border-border bg-background shadow-sm", box, className)} aria-hidden>
      {logo ? (
        <svg viewBox="0 0 24 24" className={cn(inner, !logo.color && "text-foreground")} fill={logo.color ?? "currentColor"} role="img">
          <title>{name}</title>
          <path d={logo.path} />
        </svg>
      ) : file ? (
        <img src={file} alt="" className="h-full w-full object-contain" loading="lazy" decoding="async" />
      ) : (
        <Plug className={cn(inner, "text-muted-foreground")} />
      )}
    </div>
  );
}
