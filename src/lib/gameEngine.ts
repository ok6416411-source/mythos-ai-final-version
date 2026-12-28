// Spiele-Engine: Mythos schreibt im HTML nur <script src="mythos-spiel.js"></script>. Hier wird die Engine fest
// eingesetzt – für Vorschau, Kopieren, Herunterladen und Teilen. So bekommt der Nutzer immer eine vollständige Datei.
import ENGINE from "@/lib/mythos-code-shared/gamekit.js?raw";
import { kit } from "@/lib/mythosKit";
import { onCopy } from "@/lib/copyText";

export const withGame = (html: string): string => kit.inlineGame(html, ENGINE);
onCopy(withGame);
