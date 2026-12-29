// Engines für Seiten, die Mythos baut: Spiele (mythos-spiel.js), Filme (mythos-film.js) und Websites (mythos-web.js).
// Das Modell schreibt nur Inhalt und Regeln und bindet die Datei ein. Hier wird die Engine fest eingesetzt – für Vorschau,
// Kopieren, Herunterladen, Teilen und Veröffentlichen. So bekommt der Nutzer immer eine vollständige Datei.
import ENGINE from "@/lib/mythos-code-shared/gamekit.js?raw";
import FILM from "@/lib/mythos-code-shared/filmkit.js?raw";
import MUSIC from "@/lib/mythos-code-shared/musikkit.js?raw";
import SITE from "@/lib/mythos-code-shared/sitekit.js?raw";
import { kit } from "@/lib/mythosKit";
import { onCopy } from "@/lib/copyText";

export const withGame = (html: string): string => kit.inlineGame(html, ENGINE, MUSIC + "\n" + FILM, SITE);
onCopy(withGame);
