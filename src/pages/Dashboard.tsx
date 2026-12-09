import { Navigate, useSearchParams } from "react-router-dom";

// Das alte Dashboard ist in den Einstellungen aufgegangen. Alte Links (/dashboard?tab=…) leiten dorthin weiter.
const TAB: Record<string, string> = { profile: "profil", invite: "einladen", design: "allgemein", keys: "api" };

export default function Dashboard() {
  const [params] = useSearchParams();
  return <Navigate to={`/settings/${TAB[params.get("tab") || ""] || "tarif"}`} replace />;
}
