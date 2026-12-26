// Hilfetexte. Jedes Kapitel: [Knopf, Überschrift, Text, wer es sieht]. „w“ = Blick auf Rolle und Gerät: {verwalter, kassierer, erfassen, anmeldung}.
const SKIZZE = `<svg viewBox="0 0 360 550" xmlns="http://www.w3.org/2000/svg" role="img" aria-labelledby="sk-t sk-d" class="skizze" font-family="system-ui,-apple-system,Segoe UI,Roboto,sans-serif">
<title id="sk-t">Wer redet mit wem</title>
<desc id="sk-d">Oben im Internet: die Online-Datenbank Google Firebase mit Servern in Frankfurt, GitHub mit dem Programm und WhatsApp. Unten die Handys der Kegelbrüder. GitHub verschickt über Google nur die Mitteilungen. WhatsApp ist nicht verbunden und dient nur als Botenweg für Einladungscodes und Quittungsfotos.</desc>
<defs><marker id="sk-p" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="var(--akzent,#1f7a37)"/></marker></defs>
<style>
.skizze .k{fill:var(--card,#fff);stroke:var(--line,#c9d4cb);stroke-width:1.5}.skizze .h{font-size:15px;font-weight:700;fill:var(--ink,#121a14)}.skizze .t{font-size:12px;fill:var(--mut,#5d6b60)}.skizze .l{stroke:var(--akzent,#1f7a37);stroke-width:2;fill:none}.skizze .lt{font-size:11.5px;fill:var(--akzent,#1f7a37);font-weight:600}.skizze .g{stroke-dasharray:5 4}.skizze .w{stroke-dasharray:5 4}.skizze .kt{font-size:11px;fill:var(--mut,#5d6b60)}.skizze .wo{fill:var(--line,#c9d4cb);fill-opacity:.3;stroke:var(--line,#c9d4cb);stroke-width:1.5;stroke-dasharray:6 5}.skizze .wi{fill:var(--card,#fff);stroke:var(--mut,#5d6b60);stroke-width:1.5}.skizze .ih{font-size:13px;font-weight:700;fill:var(--mut,#5d6b60)}.skizze .hy{fill:none;stroke:var(--ink,#121a14);stroke-width:1.6}
</style>
<rect class="wo" x="4" y="4" width="352" height="312" rx="18"/>
<path class="wi" d="M27 27.5h15a5 5 0 0 0 0-10a7 7 0 0 0-13.2-2.2a5.6 5.6 0 0 0-1.8 12.2z"/>
<text class="ih" x="54" y="26">Im Internet</text>
<rect class="k" x="18" y="44" width="324" height="140" rx="12"/>
<text class="h" x="180" y="67" text-anchor="middle">Google Firebase</text>
<text class="kt" x="180" y="83" text-anchor="middle">Online-Datenbank, Server in Frankfurt</text>
<text class="t" x="32" y="104">• Anmeldung: welches Gerät zu wem gehört</text>
<text class="t" x="32" y="120">• Kegelabende, Strafen, Zusagen, Ergebnisse</text>
<text class="t" x="32" y="136">• Kassenbuch, Zahlungen, Belegfotos</text>
<text class="t" x="32" y="152">• Regeln: wer was sehen und ändern darf</text>
<text class="t" x="32" y="173">Kostenloser Tarif, keine Zahlungsdaten hinterlegt.</text>
<path class="l" d="M180 186 V354" marker-start="url(#sk-p)" marker-end="url(#sk-p)"/>
<text class="lt" x="190" y="208">Daten lesen &amp; schreiben</text>
<text class="lt" x="190" y="223">verschlüsselt, Regeln prüfen</text>
<path class="l g" d="M93 236 V188" marker-end="url(#sk-p)"/>
<text class="lt" x="100" y="216">Mitteilungen</text>
<rect class="k" x="18" y="236" width="150" height="68" rx="12"/>
<text class="h" x="93" y="258" text-anchor="middle">GitHub</text>
<text class="t" x="93" y="276" text-anchor="middle">das Programm</text>
<text class="t" x="93" y="292" text-anchor="middle">keine Vereinsdaten</text>
<rect class="k w" x="192" y="236" width="150" height="68" rx="12"/>
<text class="h" x="267" y="258" text-anchor="middle">WhatsApp</text>
<text class="t" x="267" y="276" text-anchor="middle">Einladungscode</text>
<text class="t" x="267" y="292" text-anchor="middle">Fotos von Quittungen</text>
<path class="l" d="M56 304 V354" marker-end="url(#sk-p)"/>
<text class="lt" x="64" y="338">App &amp; Updates</text>
<path class="l g" d="M304 304 V354" marker-end="url(#sk-p)"/>
<text class="lt" x="296" y="338" text-anchor="end">von Hand</text>
<rect class="k" x="10" y="358" width="340" height="150" rx="12"/>
<g class="hy"><rect x="80" y="367" width="15" height="25" rx="3"/><path d="M85 388.5h5"/></g>
<text class="h" x="194" y="385" text-anchor="middle">Handys der Kegelbrüder</text>
<text class="t" x="24" y="409">• die App selbst (installiert)</text>
<text class="t" x="24" y="427">• Kopie der Daten für unterwegs ohne Netz</text>
<text class="t" x="24" y="445">• Belegfotos (nur beim Kassierer/Kegelvater)</text>
<text class="t" x="24" y="463">• PIN des Geräts, Anmeldung per Einladungscode</text>
<text class="t" x="24" y="485">Sicherungsdateien speichert der Kassierer</text>
<text class="t" x="24" y="500">selbst auf seinem PC (JSON, CSV, ZIP).</text>
<text class="kt" x="180" y="528" text-anchor="middle">GitHub schickt über Google nur die Mitteilungen.</text>
<text class="kt" x="180" y="542" text-anchor="middle">WhatsApp gehört nicht zur App, es ist nur ein Botenweg.</text>
</svg>`;
const absatz = t => `<p>${t}</p>`, titel = t => `<h4>${t}</h4>`;
const liste = (...l) => `<ul>${l.filter(Boolean).map(x => `<li>${x}</li>`).join("")}</ul>`, schritte = (...l) => `<ol>${l.map(x => `<li>${x}</li>`).join("")}</ol>`;
const SCHLIESSEN = titel("2. Browser schließen") + absatz("Noch <b>keinen Code</b> eingeben! Schließe den Browser ganz und öffne die App <b>über das neue Symbol</b> auf dem Startbildschirm.");
const ANMELDEN = wo => SCHLIESSEN + titel("3. Code eingeben") + absatz("Gib deinen Einladungscode ein. Danach bleibt das Handy angemeldet.") + wo;
const UPDATES = titel("Neue Version") + absatz("Gibt es etwas Neues, erscheint unten „Neue Version verfügbar“. Antippen, fertig. Deine Daten bleiben erhalten.");

const KAPITEL = [
  ["Android", "App aufs Handy holen – Android", () => titel("1. Installieren")
    + schritte("Den Link aus der WhatsApp-Nachricht in <b>Chrome</b> öffnen.", "Oben rechts auf die drei Punkte tippen.", "<b>„App installieren“</b> wählen – nicht „Zum Startbildschirm hinzufügen“, sonst bleibt die Browserleiste sichtbar.")
    + absatz("Das Installieren dauert bis zu einer Minute. Danach liegt das Symbol auf dem Startbildschirm.")
    + ANMELDEN(absatz("Starte die Kegelkasse immer über dieses Symbol. In einem anderen Browser bist du nicht angemeldet."))
    + titel("Kein Symbol zu sehen?") + schritte("Auf dem Startbildschirm von unten nach oben wischen.", "Im Suchfeld „Kegelkasse“ eingeben.", "Lange auf das Symbol drücken und „Zum Startbildschirm hinzufügen“ wählen.") + UPDATES],
  ["iPhone", "App aufs Handy holen – iPhone", () => titel("1. Installieren")
    + schritte("Den Link in <b>Safari</b> öffnen. In WhatsApp dazu lange auf den Link drücken und „In Safari öffnen“ wählen.", "Unten auf das Teilen-Symbol tippen (Quadrat mit Pfeil nach oben).", "<b>„Zum Home-Bildschirm“</b> wählen, dann „Hinzufügen“.")
    + ANMELDEN(absatz("Safari und die App merken sich ihre Anmeldung getrennt. Ein in Safari eingegebener Code ist verbraucht."))
    + titel("Gut zu wissen") + absatz("Öffnest du die App viele Wochen nicht, kann das iPhone die Anmeldung löschen. Dann einfach beim Kassierer einen neuen Code holen.") + UPDATES],
  ["Funktionen", "Was die App kann", w => titel("Die Reiter unten")
    + liste("<b>Kegelabend:</b> zu- und absagen, wer kommt, Strafen und Ergebnisse.", "<b>Mein Stand:</b> was du noch zahlen musst.", "<b>Einstellungen:</b> Mitteilungen und diese Hilfe.",
      w.erfassen && "<b>Erfassen:</b> Strafen aufschreiben. Siehe Hilfe → Erfassen.", w.verwalter && "<b>Kassenbuch:</b> nur für Kassierer und Kegelvater. Siehe Hilfe → Kasse.")
    + absatz("Mit den Pfeilen ‹ › oben blätterst du durch die Kegelabende: zurück zu allen früheren, nach vorn bis zu den nächsten zwei.")
    + titel("Beim Öffnen") + absatz("Die App zeigt den Abend, der vom Datum her am nächsten liegt.")
    + liste("Fehlt noch deine Antwort, ob du kommst, startet sie mit „Kegelabend“.", "Hast du den Stift, startet sie mit „Erfassen“.", "Sonst startet sie mit „Mein Stand“.")
    + titel("Zu- und Absagen") + absatz("Unter „Kegelabend“ antwortest du mit „Ich komme“, „Ich komme später“ oder „Ich kann nicht“. Danach siehst du, wer kommt.")
    + absatz("Mit „Ändern“ kannst du es dir jederzeit anders überlegen. Sagst du ab, giltst du an dem Abend als gefehlt.")
    + absatz("Das geht immer für die nächsten zwei Kegelabende. Wird ein Abend verschoben, wirst du neu gefragt.")
    + titel("Kegelabend") + liste("Je Strafe eine Spalte mit der Anzahl. Ganz rechts der Gesamtbetrag mit Beitrag.", "Wer da ist, sieht schon während des Abends den Zwischenstand. Alle anderen sehen das Ergebnis, sobald der Abend abgeschlossen ist.",
      "„Verlauf des Abends“ zeigt jede Eingabe mit Uhrzeit – und mit Namen, wer den Stift genommen, abgegeben und den Abend abgeschlossen hat.")
    + titel("So wird gerechnet") + liste("Beitrag + Strafen + 0,25-€-Spiel, aufgerundet auf volle Euro.", "Der Kegelkönig zahlt keinen Beitrag.", "Bei „Alle Neune“ zahlen alle anderen.", "Wer fehlt, zahlt den Beitrag und die höchste Strafe des Abends.", "Fällt der Abend aus, zahlt jeder nur den Beitrag.")
    + titel("Mein Stand") + liste("Ganz oben: alles, was noch offen ist – aufgeteilt in <b>bar beim Kassierer</b> (Kegelabende) und <b>aufs Konto</b> (Monatsbeiträge).",
      "Darunter jeder Abend und jede Zahlung mit dem Stand danach.", "Dann die <b>Monatsbeiträge</b>: was fällig ist und wann deine Überweisung ankam. Rot = offen, orange = teilweise bezahlt.")
    + absatz("Ein Guthaben wird nur mit den Kegelabenden verrechnet. Der Monatsbeitrag geht immer aufs Konto.")
    + absatz("Zahlungen trägt der Kassierer ein. Fehlt etwas, sprich ihn an.")
    + titel("Mitteilungen") + schritte("Einstellungen → Dieses Handy → „Mitteilungen“ einschalten.", "Die Frage des Handys mit „Erlauben“ beantworten.")
    + absatz("Du wirst zum Beispiel ans Zu- und Absagen erinnert. Ausschalten kannst du sie jederzeit an derselben Stelle.")
    + absatz("Auf dem iPhone geht das nur in der installierten App, ab iOS 16.4.")
    + titel("Ohne Internet") + absatz("Die App startet auch ohne Netz und zeigt den letzten bekannten Stand. Was du änderst, wird übertragen, sobald wieder Netz da ist. Oben rechts siehst du, wann zuletzt abgeglichen wurde.")],
  ["Erfassen", "Strafen aufschreiben", w => titel("Vor dem Kegeln")
    + schritte("Einstellungen → „Strafen erfassen“ einschalten.", "Reiter Erfassen → <b>„Ich schreibe heute“</b>. Damit hast du den „Stift“ – pro Abend schreibt nur einer.")
    + absatz("Nimm den Stift, <b>solange noch Netz da ist</b>. Danach kannst du auch ohne Internet weiterschreiben.")
    + titel("Am Abend") + liste("<b>Feld antippen</b> = eins mehr.", "<b>Vertippt?</b> Unten „− Abziehen“ einschalten (wird rot), Feld antippen, wieder ausschalten.", "<b>Name antippen</b> = gefehlt. Nochmal antippen = doch da.",
      "Wer abgesagt hat, steht schon als gefehlt da. Wer nicht geantwortet hat, gilt als da.", "<b>Kegelkönig</b> und <b>Arschkönig</b> oben auswählen.", "„+ Gast“ fügt bis zu fünf Gäste hinzu. Gäste zahlen ihre Strafen direkt bar.",
      "„Bildschirm an“ verhindert, dass das Handy ausgeht.")
    + titel("0,25-€-Spiel") + schritte("Höchstbetrag wählen und „Start“ tippen.", "Den Verlierer in der Spalte „Spiel“ antippen. Die Einsätze steigen von selbst: 0,25 / 0,50 / 0,75 …")
    + titel("Abend abschließen") + absatz("Tippe unten auf „Abend abschließen“. Es erscheint eine Kontrolle: wer da war, wer als gefehlt zählt und welche Könige ermittelt wurden. Mit „Jetzt abschließen“ sehen alle das Ergebnis, und der Abend ist gesperrt.")
    + liste("Ohne Netz wird der Abend abgeschlossen, sobald das Handy wieder Netz hat. Öffne dann kurz die App.", "Du gehst früher? „Stift abgeben“ – dann schreibt ein anderer weiter.", "Fehler entdeckt? Kassierer und Kegelvater können den Abend wieder öffnen."), w => w.erfassen],
  ["Kasse", "Kassenbuch", w => titel("Die vier Bereiche")
    + liste("<b>Offene Beträge:</b> was jedes Mitglied fürs Kegeln noch zahlen muss." + (w.kassierer ? " Zahlungen mit Datum eintragen. Name antippen = Verlauf, Gutschriften, Buchungen ändern." : " Name antippen = Verlauf."),
      "<b>Einnahmen/Ausgaben:</b> alles andere, z. B. Kegelbahn, Getränke, Geschenke." + (w.kassierer ? " Gästegeld ist eine Einnahme, bar, Kategorie „Gäste“." : ""), "<b>Konto:</b> jede Bewegung auf dem Vereinskonto mit dem Kontostand danach.", "<b>Jahresübersicht:</b> Zahlen je Kegeljahr und die Monatsbeiträge.")
    + absatz("Oben stehen immer Kasse (bar) und Konto. Passt etwas nicht zusammen, zeigt die App darunter einen roten Hinweis.")
    + (w.kassierer ? titel("Regeln beim Buchen") + liste("Beträge gehen mit Komma und mit Tausenderpunkt: 12,50 oder 1.500. Unklares nimmt die App nicht an.", "Das Datum muss nach dem Stichtag liegen und darf nicht in der Zukunft sein.", "Ab 1.000 € fragt die App nach.")
      + titel("Kontoauszug einlesen") + schritte("Im Online-Banking die Umsätze als <b>CSV</b> herunterladen. Spalten mit Kontonummern am besten löschen.", "Kassenbuch → Konto → ganz unten „CSV-Datei wählen“.", "Kennt die App eine Spalte nicht, ordnest du sie einmal zu. Das merkt sie sich.",
        "Bei jeder Zeile prüfen, was daraus wird, dann „Übernehmen“.")
      + absatz("Die Datei bleibt auf deinem Gerät. Übernommen werden nur Datum, Name, Verwendungszweck, Betrag und Saldo.")
      + absatz("Schon Eingelesenes und von Hand Eingetragenes wird erkannt – nichts entsteht doppelt. Danach vergleicht die App den Saldo mit dem Konto.") : "")
    + titel("Monatsbeiträge") + liste("Fällig ist jeder Monat. Der laufende Monat zählt mit.", w.kassierer && "Eintragen: in der Jahresübersicht ein Feld im Raster antippen. Mehr als ein Beitrag wird auf die ältesten offenen Monate verteilt.",
      "<b>Neue Mitglieder</b> zahlen ab dem Monat nach dem Eintritt. Ändern: Mitglieder → ✎.", "<b>Passive</b> zahlen ab dem nächsten Monat nichts mehr, bis sie wieder aktiv sind.",
      w.kassierer && "<b>Beitrag erhöhen:</b> Einstellungen → Beträge → „Neuer Monatsbeitrag“ mit dem Monat, ab dem er gilt. Frühere Monate bleiben unverändert.")
    + (w.kassierer ? titel("Kassenbericht (PDF)") + schritte("Jahresübersicht → beim Kegeljahr „Kassenbericht (PDF)“.", "Mit zwei Fingern oder − und + vergrößern. Gestrichelte Texte lassen sich antippen und ändern – das gilt nur bis zum Schließen.", "„Drucken / PDF“ tippen und im Druckfenster „Als PDF speichern“ wählen.")
      + absatz("Seite 1 sieht aus wie der bisherige Bericht mit den drei Unterschriften. Danach folgen die Übersicht für die Kassenprüfer und „Kegeljahr in Zahlen“.") : "")
    + titel("Zählhilfe") + absatz("Hinter dem Betrag „Kasse (bar)“ auf 🧮 tippen und je Schein und Münze die Anzahl eintragen. Die App vergleicht mit dem Stand. Gebucht wird nichts.")
    + titel("Belege") + liste(w.kassierer && "Bei jeder Buchung „Foto aufnehmen“ oder „Aus Galerie“. Das × am Foto gedrückt halten löscht es überall.", "Fotos werden erst beim Antippen von „laden“ geholt. Das spart Datenvolumen.",
      "Kassierer und Kegelvater sehen die Fotos. Mitglieder sehen nur, dass eine Quittung vorliegt.", "Jeder Beleg bekommt eine feste Nummer, z. B. 2027-B01. Sie steht bei der Buchung, im Kassenbericht und in der ZIP-Datei. Schreib sie am besten auf die Papierquittung.",
      "Ein Nachtrag bekommt die nächste freie Nummer. Nummern gelöschter Belege kommen nicht wieder. Ohne Internet folgt die Nummer, sobald wieder Netz da ist.")
    + titel("Gedankenspiel: Kasse auflösen") + absatz("Ganz unten in der Jahresübersicht: was jedes aktive Mitglied bekäme, wenn heute aufgelöst würde. Das ist auch der Einstand für ein neues Mitglied."), w => w.verwalter],
  ["Verwaltung", "Mitglieder, Termine, Geräte", w => titel("Neues Mitglied")
    + schritte("Einstellungen → Mitglieder → Namen eintragen, z. B. „Tom M.“.", "„Code senden“ tippen und den Text per WhatsApp verschicken.")
    + absatz("Name, Monatsbeitrag, aktiv oder passiv, neuer Code und Geräte: alles hinter dem ✎ des Mitglieds.")
    + absatz("Ein Code gilt einmal und höchstens 30 Tage. „Neuer Code“ meldet die alten Geräte des Mitglieds ab. Bei Kassierer und Kegelvater bleiben sie angemeldet, weil sie oft Handy und PC nutzen.")
    + titel("Handy verloren") + absatz("Einstellungen → Mitglieder und Geräte → ✎ → „Abmelden“ gedrückt halten. Das Gerät ist sofort gesperrt, und die App löscht dort ihre Daten, sobald es Netz hat.")
    + titel("Gedrückt halten") + absatz("Löschen, Abmelden und Rollen ändern geht nur, wenn du den Knopf gedrückt hältst, bis er voll ist. So passiert es nicht aus Versehen.")
    + titel("Termine") + liste("Mit den Pfeilen oben den Abend wählen, dann unter Einstellungen → Termine verschieben oder als ausgefallen markieren.", "Bekommt ein Abend ein neues Datum oder findet doch statt, werden alle neu gefragt, ob sie kommen.", "Bei einem ausgefallenen Abend zahlt jeder nur den Beitrag. Er zählt ab dem Tag des Abends.", "Neuer Rhythmus: gilt ab dem gewählten Datum. Abende davor bleiben.")
    + titel("Abend korrigieren") + schritte("Mit den Pfeilen zum Abend blättern.", "Reiter Erfassen → „Zum Korrigieren wieder öffnen“.", "Ändern und wieder abschließen.")
    + absatz("Es gelten die Mitglieder und Beträge von damals. Bis zum erneuten Abschließen sehen alle das alte Ergebnis.")
    + titel("Geräte-PIN") + liste("Einstellungen → Dieses Handy → PIN mit 4 bis 8 Ziffern festlegen. Jedes Gerät hat seine eigene.", "Sie sperrt das Kassenbuch und den geschützten Teil der Einstellungen.", "Gefragt wird nach jedem Öffnen und nach 10 Minuten ohne Bedienung.",
      "Vergessen? „Gerät abmelden“ gedrückt halten. Mit einem neuen Code geht es weiter, in der Cloud bleibt alles erhalten.")
    + (w.kassierer ? titel("Mitteilungen einstellen") + absatz("Einstellungen → Mitteilungen: Hauptschalter, Anlässe, Texte und Zeiten. Verschickt wird etwa einmal in der Stunde, zwischen Mitternacht und 8 Uhr nicht. Jede Mitteilung geht pro Abend nur einmal raus.")
      + absatz("Darunter kannst du mit „Neue Mitteilung“ <b>eigene</b> anlegen: Text, Zeitpunkt und Empfänger, z. B. alle, nur wer noch nicht geantwortet hat, nur wer etwas offen hat oder einzelne Mitglieder.")
      + titel("Beträge und Strafen") + absatz("Neue Beträge gelten für alle Abende, die noch nicht abgeschlossen sind. Abgeschlossene Abende ändern sich nie.")
      + titel("Jahresabschluss") + absatz("Einstellungen → Kegeljahr: nach der Versammlung das Datum eintragen. Danach beginnt das neue Kegeljahr.")
      + titel("Datensicherung") + liste("„Sicherung speichern“ einmal im Monat, am besten am PC. Es entstehen zwei Dateien: eine zum Wiedereinspielen (JSON) und eine Tabelle für Excel (CSV).", "Die Belegfotos sichert „Alle Belege speichern“ als ZIP.",
        "Lege sie an zwei Orten ab, z. B. PC und USB-Stick.", "Nach fünf Wochen erinnert die App.") : ""), w => w.verwalter],
  ["Sicherheit", "Sicherheit – einfach erklärt", w => titel("Wer redet mit wem?") + SKIZZE
    + titel("Wo liegen die Daten?") + absatz("In einer Datenbank bei Google, in einem Rechenzentrum in Frankfurt. Jedes Handy holt sich von dort den neuesten Stand. Alles wird verschlüsselt übertragen.")
    + titel("Was ist gespeichert?") + liste("<b>Ja:</b> Vornamen mit Anfangsbuchstaben, Strafen, Beträge, Zu- und Absagen, Zahlungen, Monatsbeiträge und Fotos von Quittungen.", "<b>Nein:</b> Kontonummern, Telefonnummern und E-Mail-Adressen.")
    + titel("Was kommt auf mein Handy?") + absatz("Nur, was du sehen darfst: dein eigener Stand mit deinen Zahlungen, die Ergebnisse der Abende, Termine, Namen und Zusagen. Was andere bezahlt haben oder noch schulden, wird gar nicht erst übertragen.")
    + titel("Wie weiß der Server, wer ich bin?") + absatz("Mit dem Code verknüpft er dein Handy mit deinem Namen. Bei jedem Zugriff prüft er: Welches Gerät ist das, wem gehört es, was darf er sehen? Mit Tricks am Handy kommt man daran nicht vorbei.")
    + titel("Was sehen die anderen von mir?") + absatz("Deine Strafen je Abend und deine Zusagen, wie früher beim Aushang. Ob du bezahlt hast, sehen nur Kassierer und Kegelvater.")
    + titel("Und die Quittungen?") + absatz("Die Fotos sehen nur Kassierer und Kegelvater. Bei deinen eigenen Gutschriften steht nur, dass ein Beleg da ist.")
    + titel("Warum geht die App auch ohne Netz?") + absatz("Dein Handy behält eine Kopie deiner Daten. Sobald wieder Netz da ist, gleicht es sich ab.")
    + titel("Was passiert, wenn jemand seine Rolle abgibt?") + absatz("Kassierer oder Kegelvater verlieren die Rechte sofort. Sobald ihr Handy Netz hat und die App geöffnet wird, löscht sie dort die Kassendaten.")
    + titel("Was kann die App nicht verhindern?") + absatz("Wer dein entsperrtes Handy in der Hand hat, sieht, was du siehst.")
    + titel("Dein Code") + absatz("Er gilt nur einmal, nur für dich und höchstens 30 Tage. Bitte nicht weitergeben. Sobald du ihn benutzt hast, ist er wertlos.")
    + titel("Handy verloren oder neu?") + absatz("Sag dem Kassierer oder dem Kegelvater Bescheid. Er meldet das alte Handy ab und schickt dir einen neuen Code. Sperre dein Handy immer mit PIN, Fingerabdruck oder Gesicht.")
    + titel("Kostet das etwas?") + absatz("Nein. Es läuft im kostenlosen Tarif, und es sind keine Zahlungsdaten hinterlegt.")
    + (w.verwalter ? `<p class="abschnitt">Genauer, für Kassierer und Kegelvater</p>` + titel("GitHub") + absatz("Liefert das Programm und verschickt stündlich die Mitteilungen über Google. Dafür ist dort ein geheimer Schlüssel hinterlegt, den man nicht direkt auslesen kann. Schreibrechte bei GitHub deshalb nur sehr sparsam vergeben. Vereinsdaten liegen bei GitHub nicht.")
      + titel("App Check") + absatz("Google prüft unsichtbar, ob ein Zugriff wirklich aus unserer App kommt. Zuerst wird nur beobachtet, ab Mitte Januar 2027 wird Fremdes abgewiesen.")
      + titel("Feste Regeln auf dem Server") + liste("Strafen schreibt nur, wer den Stift hat. Nach dem Abschließen ist der Abend gesperrt, auch für den Schreiber.", "Jeder ändert nur seine eigene Zusage.", "Ins Kassenbuch schreibt nur der Kassierer.", "Ohne gültigen Code kommt niemand hinein.")
      + titel("Mitteilungen") + absatz("Je Handy wird eine Empfangsadresse gespeichert – nur, wenn jemand Mitteilungen einschaltet. Ist das Handy abgemeldet, wird nichts mehr geschickt.")
      + titel("Rückfragen?") + absatz("Kontonummern werden beim Einlesen des Kontoauszugs verworfen. Die Datensicherung liegt nur bei dir, nicht im Internet.")
      + titel("Gespeicherte Dateien") + absatz("Sicherungen, Kassenberichte, Beleg-ZIPs und Kontoauszüge, die du selbst gespeichert hast, kann die App nicht löschen. Bei einer Übergabe weitergeben und auf deinen Geräten löschen.")
      + titel("Ausgesperrt?") + liste("<b>Vorbeugen:</b> immer zwei Geräte anmelden, z. B. Handy und PC.", "Hat der andere von euch beiden noch Zugang, schickt er dir einen neuen Code.")
      + absatz("Kommt niemand mehr hinein, hilft das Google-Konto, mit dem Firebase eingerichtet wurde:") + schritte("Am PC console.firebase.google.com öffnen → Projekt → Firestore → Daten.", "In der Sammlung „mitglieder“ dein Mitglied suchen und die Dokument-ID kopieren.", "In der Sammlung „codes“ ein Dokument anlegen. Dokument-ID: 12 Großbuchstaben und Ziffern in drei Vierergruppen, z. B. AB3D-7KQM-X2PW.", "Feld <b>m</b> (Typ string): die kopierte Dokument-ID. Feld <b>z</b> (Typ number): 9999999999999", "In der App mit diesem Code anmelden. Danach ist er verbraucht.") : "")],
  ["Rollen", "Wer darf was?", () => titel("Jedes Mitglied") + liste("Zu- und absagen", "„Wer kommt?“ und Ergebnisse sehen", "Eigenen Stand und eigene Monatsbeiträge sehen", "Stift nehmen und Strafen erfassen", "Den laufenden Abend live sehen, wenn man da ist")
    + titel("Kegelvater, zusätzlich") + liste("Stand und offene Beträge aller, Kassenbuch und Konto ansehen", "Belegfotos ansehen und herunterladen", "Stift übernehmen, abgeschlossenen Abend wieder öffnen", "Mitglieder, Codes, Geräte und Termine verwalten", "Beide Rollen neu vergeben (Vertretung)")
    + titel("Kassierer, zusätzlich") + liste("Zahlungen, Ausgaben und Kassenstand eintragen, Kontoauszug einlesen", "Belegfotos anhängen und löschen", "Jahresabschluss und Kassenbericht (PDF)", "Mitteilungen einstellen", "Beträge und Strafen ändern, Abend löschen", "Datensicherung speichern und einspielen", "Beide Rollen neu vergeben")
    + absatz("Es gibt genau einen Kassierer und höchstens einen Kegelvater. Der Server prüft die Rechte bei jedem Zugriff.")],
  ["Versionen", "Versionen", w => { const eintraege = l => `<ul class="versionen">${l.map(([nr, datum, text]) => `<li><b>Version ${nr}</b> <small>${datum}</small><br>${text}</li>`).join("")}</ul>`;
    return (VERSIONEN.length ? eintraege(VERSIONEN) : absatz("Die App ist noch in der <b>Testphase</b>. Mit dem Start für alle beginnt hier <b>Version 1.0</b>. Ab dann steht hier, was sich geändert hat."))
      + titel("So wird gezählt") + liste("Kleine Verbesserungen: 1.0 → 1.1", "Größere Neuerungen: 1.x → 2.0")
      + titel("Testphase") + eintraege([["Server 1 bis Server " + (/server(\d+)/.exec(w.version) || ["", "…"])[1], "ab Dezember 2026", "Mit Online-Datenbank: Funktionen testen und Bedienung verbessern, zuerst nur mit Kassierer und Schriftführer."],
        ["Test 1 bis Test 20", "November bis Dezember 2026", "Ideen sammeln und erste Tests ohne Internet, nur auf dem Handy des Kassierers."]])
      + `<p class="hint">Diese Version: ${w.version}</p>`; }],
  ["Über", "Über die App", () => absatz("<b>Kegelkasse mobil</b><br>Für den <b>KC Kegelbomber 2008 n.e.V.</b>, Langeneicke.") + absatz("Von Grund auf selbst entwickelt von <b>Matthias Mattenklotz</b>, zusammen mit Claude (KI von Anthropic).") + absatz("Seit Dezember 2026.<br>Kostenlos, ohne Werbung, nur für den Verein.")]
];
// Versionsverlauf ab dem Start für alle, neueste oben: [Nummer wie "1.0", Datum, „Was ist neu?“]
const VERSIONEN = [];

// Knöpfe und offenes Kapitel. Auf der Anmeldeseite nur, was dort hilft.
export function hilfe(offen, w) {
  const l = KAPITEL.filter(k => w.anmeldung ? ["Android", "iPhone", "Sicherheit"].includes(k[0]) : !k[3] || k[3](w)), k = l.find(x => x[0] === offen);
  return `<h2>Hilfe</h2><div class="hilfeknoepfe">${l.map(([n]) => `<button class="btn2" data-cmd="hilfe" data-k="${n}" aria-pressed="${n === offen}">${n}</button>`).join("")}</div>`
    + (k ? `<div class="hilfe"><h3>${k[1]}</h3>${k[2](w)}</div>` : "");
}
