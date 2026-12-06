# Mythos AI auf dem iPhone

## IPA mit dem verbundenen GitHub-Projekt bauen

1. Den aktuellen Stand des Projekts mit GitHub synchronisieren lassen.
2. Im Repository **Actions → Build Mythos AI iPhone → Run workflow** öffnen und den synchronisierten Branch wählen.
3. Nach einem erfolgreichen Lauf unter **Artifacts → MythosAI-ipa** die ZIP herunterladen und entpacken. Sie enthält **MythosAI.ipa** mit dem vorhandenen Mythos-Logo.

Bei Änderungen an den iPhone-Quellen auf `main` oder `neu` startet der Lauf automatisch. Actions müssen im Repository aktiviert sein; macOS-Minuten unterliegen dem GitHub-Kontingent. Es sind keine geheimen API-Schlüssel für den unsignierten Build nötig.

Optional: Unter **Settings → Secrets and variables → Actions → Variables** die öffentliche Variable `MYTHOS_SITE_URL` auf eine andere veröffentlichte HTTPS-Website setzen. Ohne sie verwendet die App die aktuelle Mythos-Website. Änderungen an der Website erfordern keinen neuen IPA-Build, aber eine Veröffentlichung der Website.

## Installieren

Die IPA ist **unsigniert** und lässt sich nicht direkt durch Antippen installieren. Nutze **AltStore Classic und AltServer** von https://altstore.io auf einem Mac oder Windows-PC; installiere AltStore mit deiner Apple-ID und importiere dann die IPA auf dem iPhone. Mit einer kostenlosen Apple-ID muss die Signatur normalerweise alle sieben Tage erneuert werden. AltStore PAL ist kein Ersatz für diesen Sideload-Weg. Für App Store oder TestFlight sind ein Apple-Entwicklerkonto und ein separater signierter Build nötig.

## App-Verhalten

Die App verwendet denselben Chat, Login und dieselben Themes wie die Website. Statt doppelter Chat/Code-Tab-Leisten gibt es die Website-Navigation. Die Tastatur verkleinert ausschließlich den verfügbaren Chatbereich; die Kopfzeile bleibt oben. Das Eingabefeld wird beim Tippen einzeilig angeordnet (mehrzeiliger Text bleibt möglich), Hinweise darunter entfallen. Texteingaben sind mindestens 16 px groß, ohne das barrierefreie manuelle Zoomen abzuschalten.

## Noch auf einem echten iPhone prüfen

Nach dem Actions-Lauf anmelden, einen Chat öffnen, Tastatur ein-/ausblenden, schreiben, absenden und während einer Antwort hochscrollen. Auch Fotos, Mikrofon und externe Links prüfen. Ein Linux-Webbrowser kann weder die Apple-Tastatur noch die native IPA-Ausführung verifizieren. Die App benötigt Internet und das bestehende Backend; sie bringt keine unabhängige Offline-KI mit.