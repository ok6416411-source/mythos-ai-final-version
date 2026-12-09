// Wetter-Karte im Chat: echte Daten (Open-Meteo), die der Server zur Frage abgerufen hat.
// Nutzt nur semantische Farb-Tokens, damit sie in jedem Farbthema passt.
import { useMemo } from "react";
import {
  Cloud, CloudDrizzle, CloudFog, CloudLightning, CloudMoon, CloudRain, CloudSnow, CloudSun, Droplets, Moon, Sun, Sunrise, Sunset, Thermometer, Umbrella, Wind,
  type LucideIcon,
} from "lucide-react";
import type { Weather } from "../../../supabase/functions/_shared/weather";
import { cn } from "@/lib/utils";

export type WeatherData = Weather;

/** Passendes Symbol zum WMO-Code (nachts Mond statt Sonne). */
function weatherIcon(code: number, isDay = true): LucideIcon {
  if (code === 0 || code === 1) return isDay ? Sun : Moon;
  if (code === 2) return isDay ? CloudSun : CloudMoon;
  if (code === 3) return Cloud;
  if (code === 45 || code === 48) return CloudFog;
  if (code >= 51 && code <= 57) return CloudDrizzle;
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return CloudRain;
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return CloudSnow;
  if (code >= 95) return CloudLightning;
  return Cloud;
}

const weekday = new Intl.DateTimeFormat("de-DE", { weekday: "short", timeZone: "UTC" });
const dayLabel = (iso: string, i: number) => (i === 0 ? "Heute" : i === 1 ? "Morgen" : weekday.format(new Date(`${iso}T12:00:00Z`)));
const hhmm = (iso: string | null) => (iso ? iso.slice(11, 16) : "–");

export default function WeatherCard({ data }: { data: WeatherData }) {
  const { current: now, days, hours } = data;
  const NowIcon = weatherIcon(now.code, now.isDay);
  const where = [data.region, data.country].filter(Boolean).join(", ");
  const week = days.slice(0, 7);
  const [lo, hi] = useMemo(() => [Math.min(...week.map(d => d.min)), Math.max(...week.map(d => d.max))], [week]);
  const span = Math.max(1, hi - lo);
  const focus = days[data.focusDay] ?? days[0];

  return (
    <section
      className="not-prose mb-3 w-full max-w-xl overflow-hidden rounded-2xl border border-border bg-card text-card-foreground shadow-sm"
      aria-label={`Wetter für ${data.place}`}
    >
      {/* Jetzt */}
      <div className="flex items-start justify-between gap-4 bg-gradient-to-br from-primary/15 via-transparent to-transparent p-4">
        <div className="min-w-0">
          <div className="truncate text-base font-semibold">{data.place}</div>
          {where && <div className="truncate text-xs text-muted-foreground">{where}</div>}
          <div className="mt-3 flex items-end gap-3">
            <span className="text-5xl font-light leading-none tracking-tight">{now.temp}°</span>
            <div className="pb-1 text-sm">
              <div className="font-medium">{now.label}</div>
              <div className="text-xs text-muted-foreground">Gefühlt {now.feels}° · {data.focusDay > 0 ? `${dayLabel(focus.date, data.focusDay)}: ` : ""}H {focus.max}° T {focus.min}°</div>
            </div>
          </div>
        </div>
        <NowIcon className="h-14 w-14 shrink-0 text-primary" strokeWidth={1.5} aria-hidden />
      </div>

      <dl className="grid grid-cols-4 gap-2 border-y border-border px-4 py-2.5 text-xs">
        <Stat icon={Wind} label="Wind" value={`${now.wind} km/h`} />
        <Stat icon={Droplets} label="Feuchte" value={`${now.humidity} %`} />
        <Stat icon={Umbrella} label="Regen" value={days[0]?.rainChance !== null && days[0]?.rainChance !== undefined ? `${days[0].rainChance} %` : "–"} />
        <Stat icon={Thermometer} label="UV" value={days[0]?.uv !== null && days[0]?.uv !== undefined ? String(Math.round(days[0].uv)) : "–"} />
      </dl>

      {/* Nächste Stunden */}
      {hours.length > 0 && (
        <div tabIndex={0} className="flex gap-1 overflow-x-auto px-3 py-3 [scrollbar-width:thin] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring" role="list" aria-label="Nächste Stunden">
          {hours.slice(0, 24).map((h, i) => {
            const Icon = weatherIcon(h.code, h.isDay);
            return (
              <div key={h.time} role="listitem" className="flex min-w-[3.25rem] flex-col items-center gap-1 rounded-xl px-1.5 py-1.5 text-xs">
                <span className="text-muted-foreground">{i === 0 ? "Jetzt" : h.time.slice(11, 13)}</span>
                <Icon className="h-5 w-5" aria-hidden />
                <span className="font-medium">{h.temp}°</span>
                <span className={cn("text-[10px]", (h.rainChance ?? 0) >= 40 ? "text-primary" : "text-muted-foreground")}>{h.rainChance !== null ? <><span className="sr-only">Regen </span>{h.rainChance}%</> : ""}</span>
              </div>
            );
          })}
        </div>
      )}

      {/* 7 Tage */}
      <ul className="border-t border-border px-4 py-2" aria-label="Vorhersage für 7 Tage">
        {week.map((d, i) => {
          const Icon = weatherIcon(d.code, true);
          const left = ((d.min - lo) / span) * 100;
          const width = Math.max(6, ((d.max - d.min) / span) * 100);
          return (
            <li key={d.date} className={cn("grid grid-cols-[4.5rem_1.5rem_2.75rem_2rem_1fr_2rem] items-center gap-2 rounded-lg py-1.5 text-sm", i === data.focusDay && "-mx-2 bg-primary/10 px-2")} title={d.label}>
              <span className={cn("truncate", i === data.focusDay && "font-semibold")}>{dayLabel(d.date, i)}</span>
              <Icon className="h-4 w-4" aria-label={d.label} />
              <span className="text-xs text-muted-foreground">{d.rainChance ? `${d.rainChance}%` : ""}</span>
              <span className="text-right text-muted-foreground">{d.min}°</span>
              <span className="relative h-1.5 rounded-full bg-muted" aria-hidden>
                <span className="absolute inset-y-0 rounded-full bg-gradient-to-r from-primary/60 to-primary" style={{ left: `${left}%`, width: `${Math.min(width, 100 - left)}%` }} />
              </span>
              <span className="font-medium">{d.max}°</span>
            </li>
          );
        })}
      </ul>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-2 text-[11px] text-muted-foreground">
        <span className="inline-flex items-center gap-3">
          <span className="inline-flex items-center gap-1"><Sunrise className="h-3.5 w-3.5" aria-hidden /> {hhmm(focus.sunrise)}</span>
          <span className="inline-flex items-center gap-1"><Sunset className="h-3.5 w-3.5" aria-hidden /> {hhmm(focus.sunset)}</span>
        </span>
        <span>
          Stand {data.localTime.slice(11, 16)} Uhr Ortszeit · Daten:{" "}
          <a href="https://open-meteo.com/" target="_blank" rel="noreferrer noopener" className="underline-offset-2 hover:underline">Open-Meteo</a>
        </span>
      </div>
    </section>
  );
}

function Stat({ icon: Icon, label, value }: { icon: LucideIcon; label: string; value: string }) {
  return (
    <div className="flex min-w-0 flex-col items-center gap-0.5">
      <dt className="flex flex-col items-center gap-0.5 text-center text-muted-foreground sm:flex-row sm:gap-1"><Icon className="h-3.5 w-3.5" aria-hidden />{label}</dt>
      <dd className="font-medium">{value}</dd>
    </div>
  );
}
