import * as fb from "./firebase.js";
import * as T from "./termine.js";
import * as R from "./rechnen.js";
import {hilfe} from "./hilfe.js";

/* GRUNDREGEL für jede neue Version: Daten bleiben abwärtskompatibel.
   Nur neue Felder ergänzen, bestehende nie umbenennen, umdeuten oder löschen.
   Alte Versionen müssen neue Daten ignorieren können; Versionen dürfen übersprungen werden.
   Ist ein Bruch unvermeidbar: vorher mit Matthias absprechen.
   Aufbau: rechnen.js = alle Beträge (ohne Bildschirm, einzeln geprüft) · termine.js = Kegelabende · hilfe.js = Texte ·
   konto.js, bericht.js, sicherung.js = erst geladen, wenn sie gebraucht werden · app.js = Anzeige, Bedienung, Verbindung. */

/* ===== Grundeinstellungen ===== */
const VERSION = "2027-02-server20";
const FB_CONFIG = {
  apiKey: "AIzaSyBjpgjghZurItolUqXffRSgXXw7j4cXnhU",
  authDomain: "kegelbomber2008-ea37d.firebaseapp.com",
  projectId: "kegelbomber2008-ea37d",
  storageBucket: "kegelbomber2008-ea37d.firebasestorage.app",
  messagingSenderId: "756764227857",
  appId: "1:756764227857:web:704515493e91d7a2dff4b0"
};
const APP_LINK = "https://kegelbomber2008.github.io/kegelkasse/";
// Öffentliche Schlüssel (keine Geheimnisse): App Check (reCAPTCHA Enterprise) und Web-Push
const APPCHECK_SCHLUESSEL = "6LfFSE4uAAAAANCo5ihynCF3xmrlybjpfO1nnC5O";
const PUSH_SCHLUESSEL = "BF3s-D53Au0D5PqiBJf8WmaQ62y9vFzPDotpvfKSVAtnbmeO1cWeWUe5VbRkqMK6UIAOj2PWTCpCm0W6Kx1lrcA";
const LOKAL = {ich: "kk-ich", geraet: "kk-test-geraet", wach: "kk-test-wach", sicherung: "kk-sicherung", kbAnsicht: "kk-kb-ansicht", pin: "kk-pin", zaehlung: "kk-zaehlung", csvSpalten: "kk-csv-spalten", voll: "kk-voll", daten: "kk-daten", leeren: "kk-leeren", versuch: "kk-leer-versuch"};
const STANDARD_MITGLIEDER = ["Niklas H.", "Benedikt L.", "Philipp G.", "Marvin F.", "Daniel S.", "Matthias M.", "Christopher K.",
  "Fabian B.", "Felix R.", "Philipp K.", "Hendrik D.", "Bernhard S.", "Dennis L."];
const ZUSAGE = {ja: "Ich komme", spaet: "Ich komme später", nein: "Ich kann nicht"};
const CODE_TAGE = 30, SICHERUNG_TAGE = 35, GROSSER_BETRAG = 1000;

/* ===== Hilfsfunktionen ===== */
const {istObjekt, zahl, ganz, rund, letztes, komma, eur, euro, kurz, datumText, kurzDatum, monatText, monatName, betrag, GAESTE, TITEL, WEG} = R;
const {schluessel, ausSchluessel, istTag} = T;
const $ = id => document.getElementById(id);
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const KURZ = {"Klingelband": "Klingel", "Kegeln vergessen": "Verg."};
const kopf = n => esc(KURZ[n] || (n.length > 9 ? n.split(/\s+/).pop().slice(0, 8) + "." : n));
const neueId = (pre = "m") => pre + Date.now().toString(36).slice(-4) + Math.random().toString(36).slice(2, 6);
const uhr = t => new Date(t).toLocaleTimeString("de-DE", {hour: "2-digit", minute: "2-digit"}) + " Uhr";
const tagAus = t => datumText(schluessel(new Date(zahl(t))));
const zeitpunkt = t => tagAus(t) + " um " + uhr(t);
const mehr = (n, eins, viele) => `${n} ${n === 1 ? eins : viele}`;
const ohnePunkt = n => esc(n.replace(/\.$/, ""));                               // „von Niklas H“ vor einem Satzpunkt
function namensBreite(namen) {
  const c = namensBreite.c || (namensBreite.c = document.createElement("canvas").getContext("2d"));
  c.font = `700 ${innerWidth > 345 ? 15 : 13.5}px ` + getComputedStyle(document.body).fontFamily;
  return Math.ceil(Math.max(70, ...namen.map(n => c.measureText(n).width))) + 12;
}
const mitTimeout = (p, ms) => Promise.race([p, new Promise((_, nein) => setTimeout(() => nein(new Error("Zeitüberschreitung")), ms))]);

/* ===== Fehler abfangen: nie eine leere Seite ===== */
const fehlerLeise = e => { if (window.console) console.warn(e); };
function fehler(err) {
  if (window.console) console.error(err);
  zeigeStatus("Fehler – bitte App neu öffnen", true);
}
window.addEventListener("error", e => fehler(e.error || e.message));
window.addEventListener("unhandledrejection", e => fehler(e.reason));
const sicher = fn => function () {
  try { const r = fn.apply(this, arguments); if (r && r.catch) r.catch(fehler); } catch (err) { fehler(err); }
};
function laden(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
function ablegen(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) { zeigeStatus("Speicher voll?", true); } }

/* ===== Zustand ===== */
let geraet = Object.assign({erfassen: false, kassenbuch: true}, istObjekt(laden(LOKAL.geraet)) ? laden(LOKAL.geraet) : {});
let uid = null, ich = null;                                                    // ich = {m: Mitglieds-Id}
let stamm = null, mitgliederDocs = [];
let cur = null, tab = "stand";
let zusagen = {}, stift = null, live = null, liveRoh = null, liveGesperrt = false, ergebnis = null;
let geladen = {}, abendLangsam = false;                                        // je Teil des Abends: 0 fehlt noch, 1 aus dem Gerätespeicher, 2 vom Server
let buchungen = [], kasseStart = null, alleErgebnisse = [], kassenLauf = [], kassenFuer = "", kasseGeladen = {}, kasseLangsam = false;
let minus = false, wachAn = !!laden(LOKAL.wach), sperre = null, hilfeOffen = "", verlaufOffen = false, verlauf = null, zusageAendern = false;
let verwaltung = null, anmeldeFehler = "", anmeldeModus = "code", meldetAn = false;   // meldetAn: Code-Eingabe oder Einrichtung läuft gerade
const sync = {offen: 0, letzter: null, abgelehnt: false, verloren: false};     // verloren: eine Änderung wurde endgültig nicht angenommen

/* ===== Daten und Rechnen: kurze Wege zum Rechenkern ===== */
const heute = () => schluessel(new Date());
const D = () => ({stamm, mitglieder: mitgliederDocs, ergebnisse: alleErgebnisse, buchungen, kasseStart, heute: heute()});
const termine = () => stamm && istObjekt(stamm.termine) ? stamm.termine : R.STANDARD.termine;
const plaetze = () => T.plaetze(termine(), heute()), tagVon = slot => T.tagVon(termine(), slot), ausgefallen = slot => T.ausgefallen(termine(), slot);
const kommend = slot => tagVon(slot) >= heute(), abstimmbar = slot => T.naechsteAbende(termine(), heute()).includes(slot);
const kassenStart = () => R.kassenStart(stamm), abschluesse = () => R.abschluesse(stamm), kegeljahr = tag => R.kegeljahr(stamm, tag);
const alleMitglieder = () => R.alleMitglieder(D()), aktive = () => R.aktive(D()), nameVon = id => R.nameVon(D(), id);
const monatJetzt = () => heute().slice(0, 7), monatsbeitrag = () => R.beitragIm(stamm, monatJetzt()), mitMonatsbeitrag = () => R.mitMonatsbeitrag(stamm);
const buchungText = b => R.buchungText(D(), b);
// Rollen: genau ein Kassierer, höchstens ein Kegelvater (Vertretung), alle anderen Mitglieder
const meinDoc = () => (ich && mitgliederDocs.find(x => x.id === ich.m)) || {};
const istKassierer = () => !!meinDoc().kassierer, istVerwalter = () => istKassierer() || !!meinDoc().kegelvater;
const rolleVon = m => m.kassierer ? "Kassierer" : m.kegelvater ? "Kegelvater" : "";
const finde = rolle => mitgliederDocs.find(m => rolleVon(m) === rolle);
const stiftBeiMir = () => !!stift && stift.uid === uid;
const grundlage = (a = live) => R.grundlageHeute(D(), a, zusagen, ausgefallen(cur) != null);
// Woher kommen die Zahlen des gewählten Abends?
function quelle() {
  if (ergebnis && (ergebnis.ausgefallen || ausgefallen(cur) == null)) return {art: "ergebnis", a: R.normAbend(ergebnis), conf: R.grundlage(ergebnis) || grundlage(null), e: ergebnis};
  if (ausgefallen(cur) != null) return {art: "ausgefallen", a: R.normAbend(), conf: grundlage(null)};
  return live ? {art: "live", a: live, conf: grundlage()} : null;
}

/* ===== Schreiben ===== */
const INC = n => ({__inc: n}), DEL = {__del: true};
function serverForm(o) {
  if (!istObjekt(o)) return o;
  if (o.__inc != null) return fb.plus(o.__inc);
  if (o.__del) return fb.weg();
  return Object.fromEntries(Object.keys(o).map(k => [k, serverForm(o[k])]));
}
// Jede Änderung wird gezählt, bis der Server sie bestätigt hat. Ohne Netz wartet sie auf dem Gerät – auch über einen Neustart hinweg.
function merkeSchreiben(p) {
  sync.offen++; zeigeStatus();
  return p.then(() => { sync.letzter = Date.now(); }, e => {
    sync.verloren = true; zeigeStatus(e && e.code === "permission-denied" ? "Keine Berechtigung – nicht gespeichert" : "Speichern fehlgeschlagen", true);
    throw e;
  }).finally(() => { sync.offen--; zeigeStatus(); });
}
// Wartet noch etwas aus einer früheren Sitzung? Dann ehrlich anzeigen, bis es beim Server ist.
function altesSenden() {
  let fertig = false, zaehlt = false; const ende = () => { fertig = true; if (zaehlt) { zaehlt = false; sync.offen--; zeigeStatus(); } };
  fb.allesGesendet().then(ende, ende); setTimeout(() => { if (!fertig) { zaehlt = true; sync.offen++; zeigeStatus(); } }, 2500);
}
const ohneFehler = p => p.catch(() => {});
const speichern = schritte => ohneFehler(merkeSchreiben(fb.gemeinsam(schritte)));
const stammAendern = patch => speichern([["set", "verein/stamm", serverForm(patch)]]);
let letzteEintraege = [], eigeneOffen = false;
const verlaufEintrag = (slot, t) => ["set", `abende/${slot}/verlauf/${neueId("e")}`, {z: Date.now(), t, m: ich.m}, false];
// Eintrag am laufenden Abend: gilt sofort auf dem Bildschirm, damit auch schnelles Tippen immer mit dem neuesten Stand rechnet
function abendAendern(patch, text) {
  if (!stiftBeiMir()) return zeigeStatus("Du hast den Stift nicht mehr", true);
  kontrolle = 0;
  const schritte = [["set", "abende/" + cur, serverForm(patch)]];
  if (text) { letzteEintraege = [{z: Date.now(), t: text}].concat(letzteEintraege).slice(0, 3); schritte.push(verlaufEintrag(cur, text)); }
  liveRoh = R.anwenden(liveRoh || {status: "offen"}, patch); live = R.normAbend(liveRoh); eigeneOffen = true;
  speichern(schritte); render();
}

/* ===== Teilen ===== */
async function teilen(knopf, text, files) {
  try {
    if (files && files.length && navigator.canShare && navigator.canShare({files})) await navigator.share({text, files});
    else if (navigator.share) await navigator.share({text});
    else { await navigator.clipboard.writeText(text); knopf.textContent = "Kopiert – in WhatsApp einfügen"; return true; }
    knopf.textContent = "Geteilt";
    return true;
  } catch (e) {
    if (e && e.name === "AbortError") { knopf.textContent = "Abgebrochen"; return null; }
    if (!files) { await kopieren(knopf, text); if (knopf.textContent === "Kopiert") knopf.textContent = "Kopiert – in WhatsApp einfügen"; }
    return false;
  }
}
async function kopieren(knopf, text) {
  try { await navigator.clipboard.writeText(text); knopf.textContent = "Kopiert"; }
  catch (e) {
    const ta = document.createElement("textarea"); ta.value = text; ta.style.cssText = "position:fixed;opacity:0";
    document.body.append(ta); ta.select();
    knopf.textContent = document.execCommand("copy") ? "Kopiert" : "Kopieren nicht möglich"; ta.remove();
  }
}
// Dateien speichern – am PC je ein „Speichern unter“ mit Ordnerwahl, am Handy zusammen teilen (z. B. an sich selbst), sonst als Download. false = abgebrochen
async function speichereDateien(knopf, dateien) {
  if (window.showSaveFilePicker && !/Android|iPhone|iPad/i.test(navigator.userAgent)) {
    for (const d of dateien) {
      try {
        const h = await window.showSaveFilePicker({id: "kegelkasse", suggestedName: d.name, types: [{description: "Kegelkasse-Datei", accept: {[d.typ]: ["." + d.name.split(".").pop()]}}]});
        const w = await h.createWritable(); await w.write(new Blob([d.inhalt], {type: d.typ})); await w.close();
      } catch (e) { if (e && e.name === "AbortError") { knopf.textContent = "Abgebrochen"; return false; } datei(d.name, d.inhalt, d.typ); }
    }
    return true;
  }
  const files = dateien.map(d => new File([d.inhalt], d.name, {type: d.typ}));
  const geteilt = navigator.canShare && navigator.canShare({files}) && await teilen(knopf, dateien.map(d => d.name).join(", "), files);
  if (geteilt || geteilt === null) return !!geteilt;
  dateien.forEach(d => datei(d.name, d.inhalt, d.typ)); return true;
}
function datei(name, inhalt, typ) {
  const a = document.createElement("a"), url = URL.createObjectURL(new Blob([inhalt], {type: typ}));
  a.href = url; a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

/* ===== Kopf: Datum und Abgleich ===== */
// Ist der Kopf weggescrollt, erscheint eine Meldung zusätzlich unten über der Leiste
function einblenden(text, rot) {
  let h = $("hinweis"); if (!h) { h = document.createElement("div"); h.id = "hinweis"; h.setAttribute("role", "status"); document.body.append(h); }
  h.textContent = text; h.className = "da" + (rot ? " rot" : ""); clearTimeout(einblenden.t); einblenden.t = setTimeout(() => { h.className = ""; }, 4000);
}
function zeigeStatus(text, rot) {
  const s = $("status"); if (!s) return;
  if (text && scrollY > 60) einblenden(text, rot);
  if (text) { s.textContent = text; s.classList.toggle("rot", !!rot); clearTimeout(zeigeStatus.t); zeigeStatus.t = setTimeout(() => { zeigeStatus.t = null; zeigeStatus(); }, 6000); return; }
  if (zeigeStatus.t) return;                                                   // eine Meldung bleibt 6 Sekunden stehen
  s.classList.toggle("rot", sync.abgelehnt || sync.verloren);
  if (sync.abgelehnt) { s.textContent = "Server lehnt ab – App neu öffnen"; return; }
  if (!uid || !ich) { s.textContent = "Nicht angemeldet"; return; }
  const online = navigator.onLine;
  if (sync.verloren) s.textContent = "Nicht alles gespeichert – bitte prüfen";
  else if (sync.offen > 0) s.textContent = online ? "Wird übertragen …" : `Offline – ${sync.offen} ${sync.offen > 1 ? "Änderungen warten" : "Änderung wartet"}`;
  else if (sync.letzter) s.textContent = (online ? "Abgeglichen " : "Offline – Stand ") + uhr(sync.letzter);
  else s.textContent = online ? "Verbinde …" : "Offline";
}
setInterval(() => zeigeStatus(), 30000);
window.addEventListener("online", () => { zeigeStatus(); if (liveGesperrt) beobachteAbend(); });
window.addEventListener("offline", () => zeigeStatus());

/* ===== Beobachten: nur was gerade gebraucht wird (spart Daten) ===== */
let abbestellen = [], abendAbbestellen = [], abendLauf = null, versuchTimer = null, langsamTimer = null;
const angekommen = m => { if (m && !m.ausCache && !m.wartet) sync.letzter = Date.now(); };
const beenden = l => { l.forEach(f => f()); l.length = 0; };
let renderGeplant = false;
function planeRender() {
  if (renderGeplant) return; renderGeplant = true;
  requestAnimationFrame(() => { renderGeplant = false; render(); });
}
function beobachteGrund() {
  beenden(abbestellen);
  abbestellen.push(fb.beobachten("verein/stamm", (d, m) => { stamm = d; angekommen(m); if (d) sync.abgelehnt = false; if (!cur && d) wechsleAbend(T.naechstliegenderAbend(termine(), heute())); planeRender(); }, verweigert));
  abbestellen.push(fb.beobachteListe("mitglieder", (l, m) => { mitgliederDocs = l; angekommen(m); planeRender(); if (!m.ausCache && !m.wartet) rollePruefen(); }, verweigert));
}
const abendDa = () => ["zusagen", "stifte", "ergebnisse", "abende"].every(k => geladen[k]);
function wechsleAbend(slot) {
  cur = slot; kontrolle = 0; zusagen = {}; stift = null; live = null; liveRoh = null; ergebnis = null; liveGesperrt = false; eigeneOffen = false; verlauf = null; verlaufOffen = false;
  letzteEintraege = []; zusageAendern = false; geladen = {}; abendLangsam = false; vergiss("t-");
  beenden(abendAbbestellen); clearTimeout(langsamTimer);
  if (!ich) return;
  langsamTimer = setTimeout(() => { if (!abendDa()) { abendLangsam = true; planeRender(); } }, 500);
  const hoere = (art, fn) => abendAbbestellen.push(fb.beobachten(art + "/" + slot, (d, m) => { geladen[art] = Math.max(geladen[art] || 0, m.ausCache ? 1 : 2); angekommen(m); fn(d); planeRender(); },
    e => { geladen[art] = 2; verweigert(e); planeRender(); }));
  hoere("zusagen", d => { zusagen = d || {}; if (liveGesperrt) beobachteAbend(); });
  hoere("stifte", d => { const vorher = stiftBeiMir(); stift = d; if (liveGesperrt || vorher !== stiftBeiMir()) beobachteAbend(); });
  hoere("ergebnisse", d => { ergebnis = d; });
  beobachteAbend(); planeRender();
}
// Live-Stand nur für Anwesende, Schriftführer und Kassierer – der Server entscheidet
function beobachteAbend() {
  if (abendLauf) { abendLauf(); abendLauf = null; }
  const slot = cur; liveGesperrt = false;
  abendLauf = fb.beobachten("abende/" + slot, (d, m) => {
    if (slot !== cur) return;
    geladen.abende = Math.max(geladen.abende || 0, m.ausCache ? 1 : 2); angekommen(m);
    if (m.wartet && eigeneOffen && liveRoh) return;                            // Echo der eigenen, noch nicht bestätigten Einträge: der Bildschirm ist schon weiter
    eigeneOffen = false; liveRoh = d; live = d ? R.normAbend(d) : null; planeRender();
  }, () => { if (slot !== cur) return; geladen.abende = 2; live = null; liveRoh = null; liveGesperrt = true; planeRender(); nochmalVersuchen(slot); });
}
// Am Kegeltag: Wer zugesagt hat, fragt alle 30 s nach, ob es schon etwas zum Mitlesen gibt
function nochmalVersuchen(slot) {
  clearTimeout(versuchTimer);
  if (tagVon(slot) !== heute()) return;
  versuchTimer = setTimeout(() => {
    if (slot !== cur || !liveGesperrt || ergebnis || !ich) return;
    if (["ja", "spaet"].includes(zusagen[ich.m]) && navigator.onLine && document.visibilityState === "visible") beobachteAbend(); else nochmalVersuchen(slot);
  }, 30000);
}
// Kassendaten erst laden, wenn sie gebraucht werden. Mitglieder bekommen nur ihre eigenen Buchungen.
function beobachteKasse() {
  const fuer = ich.m + (istVerwalter() ? "+alle" : "");
  if (kassenFuer === fuer) return;
  stoppeKasse(); kassenFuer = fuer; if (istVerwalter()) ablegen(LOKAL.daten, "alle"); else if (!laden(LOKAL.daten)) ablegen(LOKAL.daten, "eigene");
  const hoere = (name, fn) => [(d, m) => { kasseGeladen[name] = Math.max(kasseGeladen[name] || 0, m.ausCache ? 1 : 2); fn(d, m); angekommen(m);
    if (kasseDa(2)) ablegen(LOKAL.voll, fuer); planeRender(); }, verweigert];
  kassenLauf.push(fb.beobachteListe("ergebnisse", ...hoere("ergebnisse", l => { alleErgebnisse = l; })));
  kassenLauf.push(fb.beobachteListe("buchungen", ...hoere("buchungen", (l, m) => { buchungen = l.map(R.normBuchung); if (!m.ausCache && !m.wartet) setTimeout(belegeNummerieren, 0); }), ...(istVerwalter() ? [] : ["m", ich.m])));
  if (istVerwalter()) kassenLauf.push(fb.beobachten("kasse/start", ...hoere("start", d => { kasseStart = d; })));
  setTimeout(() => { if (kassenFuer === fuer && !kasseDa()) { kasseLangsam = true; planeRender(); } }, 2500);
}
// Beträge erst zeigen, wenn alles da ist. Der Gerätespeicher reicht, wenn er schon einmal vollständig war – oder wenn der Server nicht antwortet.
const kasseDa = (stufe = kasseLangsam || !navigator.onLine || laden(LOKAL.voll) === kassenFuer ? 1 : 2) => ["ergebnisse", "buchungen"].concat(istVerwalter() ? ["start"] : []).every(k => kasseGeladen[k] >= stufe);
function stoppeKasse() { beenden(kassenLauf); kassenFuer = ""; buchungen = []; kasseStart = null; alleErgebnisse = []; kasseGeladen = {}; kasseLangsam = false; }

// Der Server verweigert den Zugriff. Ist dieses Gerät abgemeldet worden – oder lehnt der Server gerade alles ab (z. B. App Check)?
let pruefeZugriff = false, stoerungen = 0;
async function verweigert(e) {
  fehlerLeise(e);
  if (!ich || pruefeZugriff) return; pruefeZugriff = true;
  let warten = Math.min(300000, 5000 * 2 ** stoerungen++);                     // bei wiederholter Störung immer seltener nachfragen
  setTimeout(() => { stoerungen = 0; }, 900000);
  try { if (e && e.code === "permission-denied" && !await fb.lesen("geraete/" + uid)) return abmelden("Dieses Gerät ist nicht mehr angemeldet. Bitte beim Kassierer einen neuen Code anfordern."); }
  catch (x) { if (x && x.code === "permission-denied") { sync.abgelehnt = true; zeigeStatus(); } warten = Math.max(warten, 60000); }
  finally { pruefeZugriff = false; }
  setTimeout(() => { if (!ich) return; beobachteGrund(); stoppeKasse(); if (cur) wechsleAbend(cur); planeRender(); }, warten);     // Rechte geändert oder Störung: neu verbinden
}
function abmelden(text) {
  const war = ich || laden(LOKAL.ich);
  beenden(abbestellen); beenden(abendAbbestellen); if (abendLauf) { abendLauf(); abendLauf = null; } stoppeKasse();
  ich = null; cur = null; stamm = null; mitgliederDocs = []; verwaltung = null; geladen = {}; ablegen(LOKAL.ich, null);
  if (war) return leerNeuStarten(text);                                        // alles von diesem Gerät löschen
  if (text) anmeldeFehler = text;
  anmeldeModus = "code"; planeRender();
}

/* ===== Kopie der Daten auf diesem Gerät löschen: beim Abmelden und wenn jemand seine Rolle abgibt ===== */
// Das geht nur, bevor die Verbindung zur Datenbank steht. Deshalb: merken, neu laden, dann als Erstes löschen.
function leerNeuStarten(text) { ablegen(LOKAL.leeren, {text: text || ""}); location.reload(); }
async function speicherAufraeumen() {
  const l = laden(LOKAL.leeren), rest = laden(LOKAL.daten); if (!l && !(rest && !laden(LOKAL.ich))) return;
  ablegen(LOKAL.leeren, null);                                                 // zuerst weg damit: So kann daraus nie eine Schleife werden
  let leer = false;
  for (let i = 0; i < 3 && !leer; i++) { try { await mitTimeout(fb.speicherLeeren(), 3000); leer = true; } catch (e) { fehlerLeise(e); await new Promise(ok => setTimeout(ok, 400)); } }   // scheitert, solange die App in einem zweiten Fenster offen ist
  await fotoAktion("readwrite", s => s.clear()).catch(() => {});
  ["voll", "zaehlung", "csvSpalten", "kbAnsicht", "sicherung", "pin", "daten"].forEach(k => ablegen(LOKAL[k], null));
  if (!leer) ablegen(LOKAL.daten, rest || "alle");                              // beim nächsten Öffnen nochmal versuchen
  if (window.caches) caches.delete("kk-geteilt").catch(() => {});
  if (l && l.text) { if (laden(LOKAL.ich)) setTimeout(() => zeigeStatus(l.text), 2500); else anmeldeFehler = l.text; }
}
// War dieses Gerät Kassierer oder Kegelvater und ist es (vom Server bestätigt) nicht mehr? Erst alles Offene senden, dann löschen.
let raeumtAuf = false;
async function rollePruefen() {
  if (raeumtAuf || !ich || !meinDoc().id || istVerwalter() || laden(LOKAL.daten) !== "alle" || Date.now() - zahl(laden(LOKAL.versuch)) < 36e5) return;
  raeumtAuf = true;
  try { await mitTimeout(fb.allesGesendet(), 20000); } catch (e) { raeumtAuf = false; return; }        // nächster Versuch bei der nächsten Änderung oder beim nächsten Öffnen
  ablegen(LOKAL.versuch, Date.now()); leerNeuStarten("Rolle abgegeben – die Kassendaten auf diesem Gerät sind gelöscht");
}

/* ===== Belegnummern: einmal vergeben, nur mit Netz und in einem Zug mit dem Zähler – so bekommen auch zwei Geräte nie dieselbe ===== */
let nummeriertGerade = false, nummernPause = 0;
async function belegeNummerieren() {
  if (nummeriertGerade || !istKassierer() || !navigator.onLine || Date.now() < nummernPause) return;
  const ohne = R.ohneBelegNr(buchungen), dran = ohne.slice(0, 100); if (!dran.length) return;
  nummeriertGerade = true; let neu = {};
  try {
    await mitTimeout(fb.zusammenhaengend(async lese => {
      const start = await lese("kasse/start"), frisch = [];
      for (const [i, d] of (await Promise.all(dran.map(b => lese("buchungen/" + b.id)))).entries()) if (d) frisch.push(R.normBuchung(Object.assign({}, d, {id: dran[i].id})));
      const x = R.belegNummern(buchungen.filter(b => !ohne.includes(b)).concat(frisch), start && start.belegZaehler); neu = x.vergeben;
      return Object.keys(neu).length ? [["kasse/start", {belegZaehler: x.zaehler}]].concat(Object.entries(neu).map(([id, nr]) => ["buchungen/" + id, {belegNr: nr}])) : [];
    }), 30000);
    const l = Object.values(neu); if (l.length) zeigeStatus(l.length === 1 ? `Beleg-Nr. ${l[0]} – auf die Quittung schreiben` : `${l.length} Belege nummeriert`);
  } catch (e) { fehlerLeise(e); nummernPause = Date.now() + 60000; setTimeout(belegeNummerieren, 61000); }
  finally { nummeriertGerade = false; }
}
const belegNrText = b => R.belegNr(b) || "Nr. folgt";

/* ===== Start: Startbild, höchstens 2 Sekunden ===== */
// Der erste Reiter wird genau einmal gewählt, wenn alles da ist – danach springt nichts mehr um.
const start = {offen: true, ziel: "", seit: 0};
const offeneFrage = () => meinDoc().aktiv !== false && abstimmbar(cur) && !ergebnis && ausgefallen(cur) == null && !zusagen[ich.m];
function startPruefen(ende) {
  if (!start.offen) return;
  if (ich) {
    const da = stamm && mitgliederDocs.length && cur && abendDa(), lange = performance.now() - start.seit > 1000;
    const bestaetigt = da && Object.values(geladen).every(x => x === 2);       // vom Server bestätigt; sonst reicht nach 1 Sekunde der Gerätespeicher
    if (!ende && !(bestaetigt || (da && (lange || !navigator.onLine)))) return;
    tab = start.ziel && istVerwalter() ? start.ziel : !da ? "stand" : stiftBeiMir() ? "erf" : offeneFrage() ? "erg" : "stand";
    if (tab === "stand" && mitgliederDocs.length) { beobachteKasse(); if (!ende && !kasseDa()) return; }
  } else if (!ende && !start.anmelden) return;
  start.offen = false; start.ziel = ""; render();
  // Startbild: Das Einblenden des Radars (bis 0,6 s nach dem Öffnen) nie mittendrin abreißen
  const s = $("start"); if (s) setTimeout(() => { s.classList.add("weg"); setTimeout(() => s.remove(), 400); }, Math.max(0, 650 - performance.now()));
}
function starten(seit = performance.now()) {
  start.offen = true; start.seit = seit; $("view").classList.add("laedt");      // bis zur Entscheidung nichts antippen lassen
  [1000, 2000].forEach(ms => setTimeout(() => startPruefen(ms === 2000), Math.max(0, seit + ms - performance.now())));
}
// App lag über Nacht oder länger im Hintergrund: wie neu geöffnet – aber nie mitten in einer Eingabe
let starttag = heute();
document.addEventListener("visibilitychange", sicher(() => {
  if (document.visibilityState !== "visible" || starttag === heute() || !ich || !stamm) return;
  starttag = heute();
  if (stiftBeiMir() || Object.keys(merk).length || neueBelege.length || start.offen) return planeRender();
  starten(); wechsleAbend(T.naechstliegenderAbend(termine(), heute()));
}));

/* ===== Ansicht: Anmeldung ===== */
const meldung = t => t ? `<p class="geteilt alt" role="alert">${esc(t)}</p>` : "";
function viewAnmeldung() {
  if (!start.anmelden && !anmeldeFehler && laden(LOKAL.ich)) return `<p class="note">Wird geladen …</p>`;       // angemeldet, die Verbindung steht nur noch nicht
  if (anmeldeModus === "einrichtung") return `<h2>Ersteinrichtung</h2>
    <div class="card"><p class="hint">Nur einmal nötig – für den Kassierer. Den Einrichtungscode findest du in der Anleitung.</p>
      <form id="einrichtform"><div class="field"><label for="ecode">Einrichtungscode</label><input id="ecode" class="wide" autocomplete="off" autocapitalize="characters"></div>
      <div class="field"><label for="ename">Dein Name</label><select id="ename" class="wide">${STANDARD_MITGLIEDER.map(n => `<option>${esc(n)}</option>`).join("")}</select></div>
      <p class="hint">Alle Mitglieder aus der Liste werden angelegt, du als Kassierer.</p>
      <button class="btn">Einrichten</button></form>${meldung(anmeldeFehler)}</div>
    <button class="leise" data-cmd="modus" data-k="code">Zurück zur Anmeldung mit Einladungscode</button>`;
  return `<h2>Willkommen</h2>
    <div class="card"><p>Bitte gib deinen persönlichen <b>Einladungscode</b> ein. Den bekommst du vom Kassierer per WhatsApp.</p>
      <form id="codeform"><input id="code" class="codefeld" placeholder="XXXX-XXXX-XXXX" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-label="Einladungscode">
      <button class="btn voll">Anmelden</button></form>${meldung(anmeldeFehler)}
      <p class="hint">Der Code gilt nur einmal. Danach bleibt dieses Handy angemeldet.</p></div>
    ${hilfe(hilfeOffen, {anmeldung: true, version: VERSION})}
    ${location.hash === "#einrichtung" ? `<button class="leise" data-cmd="modus" data-k="einrichtung">Ersteinrichtung (nur Kassierer)</button>` : ""}`;
}
const inVierer = c => c.replace(/(.{4})(?=.)/g, "$1-"), normCode = s => { const c = String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, ""); return c.length % 4 ? c : inVierer(c); };
async function mitCodeAnmelden(eingabe) {
  const nein = t => { anmeldeFehler = t; render(); }, code = normCode(eingabe);
  anmeldeFehler = "";
  if (!navigator.onLine) return nein("Zum Anmelden wird Internet gebraucht.");
  if (!/^[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(code)) return nein("Der Code hat 12 Zeichen, z. B. 7F3K-92QD-M4XA.");
  if (meldetAn) return; meldetAn = true;
  try {
    if (!uid) uid = await mitTimeout(fb.anmelden(), 20000);
    const c = await mitTimeout(fb.lesen("codes/" + code), 20000);
    if (!c) return nein("Dieser Code ist ungültig oder wurde schon benutzt. Bitte beim Kassierer einen neuen anfordern.");
    if (Date.now() - zahl(c.z) > CODE_TAGE * 864e5) return nein(`Dieser Code ist abgelaufen – er gilt ${CODE_TAGE} Tage. Bitte beim Kassierer einen neuen anfordern.`);
    await mitTimeout(fb.gemeinsam([["set", "geraete/" + uid, {m: c.m, code, z: Date.now(), g: geraetName()}, false], ["delete", "codes/" + code]]), 20000);
    angemeldetAls(c.m);
  } catch (e) { fehlerLeise(e); nein("Anmeldung fehlgeschlagen. Bitte Internet prüfen und erneut versuchen."); }
  finally { meldetAn = false; }
}
async function einrichten(code, name) {
  anmeldeFehler = ""; if (meldetAn) return; meldetAn = true;
  try {
    if (!uid) uid = await fb.anmelden();
    const ids = STANDARD_MITGLIEDER.map(() => neueId()), nr = STANDARD_MITGLIEDER.indexOf(name), meine = ids[nr];
    await fb.gemeinsam([
      ["set", "einrichtung/start", {code: inVierer(String(code || "").toUpperCase().replace(/[^A-Z0-9]/g, "")), uid, z: Date.now()}, false],
      ["set", "mitglieder/" + meine, {name, aktiv: true, kassierer: true, nr}, false],
      ["set", "geraete/" + uid, {m: meine, code: "einrichtung", z: Date.now(), g: geraetName()}, false]]);
    await fb.gemeinsam([["set", "verein/stamm", R.STANDARD, false]].concat(STANDARD_MITGLIEDER.map((n, i) => ["set", "mitglieder/" + ids[i], {name: n, aktiv: true, kassierer: false, nr: i}, false]).filter((_, i) => i !== nr)));
    angemeldetAls(meine);
  } catch (e) { fehlerLeise(e); anmeldeFehler = "Einrichtung nicht möglich – Code falsch oder schon eingerichtet."; render(); }
  finally { meldetAn = false; }
}
function angemeldetAls(m) {
  ich = {m}; ablegen(LOKAL.ich, {uid, m}); vergiss("code", "ecode", "ename"); anmeldeFehler = ""; anmeldeModus = "code"; hilfeOffen = "";
  if (geraet.push) { geraet.pushT = ""; ablegen(LOKAL.geraet, geraet); setTimeout(pushAuffrischen, 3000); }       // Mitteilungen gehören ab jetzt zu diesem Mitglied
  starten(); beobachteGrund();
}

// PIN dieses Geräts: schützt Kassenbuch und Verwaltung, wenn jemand anderes das Handy in die Hand bekommt.
// Nach 10 Minuten ohne Bedienung wird wieder gefragt. Gespeichert wird nur ein Prüfwert, nie die PIN selbst.
const PIN_ZEIT = 10 * 60000;
let entsperrtBis = 0, pinFehler = 0, pinWarte = 0, pinMeldung = "";
const pinDaten = () => { const p = laden(LOKAL.pin); return p && p.h && p.s ? p : null; };
const gesperrt = () => !!pinDaten() && Date.now() > entsperrtBis;
const aktiv = () => { if (entsperrtBis && !gesperrt()) entsperrtBis = Date.now() + PIN_ZEIT; };
async function pinHash(pin, salt) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(salt + ":" + pin));
  return Array.from(new Uint8Array(d), x => x.toString(16).padStart(2, "0")).join("");
}
async function pruefePin(pin) {
  const p = pinDaten(); vergiss("pin");
  if (Date.now() < pinWarte) pinMeldung = "Bitte einen Moment warten und erneut versuchen.";
  else if (p && await pinHash(String(pin).trim(), p.s) === p.h) { entsperrtBis = Date.now() + PIN_ZEIT; pinFehler = 0; pinMeldung = ""; }
  else if (p) { pinFehler++; pinWarte = Date.now() + Math.min(60000, 2000 * pinFehler); pinMeldung = `Falsche PIN (${pinFehler}×).`; }
  render();
}
async function pinSetzen(pin) {
  if (!/^\d{4,8}$/.test(pin.trim())) { pinMeldung = "Die PIN braucht 4 bis 8 Ziffern."; return render(); }
  const s = Array.from(crypto.getRandomValues(new Uint8Array(8)), x => x.toString(16).padStart(2, "0")).join("");
  ablegen(LOKAL.pin, {s, h: await pinHash(pin.trim(), s)}); entsperrtBis = Date.now() + PIN_ZEIT; pinMeldung = ""; vergiss("pinNeu"); zeigeStatus("PIN festgelegt"); render();
}
const pinAnsicht = was => `<div class="card"><b>${was} ist gesperrt</b><p class="hint">Bitte die PIN dieses Geräts eingeben.</p>
  <form id="pinform" class="row"><input id="pin" type="password" inputmode="numeric" autocomplete="off" class="codefeld" aria-label="PIN"><button class="btn">Entsperren</button></form>
  ${meldung(pinMeldung)}<p class="hint">PIN vergessen? Dann dieses Gerät abmelden und mit einem neuen Code wieder anmelden.</p>${haltKnopf("pinVergessen", "Gerät abmelden (gedrückt halten)")}</div>`;
// Kurzer Gerätename für die Geräteliste, z. B. „Android · Chrome“
function geraetName() {
  const u = navigator.userAgent;
  const os = /iPhone/.test(u) ? "iPhone" : /iPad/.test(u) || (/Macintosh/.test(u) && navigator.maxTouchPoints > 1) ? "iPad" : /Android/.test(u) ? "Android"
    : /Windows/.test(u) ? "Windows-PC" : /Mac/.test(u) ? "Mac" : "Gerät";
  const br = /OPR\/|Opera/.test(u) ? "Opera" : /Edg\//.test(u) ? "Edge" : /SamsungBrowser/.test(u) ? "Samsung" : /Firefox|FxiOS/.test(u) ? "Firefox"
    : /CriOS|Chrome/.test(u) ? "Chrome" : /Safari/.test(u) ? "Safari" : "";
  return br ? os + " · " + br : os;
}

/* ===== Ansicht: Erfassen (Schriftführer) ===== */
function zelle(aktion, wert, label, anzeige = wert, cls = "") {
  return `<td class="${cls}"><button data-a="${aktion}" class="${wert ? "" : "z"}" aria-label="${esc(label)}: ${esc(anzeige)}">${wert ? esc(anzeige) : "·"}</button></td>`;
}
const preis = n => eur(n).replace(" €", "");
// Tabellenkopf – gleich in „Erfassen“ und „Kegelabend“
const tabellenKopf = (conf, spielAn, neunAn, breite = "") => `<thead><tr><th class="nm"${breite}>Name</th>` + conf.strafen.map((s, j) => `<th class="${j ? "" : "big"}">${kopf(s.name)}<span>${preis(s.betrag)}</span></th>`).join("")
  + (spielAn ? `<th class="sp">Spiel<span>€</span></th>` : "") + (neunAn ? `<th class="nn">Alle 9<span>${preis(conf.alleNeune)}</span></th>` : "") + `<th class="eu">€</th></tr></thead>`;
const trenner = (spalten, text) => `<tr class="sep"><td colspan="${spalten}">${text}</td></tr>`;
const GAESTE_ZEILE = "Gäste – kein Beitrag, keine Umlage", gefehltZeile = r => `Gefehlt – zahlen Beitrag + höchste Strafe (${eur(r.hoechste)})`;
function spielBereich(a) {
  const g = R.laufendesSpiel(a), wer = k => a.g[k] ? a.g[k].name || "Gast" : kurz(nameVon(k));
  if (g) {
    const k = g.v.length;
    return `<div class="game"><p><b>0,25-€-Spiel bis ${eur(g.max)}</b><span>${k ? "zuletzt: " + esc(wer(g.v[k - 1])) : "noch kein Verlierer"}</span></p>
      Nächster Verlierer zahlt <b class="n">${eur(R.einsatz(k))}</b> → Spalte „Spiel“
      <div class="row"><button class="btn2" data-cmd="spielZurueck">Letzten zurück</button><button class="btn2" data-cmd="spielEnde">Spiel beenden</button></div></div>`;
  }
  const optionen = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(i => `<option value="${i / 2}"${i === 6 ? " selected" : ""}>${eur(i / 2)}</option>`).join("");
  return `<span class="gmax">${a.sp.length ? "Neues Spiel bis" : "0,25-€-Spiel bis"}
    <select id="spielMax" aria-label="Höchstbetrag">${optionen}</select><button class="btn" data-cmd="spielStart">Start</button>
    ${a.sp.length ? `<button class="btn2" data-cmd="spielZurueck">Zurück</button>` : ""}</span>`;
}
// Liegt der gewählte Abend nicht bei heute? Schützt davor, versehentlich den falschen Abend zu beschreiben.
const abstandHeute = () => T.tageZwischen(heute(), tagVon(cur)), falscherTag = () => abstandHeute() > 1 || abstandHeute() < -1;
const tagHinweis = () => falscherTag() ? `<p class="note alt">Achtung: Das ist der Abend vom <b>${datumText(tagVon(cur))}</b> – heute ist der ${datumText(heute())}.</p>` : "";
const zumAbschluss = () => ergebnis && !(live && live.korrektur) || (live && live.status === "abgeschlossen");       // fertig, wenn nicht zum Korrigieren geöffnet
let kontrolle = 0;                                                             // Zeitpunkt, zu dem die Kontrolle vor dem Abschließen aufging (0 = zu)
function viewErfassen() {
  if (ausgefallen(cur) != null) return `<p class="note">Dieser Abend ist <b>ausgefallen</b>${ausgefallen(cur) ? ": " + esc(ausgefallen(cur)) : ""}. Es wird nur der Beitrag berechnet.</p>`;
  if (!stamm || !aktive().length) return `<p class="note">Noch keine Mitglieder angelegt.</p>`;
  if (zumAbschluss()) return `<p class="note">Der Abend wurde ${ergebnis ? "am " + zeitpunkt(ergebnis.z) + (ergebnis.von ? " von " + ohnePunkt(nameVon(ergebnis.von)) : "") + " " : ""}<b>abgeschlossen</b>. ${!navigator.onLine && sync.offen ? "Es wird übertragen, sobald wieder Netz da ist – öffne die App dann kurz." : "Das Ergebnis sehen jetzt alle."}</p>
    ${istVerwalter() && navigator.onLine ? `<div class="row"><button class="btn2" data-cmd="wiederOeffnen">Zum Korrigieren wieder öffnen</button></div>` : ""}`;
  if (!stiftBeiMir()) return `<h2>Wer schreibt heute?</h2>${tagHinweis()}` + (stift
    ? `<p class="note"><b>${esc(nameVon(stift.m))}</b> schreibt diesen Abend${stift.z ? " (seit " + uhr(stift.z) + ")" : ""}. Pro Abend schreibt nur einer.</p>`
      + (istVerwalter() ? `<div class="row"><button class="btn2" data-cmd="stiftUebernehmen">Stift übernehmen (${rolleVon(meinDoc())})</button></div>` : "")
    : `<p class="hint">Pro Abend schreibt nur einer. <b>Den Stift vor dem Kegeln nehmen, solange noch Netz da ist</b> – danach geht das Schreiben auch ohne Internet weiter.</p>
      <div class="row"><button class="btn" data-cmd="stiftNehmen">Ich schreibe heute</button></div>`);
  if (!live && geladen.abende < 2) return `<p class="note">${navigator.onLine ? "Wird geladen …" : "Die Einträge dieses Abends sind auf diesem Handy nicht gespeichert. Bitte einmal mit Internet öffnen."}</p>`;
  const a = live || R.normAbend(), conf = grundlage(a), r = R.rechne(a, conf), spielAn = a.sp.length > 0, spalten = conf.strafen.length + (spielAn ? 4 : 3), da = r.rows.filter(x => !x.gefehlt), weg = r.rows.filter(x => x.gefehlt);
  const auswahl = t => `<select data-titel="${t}"><option value="">–</option>${da.map(x => `<option value="${esc(x.id)}"${x.p.t === t ? " selected" : ""}>${esc(x.name)}</option>`).join("")}</select>`;
  const werte = (o, label, spiel) => conf.strafen.map((s, j) => zelle("s" + j, zahl(o.s[s.id]), label + " " + s.name, undefined, j ? "" : "big")).join("")
    + (spielAn ? zelle("spiel", spiel, label + " Spiel", komma(spiel), "sp") : "") + zelle("neune", o.n9, label + " Alle Neune");
  const zeile = row => {
    const z = conf.zusagen[row.id], merkmal = row.gefehlt ? (z === "nein" && row.p.st !== 1 ? "abgesagt" : "gefehlt") : row.p.t ? TITEL[row.p.t] : z === "spaet" ? "kommt später" : "";
    return `<tr data-id="${esc(row.id)}" class="${row.gefehlt ? "gone" : ""}"><td><button class="nb" data-a="gefehlt" aria-label="${esc(row.name)}: ${row.gefehlt ? "gefehlt" : "anwesend"}">${esc(kurz(row.name))}${merkmal ? `<small>${merkmal}</small>` : ""}</button></td>`
      + (row.gefehlt ? `<td colspan="${spalten - 2}"></td>` : werte(row.p, row.name, row.spiel)) + `<td class="eu">${row.gesamt}</td></tr>`;
  };
  const gaeste = GAESTE.map((k, i) => ({k, i, g: a.g[k], x: r.grows.find(y => y.key === k)})).filter(q => q.x || q.g.an);
  return `${tagHinweis()}${a.korrektur ? `<p class="note live">Korrektur: Es gelten die Mitglieder und Beträge von damals. Alle anderen sehen bis zum Abschließen das alte Ergebnis.</p>` : ""}
    <div class="row bar"><label>Kegelkönig ${auswahl(1)}</label><label>Arschkönig ${auswahl(2)}</label></div>
    <table class="mx">${tabellenKopf(conf, spielAn, true, ` style="width:${namensBreite(r.rows.map(x => kurz(x.name)).concat(gaeste.map(q => q.g.name), ["Gast 5"]))}px"`)}<tbody>${da.map(zeile).join("")}
    ${gaeste.length ? trenner(spalten, GAESTE_ZEILE) : ""}${gaeste.map(({k, i, g, x}) => `<tr data-g="${k}"><td><div class="gwrap"><input data-gast="${k}" value="${esc(g.name)}" placeholder="Gast ${i + 1}" aria-label="Name Gast ${i + 1}" maxlength="40"><button class="gx" data-a="weg" aria-label="Gast ${i + 1} entfernen">×</button></div></td>
      ${werte(g, "Gast " + (i + 1), x ? x.spiel : 0)}<td class="eu">${x ? x.gesamt : "–"}</td></tr>`).join("")}
    <tr class="logzeile"><td colspan="${spalten}"><div class="letzte">${letzteEintraege.length ? "<b>Letzte Einträge</b>" + letzteEintraege.map(e => `<div>${uhr(e.z)}: ${esc(e.t)}</div>`).join("") : "Noch keine Einträge auf diesem Handy"}</div></td></tr>
    ${weg.length ? trenner(spalten, gefehltZeile(r)) + weg.map(zeile).join("") : ""}</tbody></table>
    <div class="row">${gaeste.length < GAESTE.length ? `<button class="btn2" data-cmd="gastNeu">+ Gast</button>` : ""}
      ${"wakeLock" in navigator ? `<button class="btn2 wach" data-cmd="wach" aria-pressed="${wachAn}">Bildschirm an</button>` : ""}
      <button class="btn2" id="minus" data-cmd="minus" aria-pressed="${minus}">− Abziehen</button></div>
    <div class="row">${spielBereich(a)}</div>
    ${minus ? `<p class="hint"><b>Abziehen ist an:</b> jedes Antippen zählt eins weniger.</p>` : ""}
    <label for="bemerkung"><b>Bemerkung zum Abend</b></label>
    <textarea id="bemerkung" data-sofort placeholder="Besonderheiten, z. B. Strafe nachgereicht …">${esc(a.bem)}</textarea>
    <h2>Abend abschließen</h2>
    ${kontrolle ? `<div class="card kontrolle" id="kontrolle"><b>Bitte prüfe Folgendes:</b><div>${da.length} da${r.grows.length ? `, ${mehr(r.grows.length, "Gast", "Gäste")}` : ""}, ${weg.length} gefehlt${weg.length ? ` (${esc(weg.map(x => kurz(x.name)).join(", "))})` : ""}</div>
      <div>Kegelkönig: ${r.koenig === "–" ? "–" : esc(kurz(r.koenig))} · Arschkönig: ${r.arsch === "–" ? "–" : esc(kurz(r.arsch))}</div><div>Summe des Abends: <b>${euro(r.summe)}</b></div></div>
    <p class="hint">Danach sehen alle das Ergebnis, und der Abend ist gesperrt. Korrekturen machen dann der Kassierer oder der Kegelvater.</p>
    <div class="row"><button class="btn" data-cmd="abschliessenJa">Jetzt abschließen</button><button class="btn2" data-cmd="kontrolleZu">Zurück</button></div>`
    : `<div class="row"><button class="btn" data-cmd="abschliessen">Abend abschließen</button><button class="btn2" data-cmd="stiftAbgeben">Stift abgeben</button></div>`}`;
}

/* ===== Ansicht: Kegelabend (für alle) ===== */
function zusageBereich(nurFrage) {
  const meine = zusagen[ich.m];
  const knoepfe = `<div class="zusage">${Object.keys(ZUSAGE).map(k => `<button class="btn2" data-cmd="zusage" data-z="${k}" aria-pressed="${meine === k}">${ZUSAGE[k]}</button>`).join("")}</div>`;
  if (nurFrage) return `<h2>Kommst du am ${ausSchluessel(tagVon(cur)).toLocaleDateString("de-DE", {weekday: "long", day: "2-digit", month: "2-digit"})}?</h2>
    <p class="hint">Bitte zuerst antworten – danach siehst du die Übersicht. Du kannst die Antwort jederzeit ändern.</p>${knoepfe}`;
  const gruppen = {ja: [], spaet: [], nein: [], offen: []}, leute = aktive();
  leute.forEach(m => (gruppen[zusagen[m.id]] || gruppen.offen).push(kurz(m.name)));
  const zeile = (k, t) => gruppen[k].length ? `<div><b>${t} (${gruppen[k].length}):</b> ${esc(gruppen[k].join(", "))}</div>` : "";
  return `<h2>Wer kommt?<span>${gruppen.ja.length + gruppen.spaet.length} von ${leute.length}</span></h2>
    <div class="card zusagen">${zeile("ja", "Kommen")}${zeile("spaet", "Kommen später")}${zeile("nein", "Können nicht")}${zeile("offen", "Noch offen")}
      ${meinDoc().aktiv === false ? "" : `<div class="row"><span class="hint">Deine Antwort: <b>${ZUSAGE[meine] || "–"}</b></span><button class="btn2" data-cmd="zusageAendern">${zusageAendern ? "Fertig" : "Ändern"}</button></div>${zusageAendern ? knoepfe : ""}`}</div>`;
}
// Ergebnis bzw. Zwischenstand – aufgebaut wie „Erfassen“: je Strafe eine Spalte, am Ende nur der Gesamtbetrag (mit Beitrag)
function ergebnisTabelle(q) {
  const r = R.rechne(q.a, q.conf), grund = ausgefallen(cur) || q.a.bem, info = (t, w) => `<div><small>${t}</small><b>${esc(w)}</b></div>`;
  if (q.conf.ausgefallen) return `<p class="note">Der Abend ist <b>ausgefallen</b>${grund ? ": " + esc(grund) : ""}. Es wird nur der Beitrag berechnet.</p>
    <table class="erg"><thead><tr><th>Name</th><th>Gesamt</th></tr></thead><tbody>${r.rows.map(x => `<tr><td>${esc(kurz(x.name))}</td><td class="tot">${euro(x.gesamt)}</td></tr>`).join("")}</tbody>
    <tfoot><tr><td>Summe</td><td class="tot">${euro(r.summe)}</td></tr></tfoot></table>`;
  const von = x => x.key ? q.a.g[x.key] : x.p, st = q.conf.strafen, spielAn = r.alle.some(x => x.spiel && !x.gefehlt), neunAn = r.alle.some(x => !x.gefehlt && von(x).n9), spalten = 2 + st.length + (spielAn ? 1 : 0) + (neunAn ? 1 : 0);
  const zeile = x => { const merkmal = x.key ? "Gast" : x.gefehlt ? "gefehlt" : TITEL[x.p.t], o = von(x);
    return `<tr class="${x.gefehlt ? "gone" : ""}"><td class="nm">${esc(x.key ? x.name.replace(/ \(Gast\)$/, "") : kurz(x.name))}${merkmal ? `<small>${merkmal}</small>` : ""}</td>`
      + (x.gefehlt ? `<td colspan="${spalten - 2}" class="hint">Beitrag + höchste Strafe</td>` : st.map((s, j) => `<td class="${j ? "" : "big"}">${zahl(o.s[s.id]) || "·"}</td>`).join("")
        + (spielAn ? `<td class="sp">${x.spiel ? preis(x.spiel) : "·"}</td>` : "") + (neunAn ? `<td>${o.n9 || "·"}</td>` : "")) + `<td class="eu">${x.gesamt}</td></tr>`; };
  const weg = r.rows.filter(x => x.gefehlt);
  return `<div class="kopfinfo">${info("Kegelkönig", r.koenig)}${info("Arschkönig", r.arsch)}${info("Höchste Strafe", eur(r.hoechste))}${info("Summe des Abends", euro(r.summe))}</div>
    ${q.a.bem ? `<p class="note"><b>Bemerkung:</b> ${esc(q.a.bem)}</p>` : ""}
    <table class="mx ansicht">${tabellenKopf(q.conf, spielAn, neunAn)}<tbody>${r.rows.filter(x => !x.gefehlt).map(zeile).join("")}
    ${r.grows.length ? trenner(spalten, GAESTE_ZEILE) + r.grows.map(zeile).join("") : ""}${weg.length ? trenner(spalten, gefehltZeile(r)) + weg.map(zeile).join("") : ""}</tbody>
    <tfoot><tr><td colspan="${spalten - 1}">Summe</td><td class="eu">${r.summe}</td></tr></tfoot></table>
    <p class="hint">Zahlen = Anzahl je Strafe. € = Gesamt mit ${eur(q.conf.beitrag)} Beitrag (Kegelkönig ohne), aufgerundet${neunAn ? ". Alle Neune der anderen ist eingerechnet" : ""}.</p>`;
}
// Stift, Abschließen und Wiederöffnen mit Datum und Name – dazwischen hat immer derjenige geschrieben, der den Stift hatte
const verlaufZeile = e => /^(Stift |Abend abgeschlossen|Zum Korrigieren)/.test(e.t) ? `<div class="wer"><b>${tagAus(e.z)}, ${uhr(e.z)}: ${esc(e.t)}${e.m ? " von " + esc(kurz(nameVon(e.m))) : ""}</b></div>` : `<div>${uhr(e.z)}: ${esc(e.t)}</div>`;
function viewErgebnis() {
  if (offeneFrage()) return zusageBereich(true);
  const q = quelle(), offen = kommend(cur) && !ergebnis && ausgefallen(cur) == null;
  let h = !offen ? "" : abstimmbar(cur) ? zusageBereich(false) : `<p class="note">Zu- und absagen kann man immer nur für die nächsten zwei Kegelabende.</p>`;
  if (!q) return h + `<p class="note">${geladen.ergebnisse < 2 && !navigator.onLine ? "Ohne Internet ist zu diesem Abend auf diesem Handy nichts gespeichert." : offen ? "Das Ergebnis erscheint, sobald der Abend abgeschlossen ist." : "Für diesen Abend gibt es noch kein Ergebnis."}</p>`;
  if (q.art === "live") h += `<p class="note live">Der Abend läuft noch – das ist der aktuelle Zwischenstand.</p>`;
  h += ergebnisTabelle(q);
  if (q.art !== "ergebnis") return h;
  if (q.e.quelle) h += `<p class="hint">Aus der ${esc(q.e.quelle)} übernommen${q.e.korrigiert ? `, korrigiert am ${zeitpunkt(q.e.z)} von ${ohnePunkt(nameVon(q.e.von))}` : ""}.</p>`;
  if (q.conf.ausgefallen || (q.e.quelle && !q.e.korrigiert)) return h;
  return h + (q.e.quelle ? "" : `<p class="hint">Abgeschlossen am ${zeitpunkt(q.e.z)}${q.e.von ? " von " + ohnePunkt(nameVon(q.e.von)) : ""}.</p>`)
    + `<div class="row"><button class="btn2" data-cmd="verlauf">${verlaufOffen ? "Verlauf ausblenden" : "Verlauf des Abends anzeigen"}</button></div>
    ${verlaufOffen ? `<div class="letzte verlauf">${verlauf == null ? "Wird geladen …" : verlauf.length ? verlauf.map(verlaufZeile).join("") : "Keine Einträge"}</div>` : ""}`;
}

/* ===== „Mein Stand“ und Kassenbuch ===== */
// Buchungen: zahlung | gutschrift | uebertrag | monat | monatsuebertrag (je Mitglied) · ausgabe | einnahme | umbuchung
const STANDARD_KATEGORIEN = ["Kegelbahn", "Getränke", "Essen", "Geschenke", "Ausflug", "Gäste", "Sonstiges"];
let kbAnsicht = ["offen", "ausgaben", "konto", "jahr"].includes(laden(LOKAL.kbAnsicht)) ? laden(LOKAL.kbAnsicht) : "offen";
let standVon = null, neueBelege = [], alleBuchungenZeigen = false, bearbeite = null, monatFuer = null, bearbeiteM = null;
const auf = {};                                                                // auf- oder zugeklappte Bereiche (bleiben beim Neuzeichnen erhalten)
const klappe = (key, std, summary, inhalt, cls = "card") => `<details class="${cls}" data-auf="${key}"${(auf[key] != null ? auf[key] : std) ? " open" : ""}><summary>${summary}</summary>${/\bab\b/.test(cls) ? `<div class="abin">${inhalt}</div>` : inhalt}</details>`;
const zweiZeilig = (titel, info) => `<span>${esc(titel)}</span><small>${info}</small>`;
// Eingaben merken: Jedes Feld mit Id behält seinen Inhalt beim Neuzeichnen, bis gespeichert wird (außer „data-sofort“ – das speichert selbst)
const formWeg = {}, merk = {};
const vergiss = (...praefixe) => Object.keys(merk).forEach(k => { if (praefixe.some(p => k.startsWith(p))) delete merk[k]; });
const kategorien = () => { const l = (kasseStart && Array.isArray(kasseStart.kategorien) && kasseStart.kategorien.length ? kasseStart.kategorien : STANDARD_KATEGORIEN).map(String);
  return l.concat(["Gäste", "Sonstiges"].filter(k => !l.includes(k))); };       // „Gäste“ und „Sonstiges“ immer wählbar
const wegWahl = f => `<span class="seg">${["bar", "konto"].map(x => `<button class="${(formWeg[f] || "bar") === x ? "an" : ""}" data-cmd="weg" data-f="${esc(f)}" data-w="${x}" aria-pressed="${(formWeg[f] || "bar") === x}">${x === "bar" ? "bar" : "Überw."}</button>`).join("")}</span>`;
const auswahl = (id, werte, std, label = "") => `<select id="${id}"${label ? ` aria-label="${label}"` : ""}>${werte.map(([v, t]) => `<option value="${esc(v)}"${std === v ? " selected" : ""}>${esc(t)}</option>`).join("")}</select>`;
const feld = (id, label, inhalt) => `<div class="field"><label for="${id}">${esc(label)}</label>${inhalt}</div>`;
const betragFeld = (id, label, wert = "") => feld(id, label, `<input id="${id}" inputmode="decimal" placeholder="0,00" value="${esc(wert)}">`);
const fruehestens = () => schluessel(T.plusTage(ausSchluessel(kassenStart()), 1));
const datumFeld = (id, label, wert = heute()) => feld(id, label, `<input type="date" id="${id}" min="${fruehestens()}" max="${heute()}" value="${esc(wert)}">`);
const notizFeld = (id, text, wert = "") => `<div class="field"><input id="${id}" class="wide" maxlength="200" placeholder="${text}" aria-label="${text}" value="${esc(wert)}"></div>`;
const katAuswahl = (id, std) => auswahl(id, kategorien().concat(kategorien().includes(std) || !std ? [] : [std]).map(k => [k, k]), std || kategorien()[0], "Kategorie");
const monatsWahl = (id, leer, monate, std, label) => auswahl(id, (leer ? [["", leer]] : []).concat([...new Set(monate)].sort().map(ym => [ym, monatText(ym)])), std, label);

// Belege (Fotos): auf dem Gerät und in der Cloud (nur Kassierer und Kegelvater). Geladen wird ein Foto erst, wenn es angezeigt werden soll.
const belegKnopf = () => `<div class="row"><label class="btn2 fotoknopf">Foto aufnehmen<input type="file" accept="image/*" capture="environment" data-beleg></label><label class="btn2 fotoknopf">Aus Galerie<input type="file" accept="image/*" multiple data-beleg></label>
  ${neueBelege.length ? `<span>📎 ${mehr(neueBelege.length, "Beleg", "Belege")} dabei</span><button class="mini" data-cmd="belegeWeg" aria-label="Belege verwerfen">×</button>` : ""}</div>`;
const blobZuText = blob => new Promise((ok, nein) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(",")[1]); r.onerror = nein; r.readAsDataURL(blob); });
const textZuBlob = t => new Blob([Uint8Array.from(atob(t), c => c.charCodeAt(0))], {type: "image/jpeg"});
async function belegHolen(id) {                                                // erst vom Gerät, sonst einmal aus der Cloud
  const lokal = await fotoLesen(id); if (lokal) return lokal;
  if (!istVerwalter() || !navigator.onLine) return null;
  try { const d = await fb.lesen("belege/" + id); if (!d || !d.d) return null;
    const blob = textZuBlob(d.d); fotoSpeichern(id, blob).catch(() => {}); return blob; }
  catch (e) { return null; }
}
// Neue Fotos aufs Gerät legen und Schreibschritte für die Cloud liefern: {schritte, ids}. Buchung und Fotos werden zusammen gespeichert.
async function belegSchritte(bid) {
  const blobs = neueBelege, schritte = [], ids = []; neueBelege = [];
  for (const [i, blob] of blobs.entries()) {
    const id = `beleg-${bid}-${Date.now().toString(36)}${i}`;
    await fotoSpeichern(id, blob).catch(() => {});
    schritte.push(["set", "belege/" + id, {b: bid, d: await blobZuText(blob), z: Date.now()}, false]); ids.push(id);
  }
  return {schritte, ids};
}
const belegFotos = b => b.belege.length ? `<div class="fotos" data-ids="${esc(b.belege.join(","))}" data-bid="${esc(b.id)}"></div>` : "";
const belegAnzeige = b => istVerwalter() ? (b.belege.length ? `<small>📎 ${belegNrText(b)}</small>` : "") + belegFotos(b) : b.belege.length ? `<small class="beleghinweis">📎 ${b.belege.length > 1 ? b.belege.length + " Quittungen" : "Quittung"} hinterlegt – liegt beim Kassierer vor</small>` : "";
const knoepfe = b => `<span class="knoepfe"><button class="mini" data-cmd="bearbeiten" data-id="${esc(b.id)}" aria-label="Buchung ändern">✎</button><button class="mini" data-cmd="buchungWeg" data-halten="die Buchung zu löschen" data-id="${esc(b.id)}" aria-label="Buchung löschen – gedrückt halten">×</button></span>`;
const editZeile = (b, sp) => bearbeite === b.id ? `<tr class="detail"><td colspan="${sp}">${bearbeitenForm(b)}</td></tr>` : "";
const hatWeg = b => ["zahlung", "ausgabe", "einnahme"].includes(b.art), hatKat = b => ["ausgabe", "einnahme", "gutschrift"].includes(b.art), istUebertrag = b => /uebertrag$/.test(b.art);
function bearbeitenForm(b) {
  if (formWeg.e == null) formWeg.e = b.weg;
  return `<div class="detailbox"><b>${esc(buchungText(b))} ändern</b>
    ${istUebertrag(b) ? "" : datumFeld("e-datum", "Datum", b.datum)}${betragFeld("e-betrag", "Betrag €", komma(b.betrag))}
    ${hatWeg(b) ? `<div class="field"><span>Bezahlt</span>${wegWahl("e")}</div>` : ""}
    ${b.art === "umbuchung" ? feld("e-richt", "Richtung", auswahl("e-richt", [["konto", "Bargeld aufs Konto"], ["bar", "Bargeld vom Konto"]], b.weg)) : ""}
    ${b.art === "monat" ? feld("e-monat", "Für Monat", monatsWahl("e-monat", "automatisch", R.monatsListe(D()).concat(b.monat || []), b.monat)) : ""}
    ${hatKat(b) ? feld("e-kat", "Kategorie", katAuswahl("e-kat", b.kat)) : ""}${notizFeld("e-notiz", "Notiz", b.notiz)}
    ${istUebertrag(b) ? "" : belegKnopf()}
    <div class="row"><button class="btn2" data-cmd="bearbeitenSpeichern" data-id="${esc(b.id)}">Speichern</button><button class="btn2" data-cmd="bearbeitenZu">Abbrechen</button></div></div>`;
}
function verlaufTabelle(zeilen, bearbeiten) {
  if (!zeilen.length) return `<p class="hint">Noch keine Einträge.</p>`;
  return `<table class="vl"><tbody>` + zeilen.map(x => `<tr class="${x.betrag < 0 ? "zahl" : ""}"><td>${kurzDatum(x.datum)}<small>${esc(x.text)}${x.detail ? ": " + esc(x.detail) : ""}</small>${x.b ? belegAnzeige(x.b) : ""}</td>
    <td class="r d">${x.betrag < 0 ? "− " : "+ "}${euro(Math.abs(x.betrag))}</td><td class="r st">${euro(x.stand)}</td>`
    + (bearbeiten ? `<td class="r">${x.b ? knoepfe(x.b) : ""}</td>` : "") + `</tr>` + (bearbeiten && x.b ? editZeile(x.b, 4) : "")).join("") + `</tbody></table>`;
}
const zeile2 = (t, w) => `<div class="zeile2"><span>${t}</span><b>${w}</b></div>`;
// Oben in „Mein Stand“: alles, was noch offen ist – aufgeteilt in Bargeld (Kegelabende) und Konto (Monatsbeiträge).
// Ein Guthaben wird nur mit dem Bargeld verrechnet; der Monatsbeitrag bleibt immer aufs Konto fällig.
function viewStand() {
  if (!kasseDa()) return `<p class="note">Wird geladen …</p>`;
  const a = R.auszug(D(), ich.m), {bar, konto, gesamt} = R.nochOffen(D(), Object.assign({id: ich.m}, meinDoc()));
  return `<div class="card stand${gesamt > 0 ? "" : " ok"}"><span class="hint">${gesamt > 0 ? "Noch offen" : "Alles bezahlt"}</span><b>${euro(gesamt)}</b>
      <div class="aufteilung">${zeile2("Bar beim Kassierer", bar < 0 ? `<span class="gr">${euro(-bar)} Guthaben</span>` : euro(bar))}${mitMonatsbeitrag() ? zeile2("Aufs Konto (Monatsbeiträge)", euro(konto)) : ""}</div>
      ${bar < 0 ? `<span class="hint">Das Guthaben wird mit den nächsten Kegelabenden verrechnet.</span>` : ""}<span class="hint">${esc(nameVon(ich.m))}</span></div>
    <h2>Verlauf<span>seit ${datumText(kassenStart())}</span></h2><div class="card">${verlaufTabelle(a.zeilen, false)}</div>${monatsTabelle(meinDoc())}
    <div class="hint absatz"><p><b>Verlauf:</b> nur das Bargeld vom Kegelabend – Beitrag, Strafen und Spiele.</p>
      <p><b>Monatsbeiträge:</b> die Überweisung aufs Vereinskonto.</p>
      <p>Zahlungen und Überweisungen trägt der Kassierer ein, sobald sie da sind.</p>
      <p>Deinen Stand sehen nur du, der Kassierer und der Kegelvater.</p></div>`;
}
// „Mein Stand“: eigene Monatsbeiträge mit Zahldatum, neueste oben
function monatsTabelle(m) {
  if (!mitMonatsbeitrag() || (m.aktiv === false && !R.offenePause(m))) return "";
  const k = R.monatsKonto(D(), m.id), jetzt = monatJetzt(), faellig = p => p.vor || p.k <= jetzt, alle = k.plaetze.filter(p => p.soll > 0 && (faellig(p) || p.bez > 0)), alt = p => p.vor || p.k < k.erster;
  if (!alle.length) return "";
  const gruppe = p => p.vor ? "vor dem " + datumText(kassenStart()) : kegeljahr(abschluesse().find(x => p.k <= x.slice(0, 7)) || "9999-12-31").titel;
  // frühere Kegeljahre: ganz bezahlt = eine Zeile, sonst alle Monate dieses Jahres einzeln
  const erledigt = [...new Set(alle.filter(alt).map(gruppe))].filter(g => alle.every(p => !alt(p) || gruppe(p) !== g || p.bez >= p.soll));
  const zeilen = alle.filter(p => !alt(p) || !erledigt.includes(gruppe(p)));
  const tage = p => p.d.map(x => kurzDatum(x.datum) + (x.v < p.soll || p.d.length > 1 ? ` (${euro(x.v)})` : "")).join(", ");
  return `<h2>Monatsbeiträge<span>${euro(monatsbeitrag())} je Monat</span></h2><div class="card"><table class="vl mtab"><thead><tr><th>Monat</th><th class="r">Soll</th><th>bezahlt am</th></tr></thead><tbody>`
    + zeilen.reverse().map(p => { const voll = p.bez >= p.soll;
      return `<tr><td>${p.k === "alt" ? "Rest vor " + datumText(kassenStart()) : monatText(p.k)}</td><td class="r">${euro(p.soll)}</td>
        <td class="${voll ? "gr" : p.bez > 0 ? "teil" : "rot"}">${tage(p)}${voll ? ` <span class="haken">✓</span>` : `${p.bez > 0 ? " – " : ""}${euro(p.soll - p.bez)} offen`}</td></tr>`; }).join("")
    + erledigt.map(g => `<tr><td colspan="3" class="gr zus">${esc(g)}: alles bezahlt <span class="haken">✓</span></td></tr>`).join("")
    + `</tbody><tfoot><tr><td colspan="2">Offen bis heute</td><td class="${k.offen > 0 ? "rot" : "gr"}">${k.offen > 0 ? euro(k.offen) : "nichts ✓"}</td></tr></tfoot></table></div>`;
}

const istEin = b => ["einnahme", "monat", "zahlung"].includes(b.art);
const buchungsListe = (l, schreibt) => !l.length ? `<p class="hint">Keine Buchungen.</p>` : `<table class="vl"><tbody>` + l.map(b =>
  `<tr class="${istEin(b) ? "zahl" : ""}"><td>${kurzDatum(b.datum)}<small>${esc(buchungText(b))}${b.notiz ? ": " + esc(b.notiz) : ""}${b.art === "gutschrift" ? " (verrechnet)" : b.art === "umbuchung" ? "" : " · " + WEG[b.weg]}${b.belege.length ? " · 📎 " + belegNrText(b) : ""}</small>${belegFotos(b)}</td>
    <td class="r">${istEin(b) ? "+ " : b.art === "umbuchung" ? "" : "− "}${euro(b.betrag)}</td>${schreibt ? `<td class="r">${knoepfe(b)}</td>` : ""}</tr>${schreibt ? editZeile(b, 3) : ""}`).join("") + `</tbody></table>`;

const BEREICHE = {offen: "Offene<br>Beträge", ausgaben: "Einnahmen<br>Ausgaben", konto: "Konto", jahr: "Jahres-<br>übersicht"};
const letzteSicherung = () => Math.max(zahl(kasseStart && kasseStart.sicherung && kasseStart.sicherung.z), zahl(laden(LOKAL.sicherung)));
function viewKassenbuch() {
  if (gesperrt()) return pinAnsicht("Das Kassenbuch");
  if (!kasseDa()) return `<p class="note">Wird geladen …</p>`;
  const schreibt = istKassierer(), st = R.kassenstand(D()), s = letzteSicherung(), tage = Math.floor((Date.now() - s) / 864e5), begonnen = kasseStart && kasseStart.bar != null, falsch = begonnen ? R.auffaelliges(D()) : [];
  let h = schreibt && (!s || tage > SICHERUNG_TAGE) ? `<p class="note alt">${s ? `Letzte Datensicherung vor ${tage} Tagen` : "Noch keine Datensicherung gemacht"} – siehe Einstellungen → Datensicherung.</p>` : "";
  h += !begonnen ? `<p class="note alt">Noch keine Anfangsbestände – ${schreibt ? "bitte unter Einstellungen → Kassenbuch-Start eintragen" : "der Kassierer trägt sie ein"}.</p>`
    : `<div class="card kstand"><div><span class="hint">Kasse (bar)</span><b>${eur(st.bar)}</b></div><button class="zaehlknopf" data-cmd="zaehlen" aria-expanded="${zaehlenOffen}" aria-label="Bargeld zählen" title="Bargeld zählen">🧮</button>
      <div class="r"><span class="hint">Konto</span><b>${eur(st.konto)}</b></div></div>${zaehlenOffen ? zaehlhilfe(st.bar) : ""}`;
  if (falsch.length) h += `<div class="note alt"><b>Bitte prüfen:</b>${falsch.slice(0, 5).map(t => `<br>${esc(t)}`).join("")}${falsch.length > 5 ? `<br>… und ${falsch.length - 5} weitere` : ""}</div>`;
  return h + `<div class="row kbleiste">${Object.entries(BEREICHE).map(([k, n]) => `<button class="chip" data-cmd="kbAnsicht" data-k="${k}" aria-pressed="${kbAnsicht === k}">${n}</button>`).join("")}</div>`
    + {offen: kbOffen, ausgaben: kbAusgaben, konto: kbKonto, jahr: kbJahr}[kbAnsicht](schreibt);
}

// Zählhilfe für Scheine und Münzen – bleibt nur auf diesem Gerät, bucht nichts
const STUECKE = [500, 200, 100, 50, 20, 10, 5, 2, 1, 0.5, 0.2, 0.1, 0.05, 0.02, 0.01];
let zaehlenOffen = false;
const zaehlStand = () => { const z = laden(LOKAL.zaehlung); return istObjekt(z) && istObjekt(z.n) ? z : {n: {}, z: 0}; };
const zaehlErgebnis = (n, soll) => { const s = rund(STUECKE.reduce((t, w) => t + w * ganz(n[w]), 0)), d = rund(s - soll);
  return `Gezählt <b>${eur(s)}</b> – ${!d ? `<span class="gr">passt ✓</span>` : `<span class="rot">${eur(Math.abs(d))} ${d < 0 ? "zu wenig" : "zu viel"}</span>`}`; };
function zaehlhilfe(soll) {
  const z = zaehlStand(), name = w => w >= 1 ? w + " €" : Math.round(w * 100) + " ct";
  return `<div class="card zaehl"><div class="zaehlgitter">${STUECKE.map(w => `<label><span>${name(w)}</span><input data-zaehl="${w}" inputmode="numeric" placeholder="0" value="${ganz(z.n[w]) || ""}"></label>`).join("")}</div>
    <p id="zaehlErgebnis" data-soll="${soll}">${zaehlErgebnis(z.n, soll)}</p>${z.z ? `<p class="hint">Zuletzt gezählt am ${zeitpunkt(z.z)}.</p>` : ""}
    <div class="row"><button class="btn2" data-cmd="neuZaehlen">Neu zählen</button></div>
    <p class="hint">Stimmt etwas nicht, erst suchen. Eine Korrektur buchst du dann selbst unter „Einnahmen/Ausgaben“.</p></div>`;
}
function kbOffen(schreibt) {
  const liste = alleMitglieder().map(m => ({m, a: R.auszug(D(), m.id)})).filter(x => x.m.aktiv !== false || x.a.stand !== 0), sp = schreibt ? 4 : 2;
  const summe = rund(liste.reduce((t, x) => t + Math.max(0, x.a.stand), 0));
  return `<h2>Offene Beträge<span>gesamt ${euro(summe)}</span></h2><div class="card"><table class="op"><thead><tr><th>Name</th><th>offen</th>${schreibt ? "<th>Zahlung €</th><th></th>" : ""}</tr></thead><tbody>`
    + liste.map(({m, a}) => `<tr><td><button class="nlink" data-cmd="standVon" data-mid="${esc(m.id)}" aria-expanded="${standVon === m.id}">${esc(kurz(m.name))}</button>${m.aktiv === false ? `<small class="hint">passiv</small>` : ""}</td>
      <td class="r ${a.stand > 0 ? "rot" : "gr"}">${euro(a.stand)}${a.stand < 0 ? `<small class="hint">Guthaben</small>` : ""}</td>
      ${schreibt ? `<td><input id="z-${esc(m.id)}" data-zahlung="${esc(m.id)}" inputmode="decimal" placeholder="0" aria-label="Zahlung ${esc(m.name)}"></td><td>${wegWahl("z:" + m.id)}</td>` : ""}</tr>
      ${standVon === m.id ? `<tr class="detail"><td colspan="${sp}">${mitgliedDetail(m, a, schreibt)}</td></tr>` : ""}`).join("") + `</tbody></table>`
    + (schreibt ? datumFeld("zDatum", "Datum der Zahlungen") + `<div class="row"><button class="btn" data-cmd="zahlungenSpeichern">Zahlungen speichern</button></div>` : "")
    + `<p class="hint">Name antippen zeigt den Verlauf${schreibt ? " – dort Gutschriften eintragen und falsche Buchungen ändern" : ""}.</p></div>`;
}
const mitgliedDetail = (m, a, schreibt) => `<div class="detailbox"><b>${esc(m.name)}</b>${verlaufTabelle(a.zeilen, schreibt)}`
  + (schreibt ? `<p class="hint">Gutschrift, z. B. wenn ${esc(kurz(m.name))} etwas für den Verein ausgelegt hat:</p>
    <div class="field"><input id="gBetrag" inputmode="decimal" placeholder="Betrag" aria-label="Betrag">${katAuswahl("gKat", kategorien().includes("Getränke") ? "Getränke" : "")}</div>
    ${notizFeld("gNotiz", "Kommentar, z. B. Getränke Grillfest")}${datumFeld("gDatum", "Datum")}${belegKnopf()}
    <div class="row"><button class="btn2" data-cmd="gutschrift" data-mid="${esc(m.id)}">Gutschrift eintragen</button></div>` : "") + `</div>`;

// Liste nach Kegeljahren: das laufende offen, frühere zugeklappt mit einer Zeile Übersicht
const nachJahren = (l, schluesselText, inhalt, info) => { const laufend = kegeljahr(heute()).key;
  return R.nachKegeljahr(stamm, l).map(([key, titel, bl]) => key === laufend && schluesselText !== "belege" ? `<div class="card"><p class="hint"><b>${esc(titel)}</b></p>${inhalt(bl, true)}</div>`
    : klappe(schluesselText + key, false, zweiZeilig(titel, info(bl)), inhalt(bl, false), "card ab zwei")).join(""); };
function kbAusgaben(schreibt) {
  const l = buchungen.filter(b => ["ausgabe", "einnahme", "umbuchung", "gutschrift"].includes(b.art)).sort(R.neuesteZuerst), summe = (bl, art) => euro(bl.filter(b => b.art === art).reduce((t, b) => t + b.betrag, 0));
  return (schreibt ? `<h2>Neue Buchung</h2><div class="card">
    ${feld("nArt", "Art", auswahl("nArt", [["ausgabe", "Ausgabe"], ["einnahme", "Einnahme"], ["umbuchung-konto", "Bargeld aufs Konto eingezahlt"], ["umbuchung-bar", "Bargeld vom Konto abgehoben"]], "ausgabe"))}
    ${datumFeld("nDatum", "Datum")}${betragFeld("nBetrag", "Betrag €")}<div class="field"><span>Bezahlt</span>${wegWahl("nWeg")}</div>
    ${feld("nKat", "Kategorie", katAuswahl("nKat"))}${notizFeld("nNotiz", "Kommentar, z. B. Blumen Geburtstag")}${belegKnopf()}
    <div class="row"><button class="btn" data-cmd="buchungNeu">Buchung speichern</button></div>
    <p class="hint">Bei Umbuchungen zählen Kategorie und „Bezahlt“ nicht.</p><p class="hint">Gästegeld: Einnahme, bar, Kategorie „Gäste“.</p></div>` : "")
    + `<h2>Buchungen<span>${l.length}</span></h2>` + (l.length ? nachJahren(l, "bu", (bl, laufend) => { const zeig = !laufend || alleBuchungenZeigen ? bl : bl.slice(0, 30);
      return buchungsListe(zeig, schreibt) + (bl.length > zeig.length ? `<button class="leise" data-cmd="alleBuchungen">Alle ${bl.length} anzeigen</button>` : ""); },
      bl => `${mehr(bl.length, "Buchung", "Buchungen")}<br>Einnahmen ${summe(bl, "einnahme")}<br>Ausgaben ${summe(bl, "ausgabe")}`) : `<div class="card"><p class="hint">Keine Buchungen.</p></div>`) + belegUebersicht();
}
// Alle Belege an einer Stelle
function belegUebersicht() {
  const mit = buchungen.filter(b => b.belege.length).sort(R.neuesteZuerst), fotos = l => mehr(l.reduce((t, b) => t + b.belege.length, 0), "Foto", "Fotos");
  return `<h2>Belege<span>${fotos(mit)}</span></h2>` + (!mit.length ? `<p class="hint">Noch keine Belege.</p>` : nachJahren(mit, "belege", bl => bl.map(b =>
    `<div class="beleg"><small><b>${belegNrText(b)}</b> · ${kurzDatum(b.datum)} · ${esc(buchungText(b))}${b.notiz ? ": " + esc(b.notiz) : ""} · ${euro(b.betrag)}</small>${belegFotos(b)}</div>`).join(""), fotos)
    + `<p class="hint">Fotos werden erst beim Antippen von „laden“ aus der Cloud geholt. Foto antippen = groß.</p><p class="hint">Die Belegnummer bleibt für immer gleich. Schreib sie am besten auf die Papierquittung.</p>`);
}

/* ===== Konto: alle Bewegungen auf dem Vereinskonto, Kontoauszug (CSV) einlesen ===== */
let kontoImport = null;                                                        // laufender Import: {csv, kopf, sp, fehlt, zeilen, unlesbar}
function kbKonto(schreibt) {
  const beginn = kassenStart(), az = kasseStart && istObjekt(kasseStart.kontoauszug) && istTag(kasseStart.kontoauszug.datum) ? kasseStart.kontoauszug : null;
  let stand = zahl(kasseStart && kasseStart.konto), h = "";
  const l = buchungen.filter(b => b.datum > beginn && b.datum <= heute() && R.aufsKonto(b)).sort(R.aeltesteZuerst).map(b => { stand = rund(stand + R.aufsKonto(b)); return Object.assign({}, b, {_stand: stand}); }).reverse();
  if (az && az.datum > beginn) { const app = R.kassenstand(D(), az.datum).konto, diff = rund(app - zahl(az.saldo));
    h += `<p class="note${diff ? " alt" : ""}">Letzter Kontoauszug: Saldo ${eur(zahl(az.saldo))} am ${datumText(az.datum)} – ${diff ? `App: ${eur(app)}, Differenz ${eur(diff)}` : "stimmt mit der App überein ✓"}</p>`; }
  h += `<h2>Kontobewegungen<span>${l.length}</span></h2>`;
  if (!l.length) h += `<div class="card"><p class="hint">Noch keine Kontobewegungen seit ${datumText(beginn)}.</p></div>`;
  else h += nachJahren(l, "ko", bl => `<table class="vl"><tbody>` + bl.map(b => `<tr class="${R.aufsKonto(b) > 0 ? "zahl" : ""}"><td>${kurzDatum(b.datum)}<small>${esc(buchungText(b))}${b.notiz ? ": " + esc(b.notiz) : ""}${b.bank ? " · 🏦" : ""}</small></td>
      <td class="r d">${R.aufsKonto(b) > 0 ? "+ " : "− "}${euro(Math.abs(R.aufsKonto(b)))}</td><td class="r st">${eur(b._stand)}</td></tr>`).join("") + `</tbody></table>`, bl => mehr(bl.length, "Bewegung", "Bewegungen"))
    + `<p class="hint">${l.some(b => b.bank) ? "🏦 = aus einem eingelesenen Kontoauszug. " : ""}Rechte Spalte = Kontostand danach.</p>`;
  return h + (schreibt ? kontoImportBereich() : "");
}
function kontoImportBereich() {
  const k = kontoImport;
  let h = `<div class="card" id="kontoImport"><b>Kontoauszug einlesen</b>
    <p class="hint">CSV-Datei aus dem Online-Banking. Die Datei wird nur auf diesem Gerät gelesen. Übernommen werden nur Datum, Name, Verwendungszweck, Betrag und Saldo.</p>
    <p class="hint">Spalten mit Kontonummern (IBAN, BIC) am besten vorher aus der Datei löschen.</p>
    <div class="row"><label class="btn2 fotoknopf">CSV-Datei wählen<input type="file" accept=".csv,text/csv,text/plain" data-csv></label>${k ? `<button class="btn2" data-cmd="importAbbrechen">Abbrechen</button>` : ""}</div>`;
  if (!k) return h + `</div>`;
  if (k.fehlt.length) return h + `<p class="note alt">Nicht alle Spalten erkannt – bitte einmal zuordnen. Die App merkt sich das für diese Bank.</p>
    ${Object.entries({datum: "Buchungstag", name: "Name", betrag: "Betrag", zweck: "Verwendungszweck", saldo: "Saldo"}).map(([f, n]) => `<div class="field"><label for="sp-${f}">${n}</label><select id="sp-${f}" data-sofort data-spalte="${f}"><option value="-1">– keine –</option>${k.kopf.map((t, i) =>
      `<option value="${i}"${k.sp[f] === i ? " selected" : ""}>${esc(t || "Spalte " + (i + 1))}</option>`).join("")}</select></div>`).join("")}
    <div class="row"><button class="btn" data-cmd="importSpalten">Weiter</button></div></div>`;
  const zaehl = st => k.zeilen.filter(x => x.status === st).length;
  const wahl = (x, i, f, werte) => `<select data-ki="${i}" data-f="${f}">${werte.map(([v, t]) => `<option value="${esc(v)}"${x[f] === v ? " selected" : ""}>${esc(t)}</option>`).join("")}</select>`;
  const arten = x => x.betrag > 0 ? [["monat", "Monatsbeitrag"], ["zahlung", "Strafen-Zahlung"], ["einnahme", "Einnahme"], ["umbuchung", "Bargeld eingezahlt"], ["weg", "nicht übernehmen"]] : [["ausgabe", "Ausgabe"], ["umbuchung", "Bargeld abgehoben"], ["weg", "nicht übernehmen"]];
  const zeile = (x, i) => { if (!["neu", "verknuepfen"].includes(x.status)) return ""; const ziel = x.ziel && buchungen.find(b => b.id === x.ziel);
    return `<tr class="${x.betrag > 0 ? "zahl" : ""}"><td>${kurzDatum(x.datum)}<small>${esc(x.name)}${x.zweck ? ": " + esc(x.zweck) : ""}</small>
      ${ziel ? `<small>Schon gebucht: ${kurzDatum(ziel.datum)} ${esc(buchungText(ziel))}</small>` : ""}
      <div class="importwahl">${ziel ? wahl(x, i, "status", [["verknuepfen", "ist diese Buchung"], ["neu", "ist eine neue Buchung"]]) : ""}
      ${x.status === "neu" ? wahl(x, i, "art", arten(x)) + (["monat", "zahlung"].includes(x.art) ? wahl(x, i, "mid", [["", "– Mitglied –"]].concat(alleMitglieder().map(m => [m.id, m.name]))) : ["einnahme", "ausgabe"].includes(x.art) ? wahl(x, i, "kat", kategorien().map(c => [c, c])) : "") : ""}</div></td>
      <td class="r">${x.betrag > 0 ? "+ " : "− "}${euro(Math.abs(x.betrag))}</td></tr>`; };
  return h + `<p class="hint">${mehr(k.zeilen.length, "Zeile", "Zeilen")}: ${zaehl("neu")} neu · ${zaehl("verknuepfen")} schon gebucht · ${zaehl("da")} schon eingelesen · ${zaehl("vor")} vor dem Stichtag${zaehl("kuenftig") ? ` · ${zaehl("kuenftig")} in der Zukunft (beim nächsten Auszug)` : ""}</p>
    ${k.unlesbar ? `<p class="note alt">${mehr(k.unlesbar, "Zeile hat", "Zeilen haben")} kein lesbares Datum oder keinen lesbaren Betrag und ${k.unlesbar === 1 ? "fehlt" : "fehlen"} hier. Bitte in der Datei nachsehen.</p>` : ""}
    <table class="vl import"><tbody>${k.zeilen.map(zeile).join("")}</tbody></table>
    <div class="row"><button class="btn" data-cmd="importUebernehmen">Übernehmen</button></div>
    <p class="hint">Monatsbeiträge füllen den ältesten offenen Monat. Strafen-Zahlungen verringern den offenen Betrag des Mitglieds. Nichts wird doppelt angelegt – auch nicht beim erneuten Einlesen.</p></div>`;
}
async function kontoauszugLesen(datei) {
  const K = await import("./konto.js"), bytes = await datei.arrayBuffer(); let text = new TextDecoder("utf-8").decode(bytes);
  if (text.includes("\ufffd")) text = new TextDecoder("windows-1252").decode(bytes);     // manche Banken liefern das alte Windows-Format (Umlaute)
  const csv = K.leseCsv(text);
  if (!csv.kopf.length || !csv.zeilen.length) return zeigeStatus("Die Datei enthält keine Buchungen", true);
  const sp = Object.assign(K.spaltenErkennen(csv.kopf), (laden(LOKAL.csvSpalten) || {})[csv.kopf.join("|")]);
  kontoImport = {csv, kopf: csv.kopf, sp, fehlt: K.PFLICHT.filter(x => !(sp[x] >= 0)), zeilen: [], unlesbar: 0};
  await importAbgleichen(); render(); zumImport();
}
const zumImport = () => { const el = $("kontoImport"); if (el) el.scrollIntoView({block: "start"}); };        // der Bereich steht unten auf der Seite
async function importAbgleichen() {
  const K = await import("./konto.js"), k = kontoImport; if (k.fehlt.length) return;
  const {zeilen, unlesbar} = K.zeilenAus(k.csv, k.sp); k.unlesbar = unlesbar; k.saldo = K.letzterSaldo(zeilen);
  k.zeilen = K.abgleichen(zeilen, {buchungen, start: kassenStart(), heute: heute(), mitglieder: alleMitglieder(), aliase: kasseStart && istObjekt(kasseStart.bankNamen) ? kasseStart.bankNamen : {}, beitrag: monatsbeitrag()});
}

/* ===== Jahresübersicht ===== */
function kbJahr(schreibt) {
  const beginn = kassenStart(), d = D(), jahre = {}, laufend = kegeljahr(heute());
  jahre[laufend.key] = laufend.titel; alleErgebnisse.forEach(e => { const j = kegeljahr(R.tagVonErgebnis(d, e)); jahre[j.key] = j.titel; });
  const summe = (l, f) => rund(l.reduce((t, x) => t + f(x), 0)), betraege = (l, f) => { const r = {}; l.forEach(b => { const k = f(b); r[k] = rund((r[k] || 0) + b.betrag); }); return r; };
  const zeilen = o => Object.keys(o).sort().map(k => zeile2(esc(k), euro(o[k]))).join("") || `<p class="hint">keine</p>`, kat = x => x.kat || "Sonstiges";
  return Object.keys(jahre).sort().reverse().map((key, nr) => {
    const {von, bis} = R.jahrGrenzen(stamm, key), abende = R.abendeZwischen(d, von, bis).map(x => R.abendRechnung(x.e)), rows = abende.flatMap(r => r.rows);
    const faellig = summe(rows, x => x.gesamt), beitraege = summe(rows, x => x.beitrag), gaeste = summe(abende.flatMap(r => r.grows), x => x.gesamt);
    let h = `<h4>Kegelabende</h4>${zeile2("Fällig Mitglieder", euro(faellig))}${zeile2("davon Beiträge", euro(beitraege))}${zeile2("davon Strafen und Spiele", euro(faellig - beitraege))}${gaeste ? zeile2("Gäste", euro(gaeste)) : ""}`;
    if (bis > beginn) {
      const b = buchungen.filter(x => x.datum > von && x.datum <= bis && x.datum > beginn && x.datum <= d.heute), art = a => b.filter(x => x.art === a), stand = R.kassenstand(d, bis);
      const offen = summe(alleMitglieder(), m => summe(R.auszug(d, m.id).zeilen.filter(x => x.datum <= bis), x => x.betrag)), gut = art("gutschrift"), ml = key.startsWith("~") ? [] : R.monatsListe(d, key);
      h += `<h4>Einnahmen</h4>${zeilen(Object.assign({"Zahlungen Mitglieder bar": 0, "Zahlungen Mitglieder Überweisung": 0}, betraege(art("zahlung"), x => "Zahlungen Mitglieder " + WEG[x.weg]), betraege(art("monat"), () => "Monatsbeiträge"), betraege(art("einnahme"), kat)))}
        <h4>Ausgaben</h4>${zeilen(betraege(art("ausgabe"), kat))}${gut.length ? `<h4>Gutschriften (verrechnet)</h4>${zeilen(betraege(gut, kat))}` : ""}
        <h4>${bis > d.heute ? "Stand heute" : "Stand am " + datumText(bis)}</h4>
        ${kasseStart ? zeile2("Kasse (bar)", eur(stand.bar)) + zeile2("Konto", eur(stand.konto)) : `<p class="hint">Anfangsbestände fehlen.</p>`}${zeile2("Offene Beträge der Mitglieder", euro(offen))}
        ${schreibt ? `<div class="row"><button class="btn2" data-cmd="bericht" data-key="${esc(key)}">Kassenbericht (PDF)</button></div>` : ""}`;
      if (ml.length && mitMonatsbeitrag()) h += `<h4>Monatsbeiträge</h4>` + rasterTabelle(schreibt, ml, alleMitglieder().map(m => ({m, k: R.monatsKonto(d, m.id)})).filter(x => (x.m.aktiv !== false || x.k.eigene.length) && ml.some(ym => x.k.nach[ym] && x.k.nach[ym].soll)), false);
    } else h += `<p class="hint">Vor dem Kassenbuch-Start (${datumText(beginn)}) – Kasse und Zahlungen stehen in der Excel.</p>`;
    return klappe("jahr" + key, !nr, `<b>${esc(jahre[key])}</b><span>${mehr(abende.length, "Abend", "Abende")}</span>`, h, "card jahr");
  }).join("") + (mitMonatsbeitrag() ? monatsRaster(schreibt) : "") + aufloesung();
}
// Gedankenspiel: Kasse auflösen
function aufloesung() {
  const a = R.aufloesung(D()); if (!a) return "";
  return klappe("aufloesen", false, zweiZeilig("Gedankenspiel: Kasse auflösen", eur(a.anteil) + " je Mitglied"), zeile2("Kasse + Konto heute", eur(a.geld)) + zeile2("+ was Mitglieder noch schulden (− Guthaben)", eur(a.vermoegen - a.geld))
    + zeile2("<b>Vereinsvermögen</b>", eur(a.vermoegen)) + zeile2(`Anteil je aktivem Mitglied (${a.leute.length})`, eur(a.anteil))
    + `<table class="vl"><tbody>${a.leute.map(x => `<tr><td>${esc(kurz(x.m.name))}${x.offen ? `<small>${x.offen > 0 ? "noch offen " + eur(x.offen) : "Guthaben " + eur(-x.offen)}</small>` : ""}</td><td class="r st">${eur(a.anteil - x.offen)}</td></tr>`).join("")}</tbody></table>
    <p class="hint">Rechte Spalte = Auszahlung, wenn heute aufgelöst würde: Anteil minus eigene offene Beträge (Bargeld und Monatsbeiträge). Passive Mitglieder bekommen nichts; was sie noch schulden, zählt aber zum Vermögen.</p>
    <p class="hint">Der Anteil ist auch der <b>Einstand</b>, den ein neues Mitglied zahlen müsste, um gleichgestellt zu sein.</p>`, "card ab zwei");
}
// Raster der Monatsbeiträge – für das laufende Kegeljahr (mit Spalte „alt“) oder ein früheres
function rasterTabelle(schreibt, monate, mitglieder, mitAlt) {
  const jetzt = monatJetzt(), spalten = (mitAlt ? ["alt"] : []).concat(monate), istFaellig = ym => ym === "alt" || ym <= jetzt;
  const zelle = (x, ym) => { const p = x.k.nach[ym]; if (!p || !p.soll) return `<td><span class="mb leer">–</span></td>`;
    const voll = p.bez >= p.soll, cls = voll ? "an" : p.bez > 0 ? "teil" : istFaellig(ym) ? "fehlt" : "", inhalt = voll ? "✓" : ym === "alt" ? komma(rund(p.soll - p.bez)) : p.bez > 0 ? komma(p.bez) : "·";
    const label = `${x.m.name} ${ym === "alt" ? "früher" : monatText(ym)}: ${voll ? "bezahlt" : p.bez > 0 ? komma(p.bez) + " € von " + komma(p.soll) : "offen"}`;
    return `<td>${schreibt ? `<button class="mb ${cls}" data-cmd="monatAuf" data-mid="${esc(x.m.id)}" data-ym="${ym === "alt" ? "" : ym}" aria-label="${esc(label)}">${inhalt}</button>` : `<span class="mb ${cls}" aria-label="${esc(label)}">${inhalt}</span>`}</td>`; };
  const offen = x => rund(spalten.filter(istFaellig).map(ym => x.k.nach[ym]).filter(Boolean).reduce((t, p) => t + p.soll - p.bez, 0));
  return `<div class="breit"><table class="monate"><thead><tr><th>Name</th><th>offen</th>${spalten.map(ym => ym === "alt" ? "<th>alt</th>" : `<th>${monatName(ym)}<small>${ym.slice(2, 4)}</small></th>`).join("")}</tr></thead><tbody>`
    + mitglieder.map(x => { const o = offen(x); return `<tr><td>${schreibt ? `<button class="nlink" data-cmd="monatAuf" data-mid="${esc(x.m.id)}" data-ym="">${esc(kurz(x.m.name))}</button>` : esc(kurz(x.m.name))}</td>
      <td class="${o > 0 ? "rot" : "gr"}"><b>${euro(o)}</b></td>${spalten.map(ym => zelle(x, ym)).join("")}</tr>`; }).join("") + `</tbody></table></div>`;
}
function monatsRaster(schreibt) {
  const monate = R.monatsListe(D()), mitglieder = alleMitglieder().map(m => ({m, k: R.monatsKonto(D(), m.id)})).filter(x => x.m.aktiv !== false || (R.offenePause(x.m) && x.k.offen > 0));
  const x = schreibt && monatFuer && mitglieder.find(y => y.m.id === monatFuer.mid), k = x && x.k;
  return `<h2>Monatsbeiträge<span>${euro(monatsbeitrag())} je Monat aufs Konto</span></h2>` + rasterTabelle(schreibt, monate, mitglieder, mitglieder.some(y => y.k.nach.alt.soll > 0))
    + `<p class="hint">✓ bezahlt · Zahl = Teilbetrag bzw. bei „alt“ der offene Rest in € · rot = fällig und offen · – = kein Beitrag.</p><p class="hint">„alt“ = noch offen aus früheren Kegeljahren bzw. vor dem Kassenbuch-Start. Frühere Kegeljahre stehen zugeklappt oben im jeweiligen Kegeljahr.</p>`
    + (x ? `<div class="card" id="monatform"><b>Monatsbeitrag ${esc(x.m.name)}</b><p class="hint">Fällig bis heute ${euro(k.faellig)}, eingegangen ${euro(k.bezahlt)}, offen ${euro(k.offen)}.</p>
      ${betragFeld("mBetrag", "Betrag €", komma(monatFuer.ym ? R.beitragIm(stamm, monatFuer.ym) : monatsbeitrag()))}${datumFeld("mDatum", "Eingegangen am")}
      ${feld("mMonat", "Für Monat", monatsWahl("mMonat", "automatisch (ältester offener)", k.plaetze.filter(p => !p.vor && p.soll).map(p => p.k).concat(monate), monatFuer.ym))}${notizFeld("mNotiz", "Notiz, z. B. Nachzahlung")}
      <div class="row"><button class="btn" data-cmd="monatSpeichern" data-mid="${esc(x.m.id)}">Eintragen</button><button class="btn2" data-cmd="monatZu">Schließen</button></div>
      <p class="hint">Mehr als ein Monatsbeitrag (z. B. 55 €) wird automatisch auf die offenen Monate verteilt.</p>
      ${k.eigene.length ? `<h4>Bisherige Monatsbeiträge</h4>${buchungsListe(k.eigene.slice().reverse(), true)}` : ""}</div>` : "");
}

/* ===== Ansicht: Einstellungen ===== */
const schalter = (cmd, an, text, k = "") => `<div class="row"><button class="chip schalter" data-cmd="${cmd}" data-k="${k}" aria-pressed="${!!an}" aria-label="${esc(text.replace(/<[^>]*>/g, ""))}">${an ? "An" : "Aus"}</button><span>${text}</span></div>`;
const versionsZeile = () => `<p class="hint fuss">Kegelkasse mobil · Version ${VERSION}<br>entwickelt von Matthias Mattenklotz</p>`;
const hilfeBlick = () => ({verwalter: istVerwalter(), kassierer: istKassierer(), erfassen: geraet.erfassen || stiftBeiMir() || istVerwalter(), version: VERSION});
function viewEinstellungen() {
  // jeder Abschnitt einklappbar, standardmäßig zu – nur aufklappen, was man ändern will
  const ab = (key, titel, inhalt, info = "", offen = false) => klappe("set-" + key, offen, zweiZeilig(titel, info), inhalt, "card ab");
  const knopf = (cmd, text) => `<button class="btn2" data-cmd="${cmd}">${text}</button>`;
  let h = hilfe(hilfeOffen, hilfeBlick()) + `<h2>Dieses Handy</h2>
    <div class="card"><p class="hint">Angemeldet als <b>${esc(nameVon(ich.m))}</b>${rolleVon(meinDoc()) ? " (" + rolleVon(meinDoc()) + ")" : ""}</p>
    ${schalter("pushUmschalten", geraet.push, "Mitteilungen")}
    <p class="hint">${pushMeldung ? `<span class="alt">${esc(pushMeldung)}</span>` : "Erinnerung zum Zu- und Absagen, Ergebnis ist da, Abend fällt aus oder ist verschoben – je nachdem, was der Kassierer eingestellt hat."}</p>
    ${schalter("erfassenUmschalten", geraet.erfassen, "Strafen erfassen (Schriftführer)")}<p class="hint">Nur einschalten, wenn du an einem Abend die Strafen aufschreibst.</p>
    ${istVerwalter() ? `${schalter("kassenbuchUmschalten", geraet.kassenbuch !== false, "Reiter Kassenbuch anzeigen")}<p class="hint">Blendet den Reiter nur auf diesem Gerät aus – deine Rechte bleiben.</p><h3>PIN für dieses Gerät</h3>${pinBereich()}` : ""}</div>`;
  if (!istVerwalter()) return h + versionsZeile();
  if (gesperrt()) return h + `<p class="abschnitt">Für Kassierer und Kegelvater</p>` + pinAnsicht("Dieser Bereich") + versionsZeile();
  const kas = finde("Kassierer"), kv = finde("Kegelvater"), a = abschluesse();
  h += `<p class="abschnitt">Für Kassierer und Kegelvater</p>`
    + ab("mitglieder", "Mitglieder und Geräte", `${mitgliederListe()}<div class="field"><input id="neuMitglied" class="wide" maxlength="40" placeholder="Neues Mitglied, z. B. Tom M." aria-label="Neues Mitglied"></div>${knopf("mitgliedNeu", "Mitglied hinzufügen")}
      <p class="hint">Neue Mitglieder zahlen den Monatsbeitrag ab dem nächsten Monat.</p>`, `${aktive().length} aktiv${verwaltung && !verwaltung.fehler ? `, ${mehr(verwaltung.geraete.length, "Gerät", "Geräte")}` : ""}`)
    + ab("rollen", "Rollen", rollenBereich(), `${kas ? esc(kurz(kas.name)) : "–"} / ${kv ? esc(kurz(kv.name)) : "–"}`)
    + ab("termine", "Termine", termineBereich(knopf), datumText(tagVon(cur)))
    + ab("zugriffe", "Zugriffe", zugriffeAnzeige(), "Schätzung");
  if (!istKassierer()) return h + versionsZeile();
  const gesichert = letzteSicherung();
  return h + `<p class="abschnitt">Nur für den Kassierer</p>`
    + ab("betraege", "Beträge", betraegeBereich(knopf))
    + ab("strafen", "Strafen", `${R.strafen(stamm).map((s, i) => feld("c-s" + i, s.name, `<input id="c-s${i}" data-sofort data-s="${esc(s.id)}" inputmode="decimal" value="${komma(s.betrag)}">`)).join("")}
      <div class="field"><input id="neuStrafe" class="wide" maxlength="30" placeholder="Neue Strafe" aria-label="Neue Strafe"><input id="neuBetrag" inputmode="decimal" placeholder="Betrag" aria-label="Betrag"></div>${knopf("strafeNeu", "Strafe hinzufügen")}
      <p class="hint">Neue Beträge gelten für alle Abende, die noch nicht abgeschlossen sind.</p>`, `${R.strafen(stamm).length}`)
    + ab("push", "Mitteilungen", pushBereich(knopf), pushEinst ? (pushEinst.an ? "an" : "aus") : "")
    + ab("kegeljahr", "Kegeljahr", `<p class="hint">Ein Kegeljahr endet mit dem Jahresabschluss (Generalversammlung). Danach beginnt das nächste.</p>
      ${a.map((d, i) => `<div class="row"><span>Jahresabschluss am <b>${datumText(d)}</b></span>${i === a.length - 1 ? knopf("abschlussWeg", "Entfernen") : ""}</div>`).join("")}<p class="hint">Laufend: ${esc(kegeljahr(heute()).titel)}</p>
      ${feld("abschlussAm", "Neuer Jahresabschluss am", `<input type="date" id="abschlussAm" max="${heute()}">`)}${knopf("abschlussNeu", "Jahresabschluss eintragen")}`, a.length ? "seit " + datumText(letztes(a)) : "")
    + ab("kategorien", "Kategorien", kategorien().map((k, i) => `<div class="field"><input class="wide" data-kat="${i}" maxlength="30" value="${esc(k)}" aria-label="Kategorie ${i + 1}"><button class="mini" data-cmd="katWeg" data-i="${i}" aria-label="${esc(k)} entfernen">×</button></div>`).join("")
      + `<div class="field"><input id="neuKat" class="wide" maxlength="30" placeholder="Neue Kategorie" aria-label="Neue Kategorie">${knopf("katNeu", "Hinzufügen")}</div><p class="hint">Antippen und überschreiben = umbenennen. Schon gespeicherte Buchungen behalten ihre Kategorie.</p>`, `${kategorien().length}`)
    + ab("sicherung", "Datensicherung", `<p class="hint">${gesichert ? "Letzte Sicherung: " + zeitpunkt(gesichert) : "Noch keine Sicherung gemacht."}</p>
      <div class="row">${knopf("sicherungSpeichern", "Sicherung speichern")}<label class="btn2 fotoknopf">Sicherung einspielen<input type="file" accept=".json,application/json" data-sicherung></label></div>${sicherungKarte()}
      <div class="row">${knopf("belegeZip", "Alle Belege speichern (ZIP)")}</div>
      <p class="hint">„Sicherung speichern“ erzeugt zwei Dateien: <b>…json</b> zum Wiedereinspielen in die App und <b>…csv</b> zum Lesen in Excel.</p><p class="hint">Die Belegfotos sichert „Alle Belege speichern“ mit sprechenden Dateinamen und einer Liste dazu.</p>`, gesichert ? tagAus(gesichert) : "noch nie")
    + ab("loeschen", "Abend löschen", `<div class="row">${haltKnopf("abendLoeschen", `Ganzen Abend vom ${datumText(tagVon(cur))} löschen`, "den ganzen Abend zu löschen")}</div>
      <p class="hint">Löscht Strafen, Ergebnis, Zusagen und Verlauf dieses Abends – für alle. Buchungen im Kassenbuch bleiben. Zum Löschen den Knopf gedrückt halten.</p>`, datumText(tagVon(cur)))
    + (kasseDa() ? kassenStartBereich(ab) : "") + versionsZeile();
}
function pinBereich() {
  const da = !!pinDaten();
  return `<p><b>Auf diesem Gerät ist ${da ? "eine" : "keine"} PIN eingerichtet.</b></p><p class="hint">Sperrt Kassenbuch und Verwaltung auf diesem Gerät. Mehr unter Hilfe → Verwaltung.</p>`
    + (da ? gesperrt() ? "" : `<div class="row"><button class="btn2" data-cmd="pinEntfernen">PIN entfernen</button></div>`
      : `<form id="pinneuform">${feld("pinNeu", "Neue PIN", `<input id="pinNeu" type="password" inputmode="numeric" autocomplete="off" maxlength="8" placeholder="4–8 Ziffern">`)}<button class="btn2">PIN festlegen</button></form>${meldung(pinMeldung)}`);
}
function termineBereich(knopf) {
  const t = termine(), neu = (t.verschoben || {})[cur], aus = ausgefallen(cur);
  return `<p class="hint">Gilt für den oben gewählten Abend vom <b>${datumText(tagVon(cur))}</b> (mit den Pfeilen wechseln).</p>
    ${neu ? `<div class="row"><span>Verschoben vom ${datumText(cur)} auf <b>${datumText(neu)}</b></span>${knopf("verschiebenWeg", "Zurücksetzen")}</div>` : feld("t-verschieben", "Verschieben auf", `<input type="date" id="t-verschieben" value="${cur}">`) + knopf("verschieben", "Verschieben")}
    ${aus != null ? `<div class="row"><span>Ausgefallen${aus ? ": " + esc(aus) : ""}</span>${knopf("ausfallWeg", "Rückgängig")}</div>`
      : `<div class="field"><input id="t-grund" class="wide" maxlength="80" placeholder="Grund, z. B. Gaststätte geschlossen" aria-label="Grund"></div>${knopf("ausfall", "Als ausgefallen markieren")}<p class="hint">Bei einem ausgefallenen Abend zahlt jeder nur den Beitrag.</p>`}
    <h3>Rhythmus</h3>
    ${(t.segmente || []).map((s, i) => `<div class="row"><span>ab ${datumText(s.ab)} alle ${s.tage} Tage</span>${i ? `<button class="btn2" data-cmd="rhythmusWeg" data-i="${i}">Entfernen</button>` : ""}</div>`).join("")}
    ${feld("rhythmusAb", "Neuer Rhythmus ab", `<input type="date" id="rhythmusAb" min="${heute()}">`)}${feld("rhythmusTage", "alle … Tage", `<input id="rhythmusTage" inputmode="numeric" value="28">`)}${knopf("rhythmusNeu", "Rhythmus ändern")}
    <p class="hint">Abende vor dem Datum bleiben, wie sie sind. Das erste Datum ist der erste Abend im neuen Rhythmus.</p>`;
}
function betraegeBereich(knopf) {
  const st = R.beitragsStufen(stamm), sofort = (id, label, wert) => feld(id, label, `<input id="${id}" data-sofort inputmode="decimal" value="${komma(wert)}">`), monate = Array.from({length: 18}, (_, i) => R.monatPlus(monatJetzt(), i - 5));
  return sofort("c-beitrag", "Beitrag je Kegelabend €", R.preis(stamm, "beitrag")) + sofort("c-neune", "Alle Neune: zahlt jeder andere €", R.preis(stamm, "alleNeune"))
    + `<p class="hint">Gilt für alle Abende, die noch nicht abgeschlossen sind.</p><h3>Monatsbeitrag aufs Konto</h3>
    ${st.map((s, i) => `<div class="row"><span>${euro(s.betrag)} ${s.ab ? "ab " + monatText(s.ab) : "von Anfang an"}</span>${i && i === st.length - 1 ? knopf("beitragWeg", "Entfernen") : ""}</div>`).join("")}
    ${betragFeld("mbBetrag", "Neuer Monatsbeitrag €")}${feld("mbAb", "gilt ab", monatsWahl("mbAb", "", monate, R.monatPlus(monatJetzt(), 1)))}${knopf("beitragNeu", "Monatsbeitrag ändern")}<p class="hint">Frühere Monate bleiben unverändert.</p>`;
}
function kassenStartBereich(ab) {
  const da = id => buchungen.find(b => b.id === id), wert = id => da(id) ? komma(da(id).betrag) : "", klein = (id, w, m) => `<input id="${id}" inputmode="decimal" placeholder="0" value="${esc(w)}" aria-label="${esc(m.name)}">`;
  const seit = Array.from({length: 24}, (_, i) => R.monatPlus(kassenStart().slice(0, 7), -i));
  return ab("kassenstart", "Kassenbuch-Start", `<p class="hint">Einmalig: Stand zum Jahresabschluss aus der Excel. Ab dem Tag danach rechnet die App selbst.</p>
    ${feld("ksTag", "Stichtag", `<input type="date" id="ksTag" max="${heute()}" value="${kassenStart()}">`)}${betragFeld("ksBar", "Kasse (bar) €", kasseStart && kasseStart.bar != null ? komma(kasseStart.bar) : "")}${betragFeld("ksKonto", "Konto €", kasseStart && kasseStart.konto != null ? komma(kasseStart.konto) : "")}
    ${betragFeld("ksMonat", "Monatsbeitrag am Anfang €", komma(R.beitragsStufen(stamm)[0].betrag))}
    <h3>Offen je Mitglied am Stichtag</h3><p class="hint">Guthaben mit Minus eingeben, z. B. -5.</p>
    <table class="liste kstart"><thead><tr><th>Name</th><th>Kegeln €</th><th>Monats&shy;beiträge €</th><th>offen seit</th></tr></thead><tbody>
    ${alleMitglieder().map(m => `<tr><td>${esc(kurz(m.name))}</td><td>${klein("ue-" + esc(m.id), wert("ue_" + m.id), m)}</td><td>${klein("mu-" + esc(m.id), wert("mu_" + m.id), m)}</td><td>${monatsWahl("ab-" + esc(m.id), "–", seit, (da("mu_" + m.id) || {}).ab || "", "offen seit")}</td></tr>`).join("")}</tbody></table>
    <p class="hint">„offen seit“ nur, wenn der offene Monatsbetrag aus ganzen Monaten besteht (z. B. 140 € = Mai bis Nov). Dann zeigt „Mein Stand“ jeden Monat einzeln.</p>
    <div class="row"><button class="btn" data-cmd="kassenStartSpeichern">Kassenbuch-Start speichern</button></div>`, kasseStart ? `Stichtag ${datumText(kassenStart())}` : "Noch nicht eingetragen", !kasseStart);
}
// Zugriffszähler: jedes Gerät meldet seine Summe gebündelt (Tageswechsel wie bei Firebase um 9 Uhr)
const statTag = () => new Date().toLocaleDateString("en-CA", {timeZone: "America/Los_Angeles"});
let statistik = null, statistikLaedt = false;
function statSenden() {
  const z = fb.zaehler; if (!z || !ich || !uid || !navigator.onLine || (!z.r && !z.w)) return;
  const r = z.r, w = z.w, t = statTag(); z.r = 0; z.w = 0;
  fb.schreiben("statistik/" + t.slice(0, 7), {t: {[t.slice(8)]: {r: fb.plus(r), w: fb.plus(w)}}}).catch(() => {});
}
setInterval(statSenden, 3600000);
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") statSenden(); });
async function ladeStatistik() {
  if (statistikLaedt) return; statistikLaedt = true;
  const t = statTag(), d = new Date(t + "T12:00:00"), vor = new Date(d.getFullYear(), d.getMonth() - 1, 1);
  const monate = [t.slice(0, 7), `${vor.getFullYear()}-${String(vor.getMonth() + 1).padStart(2, "0")}`];
  const l = await Promise.all(monate.map(m => fb.lesen("statistik/" + m).catch(() => null)));
  statistik = {}; l.forEach((x, i) => { if (x && istObjekt(x.t)) Object.keys(x.t).forEach(tag => statistik[monate[i] + "-" + tag] = x.t[tag]); });
  statistikLaedt = false; planeRender();
}
function zugriffeAnzeige() {
  if (!statistik) { ladeStatistik(); return `<p class="hint">Wird geladen …</p>`; }
  const t = statTag(), tage = [];
  for (let i = 6; i >= 0; i--) { const d = new Date(t + "T12:00:00"); d.setDate(d.getDate() - i); tage.push(schluessel(d)); }
  const balken = (v, max) => `<i style="width:${v ? Math.max(1, Math.min(100, v / max * 100)) : 0}%"></i>`;
  return `<div class="zugriffe">` + tage.map(tag => { const x = statistik[tag] || {}, r = zahl(x.r), w = zahl(x.w);
    return `<div class="zg"><span>${ausSchluessel(tag).toLocaleDateString("de-DE", {weekday: "short", day: "2-digit", month: "2-digit"})}</span>
      <div class="bal"><div class="l">${balken(r, 50000)}</div><div class="s">${balken(w, 20000)}</div></div>
      <small>${Math.round(r / 500)} % · ${Math.round(w / 200)} %</small></div>`; }).join("")
    + `</div><p class="hint"><b class="lg l">■</b> Lesen von 50.000 · <b class="lg s">■</b> Schreiben von 20.000 pro Tag (Gratis-Grenze, neuer Tag um 9 Uhr). Genaue Zahlen: Firebase-Konsole → Firestore → Nutzung.</p>`;
}
let verwaltungLaedt = false;
async function ladeVerwaltung() {
  if (verwaltungLaedt) return; verwaltungLaedt = true;
  try { const [geraete, codes] = await mitTimeout(Promise.all([fb.liste("geraete"), fb.liste("codes")]), 20000); verwaltung = {geraete, codes}; }
  catch (e) { verwaltung = {geraete: [], codes: [], fehler: true}; fehlerLeise(e); }
  verwaltungLaedt = false; planeRender();
}
const NUR_ONLINE = `<p class="hint">Nur mit Internet verfügbar.</p>`;
// Die Liste zeigt nur an; ✎ klappt ein Mitglied auf. Nur wer noch kein Gerät hat, behält „Code senden“ gleich in der Zeile.
const geraetZeile = g => `<div class="row geraet"><span>${esc(g.g || "Gerät")}<small>${g.z ? "seit " + tagAus(g.z) : ""}${g.id === uid ? " · <b>dieses Gerät</b>" : ""}</small></span>${haltKnopf("geraetWeg", "Abmelden", "das Gerät abzumelden", `data-id="${esc(g.id)}"`)}</div>`;
const verwalterIds = () => mitgliederDocs.filter(rolleVon).map(m => m.id);
function mitgliederListe() {
  if (!verwaltung) { ladeVerwaltung(); return `<p class="hint">Wird geladen …</p>`; }
  const l = alleMitglieder(), geraeteVon = id => verwaltung.geraete.filter(g => g.m === id).sort((a, b) => zahl(a.z) - zahl(b.z)), fremd = verwaltung.geraete.filter(g => !l.some(m => m.id === g.m));
  const leitung = verwaltung.geraete.filter(g => verwalterIds().includes(g.m)).length;
  return (verwaltung.fehler ? NUR_ONLINE : leitung === 1 ? `<p class="note alt">Nur ein einziges Gerät hat Zugang zur Verwaltung. Melde zur Sicherheit ein zweites an, z. B. den PC: ✎ → „Neuen Code senden“.</p>` : "")
    + `<table class="liste"><tbody>` + l.map(m => {
      const geraete = geraeteVon(m.id), n = geraete.length, code = verwaltung.codes.find(c => c.m === m.id), alt = code && Date.now() - zahl(code.z) > CODE_TAGE * 864e5, offen = bearbeiteM === m.id;
      const lage = verwaltung.fehler ? "" : n > 1 ? n + " Geräte" : n ? geraete[0].g || "1 Gerät" : code ? alt ? "Code abgelaufen" : `Code offen seit ${tagAus(code.z)}` : "noch kein Gerät";
      return `<tr><td><b>${esc(m.name)}</b> <small>${[rolleVon(m), m.aktiv === false ? "passiv" : "aktiv"].filter(Boolean).join(" · ")}</small><br><small>${esc(lage)}</small></td>
        <td>${n || verwaltung.fehler ? "" : codeKnopf(m, "Code senden")}</td>
        <td><button class="btn2" data-cmd="mitgliedAendern" data-mid="${esc(m.id)}" aria-expanded="${offen}" aria-label="${esc(m.name)} ändern">✎</button></td></tr>${offen ? `<tr class="detail"><td colspan="3">${mitgliedForm(m, geraete)}</td></tr>` : ""}`; }).join("") + `</tbody></table>`
    + (fremd.length ? `<h3>Geräte ohne Mitglied</h3>${fremd.map(geraetZeile).join("")}` : "");
}
const codeKnopf = (m, text) => `<button class="btn2" data-cmd="codeSenden" data-mid="${esc(m.id)}">${text}</button>`;
// Ein Mitglied ändern: Name, Beginn des Monatsbeitrags (bei Passiven: ab wann keiner mehr fällig ist), aktiv/passiv, Code und Geräte
function mitgliedForm(m, geraete) {
  const p = R.offenePause(m), start = kassenStart().slice(0, 7), monate = []; for (let ym = R.monatPlus(start, 1); ym <= R.monatPlus(monatJetzt(), 12); ym = R.monatPlus(ym, 1)) monate.push(ym);
  return `<div class="detailbox">${feld("m-name", "Name", `<input id="m-name" class="wide" maxlength="40" value="${esc(m.name)}">`)}
    ${!mitMonatsbeitrag() || (m.aktiv === false && !p) ? "" : p ? feld("m-pause", "Kein Monatsbeitrag ab", monatsWahl("m-pause", "", monate.concat(p.von), p.von)) : feld("m-ab", "Monatsbeitrag ab", monatsWahl("m-ab", "von Anfang an", monate.concat(m.beitragAb || []), m.beitragAb || ""))}
    <div class="row"><button class="btn2" data-cmd="mitgliedSpeichern" data-mid="${esc(m.id)}">Speichern</button><button class="btn2" data-cmd="mitgliedAendern" data-mid="${esc(m.id)}">Schließen</button></div>
    <div class="row linie"><span>Ist <b>${m.aktiv === false ? "passiv" : "aktiv"}</b></span><button class="btn2" data-cmd="aktivUmschalten" data-mid="${esc(m.id)}">Auf ${m.aktiv === false ? "aktiv" : "passiv"} stellen</button></div>
    ${verwaltung.fehler ? "" : `<div class="linie">${geraete.map(geraetZeile).join("")}${geraete.length ? `<div class="row">${codeKnopf(m, "Neuen Code senden")}</div><p class="hint">${rolleVon(m) ? "Der neue Code ist für ein zusätzliches Gerät, z. B. den PC. Die bisherigen bleiben angemeldet." : "Der neue Code meldet das bisherige Gerät ab."}</p>` : `<p class="hint">Noch kein Gerät angemeldet.</p>`}</div>`}</div>`;
}
let rollenFrage = null;                                                        // angetippter Wechsel, der noch bestätigt werden muss: {rolle, id, text, geht}
function rollenBereich() {
  const kas = finde("Kassierer"), kv = finde("Kegelvater"), seit = m => m && m.rolleSeit ? ` <small>seit ${tagAus(m.rolleSeit.z)}${m.rolleSeit.von && m.rolleSeit.von !== m.id ? ", von " + ohnePunkt(nameVon(m.rolleSeit.von)) : ""}</small>` : "";
  const wahl = (id, jetzt, leer) => auswahl(id, [["", leer]].concat(aktive().filter(m => (!kas || m.id !== kas.id) && (!jetzt || m.id !== jetzt.id)).map(m => [m.id, m.name])), ""), f = rollenFrage;
  const teil = (rolle, jetzt, id, leer) => `<h3>${rolle}: ${jetzt ? esc(jetzt.name) + seit(jetzt) : "–"}</h3>${feld(id, "Neuer " + rolle, wahl(id, jetzt, leer))}` + (f && f.rolle === rolle
    ? `<div class="note alt" role="alert">${f.text.map(t => `<p>${esc(t)}</p>`).join("")}<div class="row">${f.geht ? haltKnopf("rolleJa", "Rolle ändern (gedrückt halten)", "die Rolle zu ändern") : ""}<button class="btn2" data-cmd="rolleNein">${f.geht ? "Abbrechen" : "Verstanden"}</button></div></div>`
    : `<button class="btn2" data-cmd="rolleAendern" data-rolle="${rolle}">${rolle}-Rolle ändern</button>`);
  return teil("Kassierer", kas, "neuKassierer", "– wählen –") + teil("Kegelvater", kv, "neuKegelvater", kv && istKassierer() ? "– niemand –" : "– wählen –") + `<p class="hint">Wer was darf: Hilfe → Rollen.</p>`;
}
// Vor dem Wechsel in Klartext: wer bekommt was, wer verliert was – und bleibt danach überhaupt ein Gerät mit Zugang übrig?
function rollenText(rolle, neu, geraete) {
  const kas = finde("Kassierer"), kv = finde("Kegelvater"), alt = rolle === "Kassierer" ? kas : kv, text = [], hat = m => geraete.some(g => g.m === m.id);
  const leitung = rolle === "Kassierer" ? [neu, kv && kv.id !== neu.id ? kv : null] : [kas, neu];
  if (!leitung.some(m => m && hat(m))) return {geht: false, text: [`${neu ? neu.name : "Der Kassierer"} hat noch kein Gerät angemeldet. Danach käme niemand mehr in die Verwaltung. Bitte zuerst einen Code senden und anmelden lassen.`]};
  if (alt && alt.id === ich.m) text.push(`Du gibst deine Rolle als ${rolle}${neu ? ` an ${neu.name}` : ""} ab.`, "Du verlierst sofort die Rechte für Kassenbuch und Verwaltung und bist dann nur noch normales Mitglied. Zurücknehmen kannst du das nicht selbst.",
    "Gespeicherte Sicherungen, Berichte und Belege bitte weitergeben und auf deinen Geräten löschen. Die Kassendaten in der App löscht die App selbst.");
  else { if (neu) text.push(neu.id === ich.m ? `Du wirst ${rolle}.` : `${neu.name} wird ${rolle}.`); if (alt) text.push(`${alt.name} verliert diese Rechte sofort und ist dann nur noch normales Mitglied.`); }
  if (rolle === "Kassierer" && kv && kv.id === neu.id) text.push("Kegelvater ist danach niemand.");
  if (neu && !hat(neu)) text.push(`Achtung: ${neu.name} hat noch kein Gerät angemeldet.`);
  return {geht: true, text};
}

/* ===== Mitteilungen (Push) ===== */
// Versendet werden sie stündlich von einem Auftrag bei GitHub (siehe push/senden.mjs). Hier: je Gerät ein/aus, beim Kassierer die Anlässe.
const PUSH_STANDARD = {an: false, anlaesse: {
  zusage: {an: true, tage: 2, uhr: 18, text: "Am {datum} ist Kegeln – kommst du? Bitte in der Kegelkasse zu- oder absagen."},
  kegeltag: {an: false, uhr: 12, text: "Heute ist Kegeln – bis heute Abend!"},
  ergebnis: {an: true, text: "Das Ergebnis vom Kegelabend am {datum} ist da."},
  ausfall: {an: true, text: "Der Kegelabend am {datum} fällt aus. {grund}"},
  verschoben: {an: true, text: T.VERSCHOBEN_TEXT}}};
const ANLAESSE = {zusage: "Erinnerung zum Zu- und Absagen (an alle ohne Antwort)", kegeltag: "Am Kegeltag (an alle, die zugesagt haben)", ergebnis: "Ergebnis ist veröffentlicht", ausfall: "Kegelabend fällt aus", verschoben: "Kegelabend ist verschoben (oder findet doch statt)"};
const EIGENE_HOECHSTENS = 20;
let pushEinst = null, pushMeldung = "", pushLaedt = false;
async function ladePush() {
  if (pushLaedt) return; pushLaedt = true;
  const st = JSON.parse(JSON.stringify(PUSH_STANDARD));
  try { const [d, l] = await mitTimeout(Promise.all([fb.lesen("verein/push"), fb.liste("pushGeraete")]), 20000);
    if (d) { st.an = !!d.an; st.lauf = zahl(d.lauf); Object.keys(st.anlaesse).forEach(k => Object.assign(st.anlaesse[k], istObjekt(d.anlaesse) && istObjekt(d.anlaesse[k]) ? d.anlaesse[k] : {})); }
    st.eigene = {}; Object.entries(d && istObjekt(d.eigene) ? d.eigene : {}).forEach(([id, n]) => { if (istObjekt(n)) st.eigene[id] = n; });
    st.empfaenger = l.filter(x => x.an).map(x => x.m); st.geraete = st.empfaenger.length; }
  catch (e) { st.fehler = true; fehlerLeise(e); }
  pushEinst = st; pushLaedt = false; planeRender();
}
function pushBereich(knopf) {
  if (!pushEinst) { ladePush(); return `<p class="hint">Wird geladen …</p>`; }
  const p = pushEinst, a = p.anlaesse, still = p.an && p.lauf && Date.now() - p.lauf > 2 * 864e5; if (p.fehler) return NUR_ONLINE;
  const klein = (id, w, label) => `<label class="klein">${label}<input id="${id}" inputmode="numeric" value="${esc(w)}"></label>`;
  return schalter("pushAnlass", p.an, "<b>Mitteilungen für alle</b>")
    + (still ? `<p class="note alt">Der stündliche Versand lief zuletzt am ${zeitpunkt(p.lauf)}. Bitte bei GitHub unter „Actions“ nachsehen.</p>` : "")
    + `<p class="hint">${mehr(p.geraete, "Gerät hat", "Geräte haben")} Mitteilungen eingeschaltet. Jedes Mitglied schaltet sie unter „Dieses Handy“ selbst ein oder aus.${p.an && p.lauf && !still ? " Der Versand läuft ✓" : ""}</p>`
    + Object.keys(ANLAESSE).map(k => `<div class="anlass">${schalter("pushAnlass", a[k].an, ANLAESSE[k], k)}<div class="field"><input id="pt-${k}" class="wide" maxlength="160" value="${esc(a[k].text)}" aria-label="Text"></div>
      ${a[k].uhr == null ? "" : `<div class="row">${a[k].tage == null ? "" : klein("pd-" + k, a[k].tage, "Tage vorher")}${klein("pu-" + k, a[k].uhr, "um Uhr")}</div>`}</div>`).join("")
    + `<div class="row">${knopf("pushSpeichern", "Mitteilungen speichern")}</div>
    <p class="hint">Im Text werden {datum}, {grund} und {alt} (altes Datum) ersetzt. Versendet wird etwa stündlich, zwischen 0 und 8 Uhr nicht. Jede Mitteilung geht pro Abend nur einmal raus.</p>${eigeneBereich()}`;
}
// --- Eigene Mitteilungen: Text, Zeitpunkt und Empfänger frei wählbar
const WANN = {einmal: "einmalig an einem Datum", abend: "bei jedem Kegelabend", monat: "jeden Monat"}, WEN = {alle: "alle", offen: "alle ohne Antwort", ja: "alle, die zugesagt haben", nein: "alle, die abgesagt haben", betrag: "alle mit offenem Betrag", namen: "einzelne Mitglieder"};
let eigen = null;                                                              // gerade bearbeitete Mitteilung: {id, namen, start}
const tageText = n => !n ? "am Kegeltag" : `${mehr(Math.abs(n), "Tag", "Tage")} ${n < 0 ? "vorher" : "danach"}`;
function eigeneWorte(n) {                                                      // in Klartext, auch als Vorschau vor dem Speichern
  const wann = n.art === "einmal" ? `am ${istTag(n.tag) ? datumText(n.tag) : "…"}` : n.art === "monat" ? `jeden Monat am ${n.monatstag}.` : `bei jedem Kegelabend ${tageText(n.tage)}`;
  const wen = n.wen === "namen" ? n.namen.map(id => kurz(nameVon(id))).join(", ") || "niemanden" : n.wen === "betrag" && n.ab > 0 ? `alle, die ${euro(n.ab)} oder mehr offen haben` : WEN[n.wen] || "alle";
  return `Geht ${wann} um ${n.uhr} Uhr an ${wen}.`;
}
// Eingaben lesen; was noch nicht stimmt, steht in „fehlt“
function eigeneAusForm() {
  const w = (id, std) => merk["en-" + id] != null ? merk["en-" + id] : std, s = eigen.start, n = {titel: String(w("titel", s.titel)).trim().slice(0, 50), text: String(w("text", s.text)).trim().slice(0, 160), art: w("art", s.art), uhr: Number(w("uhr", s.uhr)), wen: w("wen", s.wen), an: s.an};
  if (n.art === "einmal") n.tag = w("tag", s.tag);
  if (n.art === "monat") n.monatstag = Number(w("monatstag", s.monatstag));
  if (n.art === "abend") n.tage = Number(w("tage", s.tage)); else if (["offen", "ja", "nein"].includes(n.wen)) n.wen = "alle";
  if (n.wen === "namen") n.namen = eigen.namen;
  if (n.wen === "betrag") n.ab = betrag(w("ab", komma(s.ab)), 0);
  const fehlt = !n.titel ? "Eine Überschrift fehlt" : !n.text ? "Der Text fehlt" : n.art === "einmal" && !istTag(n.tag) ? "Bitte ein Datum wählen" : n.art === "einmal" && jetztStunde() >= `${n.tag}T${String(n.uhr).padStart(2, "0")}` ? "Der Zeitpunkt ist schon vorbei"
    : n.wen === "namen" && !n.namen.length ? "Bitte mindestens ein Mitglied antippen" : n.wen === "betrag" && n.ab == null ? "Betrag prüfen" : "";
  return {n, fehlt};
}
const jetztStunde = () => heute() + "T" + String(new Date().getHours()).padStart(2, "0");
const eigeneNeu = () => ({titel: "Kegelkasse", text: "", art: "einmal", tag: "", tage: -1, monatstag: 1, uhr: 18, wen: "alle", ab: 0, namen: [], an: true});
function eigeneBereich() {
  const l = Object.entries(pushEinst.eigene).sort((a, b) => zahl(a[1].z) - zahl(b[1].z)), vorbei = n => n.art === "einmal" && jetztStunde() > `${n.tag}T${String(n.uhr).padStart(2, "0")}`;
  return `<h3>Eigene Mitteilungen</h3>` + (l.length ? "" : `<p class="hint">Zum Beispiel für die Generalversammlung oder die Kegeltour.</p>`)
    + l.map(([id, n]) => eigen && eigen.id === id ? eigeneForm() : `<div class="anlass"><div class="row"><button class="chip schalter" data-cmd="eigeneAn" data-id="${esc(id)}" aria-pressed="${!!n.an}" aria-label="${esc(n.titel)}">${n.an ? "An" : "Aus"}</button><span><b>${esc(n.titel)}</b></span>
      <button class="mini rechtsab" data-cmd="eigeneAuf" data-id="${esc(id)}" aria-label="${esc(n.titel)} ändern">✎</button></div><p class="hint">${esc(n.text)}</p><p class="hint">${esc(eigeneWorte(Object.assign(eigeneNeu(), n)))}${vorbei(n) ? " <b>Vorbei.</b>" : ""}</p></div>`).join("")
    + (eigen ? eigen.id ? "" : eigeneForm() : l.length < EIGENE_HOECHSTENS ? `<div class="row"><button class="btn2" data-cmd="eigeneAuf" data-id="">Neue Mitteilung</button></div>` : `<p class="hint">Mehr als ${EIGENE_HOECHSTENS} gehen nicht – bitte erst eine löschen.</p>`);
}
function eigeneForm() {
  const s = eigen.start, {n} = eigeneAusForm(), zahlen = (von, bis, f) => Array.from({length: bis - von + 1}, (_, i) => [String(von + i), f(von + i)]), wen = Object.entries(WEN).filter(([k]) => n.art === "abend" || !["offen", "ja", "nein"].includes(k));
  const kommt = T.eigeneNaechste(termine(), n, heute()), geraete = ["alle", "namen"].includes(n.wen) ? pushEinst.empfaenger.filter(m => n.wen === "alle" || n.namen.includes(m)).length : null;
  return `<div class="anlass detailbox">${feld("en-titel", "Überschrift", `<input id="en-titel" class="wide" maxlength="50" value="${esc(s.titel)}">`)}
    <div class="field"><input id="en-text" class="wide" maxlength="160" placeholder="Text der Mitteilung" aria-label="Text" value="${esc(s.text)}"></div>
    ${feld("en-art", "Wann", auswahl("en-art", Object.entries(WANN), n.art))}
    ${n.art === "einmal" ? feld("en-tag", "Datum", `<input type="date" id="en-tag" min="${heute()}" value="${esc(s.tag)}">`) : n.art === "monat" ? feld("en-monatstag", "Am", auswahl("en-monatstag", zahlen(1, 31, i => i + "."), String(n.monatstag)))
      : feld("en-tage", "Tag", auswahl("en-tage", zahlen(-14, 7, tageText), String(n.tage)))}
    ${feld("en-uhr", "Uhrzeit", auswahl("en-uhr", zahlen(8, 21, i => i + " Uhr"), String(n.uhr)))}${feld("en-wen", "An", auswahl("en-wen", wen, n.wen))}
    ${n.wen === "namen" ? `<div class="row">${aktive().map(m => `<button class="chip" data-cmd="eigeneName" data-mid="${esc(m.id)}" aria-pressed="${eigen.namen.includes(m.id)}">${esc(kurz(m.name))}</button>`).join("")}</div>` : ""}
    ${n.wen === "betrag" ? betragFeld("en-ab", "ab € (0 = jeder offene Betrag)", komma(s.ab)) + `<p class="hint">Vorher Zahlungen und Kontoauszug eintragen – sonst wird erinnert, wer schon bezahlt hat. Einen Betrag schreibt die App nie in die Mitteilung.</p>` : ""}
    ${n.art === "abend" ? `<p class="hint">{datum} im Text = Datum des Kegelabends. Ausgefallene Abende werden übersprungen.</p>` : ""}
    <p class="note">${esc(eigeneWorte(n))}${kommt && n.art !== "einmal" ? ` Das nächste Mal am ${datumText(kommt)}.` : ""}${geraete == null ? "" : ` Zurzeit ${mehr(geraete, "Gerät", "Geräte")}.`}</p>
    ${eigen.fehlt ? `<p class="note alt" role="alert">${esc(eigen.fehlt)}</p>` : ""}
    <div class="row"><button class="btn" data-cmd="eigeneSpeichern">Speichern</button><button class="btn2" data-cmd="eigeneZu">Abbrechen</button>${eigen.id ? haltKnopf("eigeneWeg", "Löschen", "die Mitteilung zu löschen") : ""}</div></div>`;
}
const pushEintrag = t => fb.schreiben("pushGeraete/" + uid, {m: ich.m, t, an: true, z: Date.now(), g: geraetName()}, false);
// Dieses Gerät für Mitteilungen an- oder abmelden
async function pushSchalten(an) {
  const nein = t => { pushMeldung = t; render(); }, ios = /iPhone|iPad/.test(navigator.userAgent), app = matchMedia("(display-mode: standalone)").matches || navigator.standalone;
  pushMeldung = "";
  if (!an) { geraet.push = false; ablegen(LOKAL.geraet, geraet); ohneFehler(merkeSchreiben(fb.schreiben("pushGeraete/" + uid, {an: false, z: Date.now()}))); return render(); }
  if (!("Notification" in window) || !("serviceWorker" in navigator)) return nein(ios && !app ? "Auf dem iPhone geht das nur in der installierten App (vom Home-Bildschirm)." : "Dieses Gerät unterstützt keine Mitteilungen.");
  if (await Notification.requestPermission() !== "granted") return nein("Mitteilungen sind für die Kegelkasse nicht erlaubt – in den Einstellungen des Handys freigeben.");
  try {
    const t = await mitTimeout(fb.pushAdresse(PUSH_SCHLUESSEL, await navigator.serviceWorker.ready), 20000);
    if (!t) return nein("Dieses Gerät unterstützt keine Mitteilungen.");
    await mitTimeout(pushEintrag(t), 15000);
    geraet.push = true; geraet.pushT = t; ablegen(LOKAL.geraet, geraet); render();
  } catch (e) { fehlerLeise(e); nein("Einschalten hat nicht geklappt – bitte Internet prüfen."); }
}
// Beim Start: hat sich die Push-Adresse geändert? Nur dann einmal schreiben (spart Zugriffe)
async function pushAuffrischen() {
  if (!ich || !geraet.push || !("Notification" in window) || Notification.permission !== "granted" || !navigator.onLine) return;
  try { const t = await fb.pushAdresse(PUSH_SCHLUESSEL, await navigator.serviceWorker.ready);
    if (t && t !== geraet.pushT) { await pushEintrag(t); geraet.pushT = t; ablegen(LOKAL.geraet, geraet); } }
  catch (e) { fehlerLeise(e); }
}

/* ===== Anzeigen ===== */
const REITER = [["erf", "Erfassen", "Erfassen", () => geraet.erfassen || stiftBeiMir()], ["erg", "Kegelabend", "Kegel-<br>abend", () => true], ["stand", "Mein Stand", "Mein<br>Stand", () => true],
  ["kas", "Kassenbuch", "Kassen-<br>buch", () => istVerwalter() && geraet.kassenbuch !== false], ["set", "Einstellungen", "Einstellungen", () => true]];
const ANSICHT = {erf: viewErfassen, erg: viewErgebnis, stand: viewStand, kas: viewKassenbuch, set: viewEinstellungen};
let zeigerUnten = false;
const eingabeAktiv = () => { const f = document.activeElement; return !!f && $("view").contains(f) && /^(INPUT|TEXTAREA|SELECT)$/.test(f.tagName) && f.type !== "file"; };
const eingabeBeenden = () => { if (eingabeAktiv()) document.activeElement.blur(); };        // löst auch das Speichern des Feldes aus
function render() {
  if (start.offen) return startPruefen();
  // Während jemand tippt oder drückt, nicht neu zeichnen – sonst springt das Feld weg oder der Druck geht ins Leere
  if (eingabeAktiv() || zeigerUnten) { render.spaeter = true; return; }
  render.spaeter = false;
  const angemeldet = !!(uid && ich), sichtbar = angemeldet ? REITER.filter(r => r[3]()) : [];
  if (angemeldet && !sichtbar.some(r => r[0] === tab)) tab = "stand";
  if (angemeldet && mitgliederDocs.length && (tab === "stand" || tab === "kas" || (tab === "set" && istVerwalter()))) beobachteKasse();
  document.body.className = angemeldet ? "t-" + tab : "";
  $("nav").className = sichtbar.length > 4 ? "vier fuenf" : sichtbar.length > 3 ? "vier" : "";
  $("nav").innerHTML = sichtbar.map(([id, name, umbruch]) => `<button role="tab" data-tab="${id}" aria-selected="${id === tab}" aria-label="${name}">${sichtbar.length > 4 ? umbruch : name}</button>`).join("");
  $("nav").hidden = !angemeldet;
  document.querySelector(".pfeile").style.visibility = angemeldet && cur ? "" : "hidden";
  if (angemeldet && cur) { const l = blaetterListe(), i = l.indexOf(cur); $("prev").disabled = i === 0; $("next").disabled = i === l.length - 1; }
  if (angemeldet && cur) {
    const tag = tagVon(cur), n = T.naechsterAbend(termine(), heute());
    $("datum").innerHTML = esc(ausSchluessel(tag).toLocaleDateString("de-DE", {weekday: "short", day: "2-digit", month: "2-digit", year: "numeric"}))
      + `<small>${ausgefallen(cur) != null ? "ausgefallen" : tag !== cur ? "verschoben vom " + datumText(cur).slice(0, 6) : cur === n ? "nächster Kegelabend" : tag < heute() ? "vergangener Abend" : "kommender Abend"}</small>`;
  } else $("datum").textContent = "";
  zeigeStatus();
  const v = $("view"), y = scrollY, laedt = angemeldet && (tab === "erf" || tab === "erg") && !abendDa();
  v.classList.toggle("laedt", laedt);
  if (laedt && !abendLangsam) return;                                          // beim Blättern: alte Ansicht (gesperrt) stehen lassen, bis der neue Abend da ist
  try {
    v.innerHTML = !angemeldet ? viewAnmeldung() : !cur || laedt ? `<p class="note">${navigator.onLine ? "Wird geladen …" : "Ohne Internet nicht verfügbar."}</p>` : ANSICHT[tab]();
    Object.keys(merk).forEach(k => { const el = $(k); if (!el || !v.contains(el) || el.value === merk[k]) return; const vorher = el.value; el.value = merk[k]; if (el.value !== merk[k]) { el.value = vorher; delete merk[k]; } });
  } catch (err) {
    fehler(err);
    v.innerHTML = `<div class="note"><p>Diese Ansicht konnte nicht angezeigt werden. Deine Daten sind sicher gespeichert.</p><p class="hint">${esc(err && err.message)}</p><button class="btn2" data-cmd="neuLaden">App neu laden</button></div>`;
  }
  const offen = scharferKnopf(); if (offen) offen.textContent = scharf.frage;
  scrollTo(0, y);
  if (angemeldet) fotosAnzeigen();
}
$("view").addEventListener("focusout", () => setTimeout(() => { if (render.spaeter) render(); }, 0));
document.addEventListener("pointerdown", () => { zeigerUnten = true; }, true);
const losgelassen = () => setTimeout(() => { zeigerUnten = false; if (render.spaeter) render(); }, 60);        // der Klick selbst kommt vorher an
["pointerup", "pointercancel"].forEach(e => document.addEventListener(e, losgelassen, true)); window.addEventListener("blur", losgelassen);

/* ===== Bedienung ===== */
// Wichtiges braucht zweimal Tippen. Ein versehentlicher Doppeltipp (unter 0,4 s) zählt nicht als Bestätigung.
// Die Rückfrage hängt am Befehl, nicht am Knopf – so übersteht sie auch ein Neuzeichnen zwischen den beiden Tipps.
// Schwerwiegendes (Löschen, Abmelden, Rollen) braucht 1,5 Sekunden Gedrückthalten – siehe „Gedrückt halten“.
let scharf = null;
const befehlVon = b => JSON.stringify([b.dataset, (b.closest("[data-g]") || b).dataset.g]);
const scharferKnopf = () => scharf && [...$("view").querySelectorAll("button")].find(b => befehlVon(b) === scharf.k);
function bestaetigt(b, frage) {
  const k = befehlVon(b);
  if (scharf && scharf.k === k) { if (Date.now() - scharf.seit <= 400) return false; entschaerfen(); return true; }
  entschaerfen(); scharf = {k, frage, seit: Date.now(), alt: b.textContent, t: setTimeout(entschaerfen, 5000)}; b.textContent = frage;
  return false;
}
function entschaerfen() {
  if (!scharf) return; clearTimeout(scharf.t);
  const b = scharferKnopf(); if (b) b.textContent = scharf.alt; scharf = null;
}
/* ----- Gedrückt halten: Der Knopf füllt sich, erst dann wird ausgeführt. Loslassen, Wischen oder App-Wechsel bricht ab. ----- */
const HALTEN = 1500;
function haltKnopf(cmd, text, wozu, daten = "") { return `<button class="btn2 rot" data-cmd="${cmd}" data-halten="${wozu || "das Gerät abzumelden"}" ${daten}>${text}</button>`; }
let halt = null, haltFertig = false;                                           // haltFertig: Der Finger liegt noch auf – der folgende Klick zählt nicht
function haltEnde() { if (!halt) return; clearTimeout(halt.t); halt.b.classList.remove("haelt"); halt = null; }
$("view").addEventListener("pointerdown", e => {
  haltFertig = false; haltEnde(); const b = e.target.closest("button[data-halten]"); if (!b || e.button || $("view").classList.contains("laedt")) return;
  aktiv(); b.classList.add("haelt");
  halt = {b, x: e.clientX, y: e.clientY, t: setTimeout(sicher(() => { haltEnde(); haltFertig = true; zeigerUnten = false; if (navigator.vibrate) navigator.vibrate(40); eingabeBeenden(); return ausfuehren(b); }), HALTEN)};
});
document.addEventListener("pointermove", e => { if (halt && Math.hypot(e.clientX - halt.x, e.clientY - halt.y) > 30) haltEnde(); });
["pointerup", "pointercancel", "visibilitychange"].forEach(n => document.addEventListener(n, haltEnde, true)); window.addEventListener("blur", haltEnde);
$("view").addEventListener("contextmenu", e => { if (e.target.closest("[data-halten]")) e.preventDefault(); });
// Ein Befehl läuft nie zweimal gleichzeitig – ein Doppeltipp beim Speichern kann so nichts doppelt buchen
const laeuft = new Set();
function ausfuehren(b) {
  const k = b.dataset.cmd; if (!befehle[k] || laeuft.has(k)) return;
  const r = befehle[k](b); if (!r || !r.then) return;
  laeuft.add(k); return r.finally(() => laeuft.delete(k));
}

// Eingaben prüfen: gültig zurückgeben oder am Knopf sagen, was fehlt (dann null)
function lieBetrag(b, id, was = "Betrag") {
  const text = $(id).value.trim(), v = betrag(text, 0.01);
  if (v == null) { b.textContent = text ? `${was} prüfen: „${text.slice(0, 12)}“` : "Erst einen Betrag eintragen"; return null; }
  return v < GROSSER_BETRAG || bestaetigt(b, `Wirklich ${euro(v)}? Nochmal tippen`) ? v : null;
}
function lieDatum(b, id) {
  const d = $(id).value;
  if (!istTag(d)) b.textContent = "Bitte ein Datum wählen";
  else if (d > heute()) b.textContent = "Datum liegt in der Zukunft";
  else if (d <= kassenStart()) b.textContent = `Datum muss nach dem ${datumText(kassenStart())} liegen`;
  else return d;
  return null;
}
const notiz = id => $(id).value.trim().slice(0, 200);
const mitgliedVon = b => mitgliederDocs.find(m => m.id === b.dataset.mid);
// Etwas, das nur mit Internet geht: Knopf zeigt den Verlauf, true = hat geklappt
async function online(b, schritte, fertig = "Gespeichert") {
  if (!navigator.onLine) { b.textContent = "Nur mit Internet möglich"; return false; }
  b.textContent = "Moment …";
  try { await mitTimeout(merkeSchreiben(fb.gemeinsam(schritte)), 15000); zeigeStatus(fertig); planeRender(); return true; }
  catch (e) { b.textContent = e && e.code === "permission-denied" ? "Nicht erlaubt" : "Keine Verbindung – bitte gleich nachsehen, ob es geklappt hat"; return false; }
}
const nameFrei = (n, ausser) => !!n && !mitgliederDocs.some(m => m.id !== ausser && String(m.name).toLowerCase() === n.toLowerCase());
async function codeSenden(m, knopf) {
  const zeichen = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789", code = inVierer(Array.from(crypto.getRandomValues(new Uint8Array(12)), b => zeichen[b % zeichen.length]).join(""));
  knopf.textContent = "Moment …";
  try {
    // immer frisch vom Server holen – die Liste auf dem Bildschirm kann veraltet sein
    const [codes, geraete] = await mitTimeout(Promise.all([fb.liste("codes", "m", m.id), fb.liste("geraete", "m", m.id)]), 15000);
    await mitTimeout(fb.gemeinsam(codes.map(c => ["delete", "codes/" + c.id]).concat(rolleVon(m) ? [] : geraete.map(g => ["delete", "geraete/" + g.id]), [["set", "codes/" + code, {m: m.id, z: Date.now()}, false]])), 15000);
  } catch (e) { knopf.textContent = "Ohne Internet nicht möglich"; return; }
  verwaltung = null;
  await teilen(knopf, `Hallo ${m.name.split(" ")[0]}, hier ist dein Zugang zur Kegelkasse-App der Kegelbomber:\n${APP_LINK}\n\n*1. App installieren*\nAndroid: Link in *Chrome* öffnen, oben rechts auf ⋮ tippen → „App installieren“\niPhone: Link in *Safari* öffnen, unten auf Teilen tippen → „Zum Home-Bildschirm“\n\n*2. Browser schließen*\nNoch keinen Code eingeben! Erst alles schließen und die App über das neue Symbol auf dem Startbildschirm öffnen.\n\n*3. Code eingeben*\n*${code}*\nEr gilt nur einmal, nur für dich und höchstens ${CODE_TAGE} Tage.`);
  planeRender();
}
const abendA = () => live || R.normAbend(), spieleKopie = () => abendA().sp.map(x => Object.assign({}, x, {v: x.v.slice()}));
const ergebnisFuerAusfall = (slot, grund) => ({p: {}, g: {}, sp: [], bem: grund, reihe: aktive().map(m => m.id), namen: Object.fromEntries(aktive().map(m => [m.id, m.name])), strafen: R.strafen(stamm),
  beitrag: R.preis(stamm, "beitrag"), alleNeune: R.preis(stamm, "alleNeune"), ausgefallen: true, tag: tagVon(slot), z: Date.now(), von: ich.m});
const buche = (id, d, mitFotos = {schritte: [], ids: []}) => speichern([["set", "buchungen/" + id, Object.assign(d, {z: Date.now(), von: ich.m}, mitFotos.ids.length ? {belege: mitFotos.ids} : {}), false]].concat(mitFotos.schritte));
// Geräteliste frisch vom Server – null, wenn das gerade nicht geht (dann steht es am Knopf)
async function frischeGeraete(b) {
  if (navigator.onLine) try { return await mitTimeout(fb.liste("geraete"), 15000); } catch (e) { fehlerLeise(e); }
  b.textContent = "Nur mit Internet möglich"; return null;
}
// Niemand soll sich aussperren: Das letzte Gerät mit Zugang zur Verwaltung lässt sich nicht abmelden
async function darfAbmelden(b, id) {
  const l = await frischeGeraete(b); if (!l) return false;
  const leitung = l.filter(g => verwalterIds().includes(g.m)); if (leitung.length !== 1 || leitung[0].id !== id) return true;
  b.textContent = "Letztes Gerät"; einblenden("Das ist das letzte Gerät mit Zugang zur Verwaltung. Melde erst ein zweites an.", true); return false;
}
// Bekommt ein Abend ein neues Datum in der Zukunft, werden alle neu gefragt. „Vorverlegt auf heute“ lässt die Antworten stehen – der Abend läuft dann schon.
const neuFragen = tag => tag > heute() && !(ergebnis && !ergebnis.ausgefallen) && Object.keys(zusagen).length ? [["delete", "zusagen/" + cur]] : [];
const neuFragenText = () => { const n = Object.keys(zusagen).length; return `${mehr(n, "Antwort wird", "Antworten werden")} gelöscht, alle werden neu gefragt. Nochmal tippen`; };
// Neuer Rhythmus: Vorab eingetragene Ausfälle, deren Abend es dann nicht mehr gibt, müssen weg – sonst würde dafür Beitrag berechnet
function rhythmusSpeichern(segmente) {
  const bleibt = new Set(T.plaetze(Object.assign({}, termine(), {segmente}), heute())), alt = alleErgebnisse.filter(e => e.ausgefallen && R.tagVonErgebnis(D(), e) > heute() && !bleibt.has(e.id)).map(e => e.id);
  const veraltet = art => Object.fromEntries(Object.keys(termine()[art] || {}).filter(s => tagVon(s) > heute() && !bleibt.has(s)).map(s => [s, DEL]));
  speichern([["set", "verein/stamm", serverForm({termine: {segmente, ausgefallen: veraltet("ausgefallen"), verschoben: veraltet("verschoben")}})]].concat(alt.map(id => ["delete", "ergebnisse/" + id])));
}
let sicherungDaten = null;
const sicherungKarte = () => { const o = sicherungDaten; return !o ? "" : `<div class="note"><b>${o.titel ? esc(o.titel) : "Sicherung vom " + zeitpunkt(o.z)}</b><br>${mehr((o.ergebnisse || []).length, "Abend", "Abende")}, ${mehr((o.mitglieder || []).length, "Mitglied", "Mitglieder")}, ${mehr((o.buchungen || []).length, "Buchung", "Buchungen")}.<br>
  Mitglieder mit gleichem Namen werden zugeordnet. Abende und Buchungen aus der Datei überschreiben die vorhandenen, neuere bleiben erhalten.<div class="row"><button class="btn" data-cmd="sicherungJa" data-halten="die Sicherung einzuspielen">Einspielen (gedrückt halten)</button></div></div>`; };

const befehle = {
  neuLaden: () => location.reload(),
  modus: b => { anmeldeModus = b.dataset.k; anmeldeFehler = ""; render(); },
  hilfe: b => { hilfeOffen = hilfeOffen === b.dataset.k ? "" : b.dataset.k; render(); },
  // --- Kegelabend und Erfassen
  zusage: b => { const z = b.dataset.z; if (!ZUSAGE[z]) return;
    zusagen = Object.assign({}, zusagen, {[ich.m]: z}); zusageAendern = false; speichern([["set", "zusagen/" + cur, {[ich.m]: z}]]); render(); },
  zusageAendern: () => { zusageAendern = !zusageAendern; render(); },
  verlauf: async () => {
    const slot = cur; verlaufOffen = !verlaufOffen; render(); if (!verlaufOffen || verlauf) return;
    const l = await mitTimeout(fb.liste(`abende/${slot}/verlauf`), 15000).catch(() => null); if (slot !== cur) return;
    if (l) verlauf = l.sort((a, b) => zahl(a.z) - zahl(b.z)); else { verlaufOffen = false; zeigeStatus("Der Verlauf braucht Internet", true); } render(); },
  minus: () => { minus = !minus; render(); },
  wach: () => { wachAn = !wachAn; ablegen(LOKAL.wach, wachAn); bildschirm(); render(); },
  stiftNehmen: async b => {
    if (!navigator.onLine) return zeigeStatus("Kein Netz – den Stift gibt es nur mit Internet", true);
    if (falscherTag() && !bestaetigt(b, `Wirklich den Abend vom ${datumText(tagVon(cur))}? Nochmal tippen`)) return;
    const slot = cur; b.textContent = "Moment …";
    try { await mitTimeout(fb.schreiben("stifte/" + slot, {uid, m: ich.m, z: Date.now()}, false), 12000); }
    catch (e) { b.textContent = stift ? "Jemand anderes war schneller" : "Hat nicht geklappt – Internet prüfen"; return; }
    speichern([["set", "abende/" + slot, {status: "offen"}], verlaufEintrag(slot, "Stift genommen")]);        // Abend anlegen, damit Anwesende gleich mitlesen können
    tab = "erf"; planeRender(); },
  stiftUebernehmen: async b => { if (bestaetigt(b, "Wirklich übernehmen? Nochmal tippen")) await online(b, [["set", "stifte/" + cur, {uid, m: ich.m, z: Date.now()}, false], verlaufEintrag(cur, "Stift übernommen")], "Stift übernommen"); },
  stiftAbgeben: b => { if (bestaetigt(b, "Stift wirklich abgeben? Nochmal tippen")) speichern([["delete", "stifte/" + cur], verlaufEintrag(cur, "Stift abgegeben")]); },
  gastNeu: () => { const a = abendA(), k = GAESTE.find(x => !a.g[x].an && !a.g[x].name && !R.hatEintraege(a, x)); if (k) abendAendern({g: {[k]: {an: true}}}); },
  spielStart: () => { const max = Number($("spielMax").value) || 3; vergiss("spielMax"); if (R.laufendesSpiel(abendA())) return; abendAendern({sp: spieleKopie().concat([{max, ende: false, v: []}])}, `0,25-€-Spiel bis ${eur(max)} gestartet`); },
  spielZurueck: () => { const sp = spieleKopie(), g = letztes(sp); if (!g) return;
    if (g.v.length) { g.v.pop(); g.ende = false; abendAendern({sp}, "Letzten Spiel-Verlierer zurückgenommen"); } else { sp.pop(); abendAendern({sp}, "Spiel entfernt"); } },
  spielEnde: () => { const sp = spieleKopie(), g = letztes(sp); if (g && !R.spielVorbei(g)) { g.ende = true; abendAendern({sp}, "0,25-€-Spiel beendet"); } },
  // Erster Tipp: Kontrolle zeigen. Zweiter Tipp auf „Jetzt abschließen“ schließt ab – frühestens nach 0,4 s, damit ein Doppeltipp nicht zählt.
  abschliessen: b => {
    if (!stiftBeiMir() || !stamm || !mitgliederDocs.length || (!live && geladen.abende < 2)) return;
    if (tagVon(cur) > heute()) { b.textContent = `Erst am ${datumText(tagVon(cur))} möglich – vorverlegt? Dann unter Termine verschieben`; return; }
    kontrolle = Date.now(); render(); const k = $("kontrolle"); if (k) k.scrollIntoView({block: "nearest"}); },
  kontrolleZu: () => { kontrolle = 0; render(); },
  abschliessenJa: async b => {
    if (!stiftBeiMir() || !stamm || !mitgliederDocs.length || (!live && geladen.abende < 2)) return;
    if (!kontrolle || Date.now() - kontrolle < 400 || tagVon(cur) > heute()) return;
    const a = abendA(), slot = cur, e = Object.assign(R.ergebnisDaten(a, grundlage(a), {tag: tagVon(slot), z: Date.now(), von: ich.m}), a.korrektur ? {korrigiert: true} : {});
    b.textContent = navigator.onLine ? "Wird abgeschlossen …" : "Kein Netz – wird abgeschlossen, sobald wieder Netz da ist";
    kontrolle = 0; const status = x => { if (slot !== cur) return; liveRoh = R.anwenden(liveRoh || {}, {status: x}); live = R.normAbend(liveRoh); eigeneOffen = true; };
    const p = merkeSchreiben(fb.gemeinsam([["set", "ergebnisse/" + slot, e, false], ["set", "abende/" + slot, {status: "abgeschlossen"}], verlaufEintrag(slot, "Abend abgeschlossen"), ["delete", "stifte/" + slot]]));
    status("abgeschlossen"); if (!navigator.onLine) planeRender();               // ohne Netz: sofort als abgeschlossen zeigen, übertragen wird später
    try { await p; if (slot === cur && tab === "erf") tab = "erg"; }
    catch (err) { status("offen"); zeigeStatus("Abschließen fehlgeschlagen – die Einträge sind noch da", true); }
    planeRender(); },
  // Kopiert das gespeicherte Ergebnis vollständig in den laufenden Abend – mit den Mitgliedern und Preisen von damals
  wiederOeffnen: async b => { if (!istVerwalter() || !bestaetigt(b, "Wieder öffnen? Nochmal tippen")) return;
    const inhalt = ergebnis ? R.zumKorrigieren(ergebnis) : Object.assign({}, liveRoh, {status: "offen"});
    if (await online(b, [["set", "stifte/" + cur, {uid, m: ich.m, z: Date.now()}, false], ["set", "abende/" + cur, inhalt, false], verlaufEintrag(cur, "Zum Korrigieren wieder geöffnet")], "Zum Korrigieren geöffnet")) planeRender(); },
  // --- Kassenbuch
  kbAnsicht: b => { kbAnsicht = b.dataset.k; ablegen(LOKAL.kbAnsicht, kbAnsicht); standVon = null; bearbeite = null; vergiss("gB", "gK", "gN", "gD", "e-"); render(); },
  weg: b => { formWeg[b.dataset.f] = b.dataset.w; render(); },
  standVon: b => { standVon = standVon === b.dataset.mid ? null : b.dataset.mid; bearbeite = null; vergiss("gB", "gK", "gN", "gD", "e-"); neueBelege = []; render(); },
  zahlungenSpeichern: b => {
    const datum = lieDatum(b, "zDatum"), schritte = []; if (!datum || !istKassierer()) return;
    let gross = 0;
    for (const el of document.querySelectorAll("[data-zahlung]")) { const text = el.value.trim(), mid = el.dataset.zahlung, v = betrag(text, 0.01); if (!text) continue;
      if (v == null) { b.textContent = `Betrag bei ${kurz(nameVon(mid))} prüfen: „${text.slice(0, 10)}“`; return; }
      gross = Math.max(gross, v); schritte.push(["set", "buchungen/" + neueId("b"), {art: "zahlung", m: mid, betrag: v, weg: formWeg["z:" + mid] || "bar", datum, z: Date.now(), von: ich.m}, false]); }
    if (!schritte.length) { b.textContent = "Erst einen Betrag eintragen"; return; }
    if (gross >= GROSSER_BETRAG && !bestaetigt(b, `Wirklich ${euro(gross)}? Nochmal tippen`)) return;
    vergiss("z-", "zDatum"); Object.keys(formWeg).forEach(k => { if (k.startsWith("z:")) delete formWeg[k]; });
    speichern(schritte); zeigeStatus(mehr(schritte.length, "Zahlung", "Zahlungen") + " gespeichert"); render(); },
  gutschrift: async b => { const v = lieBetrag(b, "gBetrag"), datum = v && lieDatum(b, "gDatum"), id = neueId("b"); if (!datum || !istKassierer()) return;
    const d = {art: "gutschrift", m: b.dataset.mid, betrag: v, kat: $("gKat").value, notiz: notiz("gNotiz"), datum}; vergiss("gB", "gK", "gN", "gD");
    buche(id, d, await belegSchritte(id)); zeigeStatus("Gutschrift eingetragen"); render(); },
  buchungNeu: async b => { const v = lieBetrag(b, "nBetrag"), datum = v && lieDatum(b, "nDatum"), id = neueId("b"); if (!datum || !istKassierer()) return;
    const [art, richtung] = $("nArt").value.split("-"), d = {art, betrag: v, weg: richtung || formWeg.nWeg || "bar", kat: richtung ? "" : $("nKat").value, notiz: notiz("nNotiz"), datum};
    vergiss("nArt", "nD", "nB", "nK", "nN"); delete formWeg.nWeg; buche(id, d, await belegSchritte(id)); zeigeStatus("Buchung gespeichert"); render(); },
  belegeWeg: () => { neueBelege = []; render(); },
  belegeLaden: async b => { b.textContent = "Wird geladen …";
    for (const id of b.dataset.ids.split(",")) if (!await belegHolen(id)) { b.textContent = "Nicht alle geladen – Internet prüfen"; return; }
    render(); },
  belegFotoWeg: b => { if (!istKassierer()) return;
    const id = b.dataset.id, x = buchungen.find(y => y.id === b.dataset.bid);
    if (x && x.belege.includes(id)) speichern([["set", "buchungen/" + x.id, {belege: x.belege.filter(f => f !== id)}], ["delete", "belege/" + id]]);
    fotoLoeschen(id).catch(() => {}); render(); },
  buchungWeg: b => { const x = buchungen.find(y => y.id === b.dataset.id); if (!x || !istKassierer()) return;
    speichern([["delete", "buchungen/" + x.id]].concat(x.belege.map(f => ["delete", "belege/" + f]))); x.belege.forEach(f => fotoLoeschen(f).catch(() => {})); zeigeStatus("Buchung gelöscht"); render(); },
  bearbeiten: b => { bearbeite = bearbeite === b.dataset.id ? null : b.dataset.id; vergiss("e-"); delete formWeg.e; neueBelege = []; render(); },
  bearbeitenZu: () => { bearbeite = null; vergiss("e-"); delete formWeg.e; neueBelege = []; render(); },
  bearbeitenSpeichern: async btn => {
    const b = buchungen.find(x => x.id === btn.dataset.id); if (!b || !istKassierer()) return;
    const v = istUebertrag(b) ? betrag($("e-betrag").value) : lieBetrag(btn, "e-betrag"); if (v == null) { if (istUebertrag(b)) btn.textContent = "Betrag prüfen"; return; }
    const patch = {betrag: v, notiz: notiz("e-notiz")};
    if (!istUebertrag(b) && !(patch.datum = lieDatum(btn, "e-datum"))) return;
    if (hatKat(b)) patch.kat = $("e-kat").value;
    if (b.art === "umbuchung") patch.weg = $("e-richt").value; else if (hatWeg(b)) patch.weg = formWeg.e || b.weg;
    if (b.art === "monat") patch.monat = $("e-monat").value;
    const f = await belegSchritte(b.id); if (f.ids.length) patch.belege = b.belege.concat(f.ids);
    speichern([["set", "buchungen/" + b.id, patch]].concat(f.schritte)); bearbeite = null; vergiss("e-"); delete formWeg.e; zeigeStatus("Buchung geändert"); render(); },
  alleBuchungen: () => { alleBuchungenZeigen = true; render(); },
  zaehlen: () => { zaehlenOffen = !zaehlenOffen; render(); },
  neuZaehlen: b => { if (bestaetigt(b, "Alles auf null? Nochmal tippen")) { ablegen(LOKAL.zaehlung, null); render(); } },
  bericht: async b => { b.textContent = "Wird vorbereitet …";
    try { const m = await import("./bericht.js"); m.zeigeBericht(m.berichtDaten(D(), b.dataset.key)); }
    catch (e) { fehlerLeise(e); zeigeStatus("Kassenbericht konnte nicht erstellt werden", true); }
    b.textContent = "Kassenbericht (PDF)"; },
  monatAuf: b => { const zu = monatFuer && monatFuer.mid === b.dataset.mid && monatFuer.ym === b.dataset.ym; monatFuer = zu ? null : {mid: b.dataset.mid, ym: b.dataset.ym}; vergiss("mBetrag", "mDatum", "mMonat", "mNotiz"); render();
    const f = $("monatform"); if (f) f.scrollIntoView({block: "nearest"}); },
  monatZu: () => { monatFuer = null; vergiss("mBetrag", "mDatum", "mMonat", "mNotiz"); render(); },
  monatSpeichern: b => { const v = lieBetrag(b, "mBetrag"), datum = v && lieDatum(b, "mDatum"); if (!datum || !istKassierer()) return;
    buche(neueId("b"), {art: "monat", m: b.dataset.mid, betrag: v, weg: "konto", monat: $("mMonat").value, notiz: notiz("mNotiz"), datum});
    befehle.monatZu(); zeigeStatus(`Monatsbeitrag ${kurz(nameVon(b.dataset.mid))} eingetragen`); },   // schließt das Formular: ein zweiter Tipp kann nichts doppelt buchen
  // --- Kontoauszug
  importAbbrechen: () => { kontoImport = null; render(); },
  importSpalten: async b => {
    const k = kontoImport; if (["datum", "name", "betrag"].some(x => !(k.sp[x] >= 0))) { b.textContent = "Bitte Buchungstag, Name und Betrag zuordnen"; return; }
    ablegen(LOKAL.csvSpalten, Object.assign({}, laden(LOKAL.csvSpalten), {[k.kopf.join("|")]: k.sp})); k.fehlt = []; await importAbgleichen(); render(); zumImport(); },
  importUebernehmen: async b => {
    const k = kontoImport; if (!k || !istKassierer()) return;
    const neu = k.zeilen.filter(x => x.status === "neu" && x.art !== "weg"), mitMitglied = x => ["monat", "zahlung"].includes(x.art), jetzt = Date.now(), bankNamen = {};
    if (neu.some(x => mitMitglied(x) && !x.mid)) { b.textContent = "Bei Monatsbeiträgen und Strafen bitte das Mitglied wählen"; return; }
    const schritte = neu.map(x => { if (mitMitglied(x) && x.alias) bankNamen[x.alias] = x.mid;
      return ["set", "buchungen/bk_" + x.fp, Object.assign({art: x.art, betrag: Math.abs(x.betrag), weg: x.art === "umbuchung" && x.betrag < 0 ? "bar" : "konto", datum: x.datum, bank: x.fp, bankTag: x.datum, z: jetzt, von: ich.m},
        x.art === "monat" ? {m: x.mid} : x.art === "zahlung" ? {m: x.mid, notiz: x.zweck} : {kat: x.art === "umbuchung" ? "" : x.kat, notiz: [x.name, x.zweck].filter(Boolean).join(": ").slice(0, 200)}), false]; })
      .concat(k.zeilen.filter(x => x.status === "verknuepfen").map(x => ["set", "buchungen/" + x.ziel, {bank: x.fp, bankTag: x.datum}]));
    const s = k.saldo, bisher = kasseStart && kasseStart.kontoauszug;
    schritte.push(["set", "kasse/start", Object.assign({bankNamen}, s && !(bisher && bisher.datum > s.datum) ? {kontoauszug: {datum: s.datum, saldo: s.saldo, z: jetzt}} : {})]);
    if (await online(b, schritte, mehr(neu.length, "Buchung", "Buchungen") + " übernommen")) { kontoImport = null; render(); } },
  // --- Einstellungen: dieses Gerät
  erfassenUmschalten: () => { geraet.erfassen = !geraet.erfassen; ablegen(LOKAL.geraet, geraet); render(); },
  kassenbuchUmschalten: () => { geraet.kassenbuch = geraet.kassenbuch === false; ablegen(LOKAL.geraet, geraet); render(); },
  pushUmschalten: () => pushSchalten(!geraet.push),
  pinEntfernen: b => { if (bestaetigt(b, "PIN wirklich entfernen? Nochmal tippen")) { ablegen(LOKAL.pin, null); render(); } },
  pinVergessen: async b => { if (!await darfAbmelden(b, uid) || !await online(b, [["delete", "geraete/" + uid]], "Gerät abgemeldet")) return;
    abmelden("Dieses Gerät ist abgemeldet. Mit einem neuen Code geht es weiter."); },
  // --- Einstellungen: Mitglieder, Geräte, Rollen
  mitgliedNeu: b => { const n = $("neuMitglied").value.trim();
    if (!nameFrei(n)) { b.textContent = n ? "Diesen Namen gibt es schon" : "Erst einen Namen eintragen"; return; }
    vergiss("neuMitglied"); speichern([["set", "mitglieder/" + neueId(), {name: n, aktiv: true, kassierer: false, nr: Math.max(-1, ...mitgliederDocs.map(m => zahl(m.nr))) + 1, beitragAb: R.monatPlus(monatJetzt(), 1)}, false]]); zeigeStatus(n + " hinzugefügt"); },
  mitgliedAendern: b => { bearbeiteM = bearbeiteM === b.dataset.mid ? null : b.dataset.mid; vergiss("m-"); render(); },
  mitgliedSpeichern: b => { const m = mitgliedVon(b), n = $("m-name").value.trim(), p = R.offenePause(m); if (!nameFrei(n, m.id)) { b.textContent = n ? "Diesen Namen gibt es schon" : "Erst einen Namen eintragen"; return; }
    const patch = {name: n}; if ($("m-ab")) patch.beitragAb = $("m-ab").value || DEL; if ($("m-pause")) patch.pausen = m.pausen.map(x => x.von === p.von && !x.bis ? {von: $("m-pause").value, bis: ""} : x);
    speichern([["set", "mitglieder/" + m.id, serverForm(patch)]]); bearbeiteM = null; vergiss("m-"); zeigeStatus("Geändert"); render(); },
  aktivUmschalten: async b => { const m = mitgliedVon(b), an = m.aktiv === false; if (!kasseDa()) return zeigeStatus("Einen Moment – die Daten werden noch geladen");
    if (!bestaetigt(b, `Wirklich auf ${an ? "aktiv" : "passiv"}? Nochmal tippen`)) return;
    // vorab eingetragene Ausfälle: Wer dann nicht mehr (oder wieder) dabei ist, zahlt entsprechend
    const kuenftig = alleErgebnisse.filter(e => e.ausgefallen && R.tagVonErgebnis(D(), e) > heute() && Array.isArray(e.reihe) && e.reihe.includes(m.id) !== an)
      .map(e => ["set", "ergebnisse/" + e.id, {reihe: an ? e.reihe.concat([m.id]) : e.reihe.filter(x => x !== m.id), namen: {[m.id]: m.name}}]);
    speichern([["set", "mitglieder/" + m.id, R.mitgliedUmstellen(D(), m, an)]].concat(kuenftig)); },
  codeSenden: async b => { const m = mitgliedVon(b); if (bestaetigt(b, rolleVon(m) || !verwaltung || !verwaltung.geraete.some(g => g.m === m.id) ? "Code erzeugen? Nochmal tippen" : "Altes Gerät abmelden? Nochmal tippen")) await codeSenden(m, b); },
  geraetWeg: async b => { const id = b.dataset.id;
    if (!await darfAbmelden(b, id) || !await online(b, [["delete", "geraete/" + id]], "Gerät abgemeldet")) return;
    if (id === uid) abmelden("Dieses Gerät ist abgemeldet."); else { verwaltung = null; render(); } },
  rolleAendern: async b => { const rolle = b.dataset.rolle, id = $(rolle === "Kassierer" ? "neuKassierer" : "neuKegelvater").value, neu = mitgliederDocs.find(m => m.id === id);
    if (!istVerwalter()) return; if (!neu && !(rolle === "Kegelvater" && istKassierer() && finde(rolle))) { b.textContent = "Bitte erst ein Mitglied wählen"; return; }
    b.textContent = "Moment …"; const l = await frischeGeraete(b); if (!l) return;
    rollenFrage = Object.assign({rolle, id}, rollenText(rolle, neu, l)); render(); },
  rolleNein: () => { rollenFrage = null; vergiss("neuK"); render(); },
  rolleJa: async b => { const f = rollenFrage; if (!f || !f.geht || !istVerwalter()) return;
    const feldName = f.rolle === "Kassierer" ? "kassierer" : "kegelvater", l = await frischeGeraete(b); if (!l) return;
    if (!rollenText(f.rolle, mitgliederDocs.find(m => m.id === f.id), l).geht) { rollenFrage = null; return render(); }          // inzwischen geändert: nichts tun, neu fragen
    const schritte = mitgliederDocs.filter(m => m[feldName] && m.id !== f.id).map(m => ["set", "mitglieder/" + m.id, {[feldName]: false}])
      .concat(f.id ? [["set", "mitglieder/" + f.id, {kassierer: f.rolle === "Kassierer", kegelvater: f.rolle === "Kegelvater", rolleSeit: {z: Date.now(), von: ich.m}}]] : []);
    if (await online(b, schritte, f.rolle + "-Rolle geändert")) { rollenFrage = null; vergiss("neuK"); render(); } },
  // --- Einstellungen: Termine. Gibt es schon ein Ergebnis, wandert sein Datum mit – sonst stünde der Abend an zwei Tagen.
  verschieben: b => { if (!abendDa()) return; const d = $("t-verschieben").value; if (!istTag(d) || d === cur) { b.textContent = "Bitte ein neues Datum wählen"; return; }
    if (plaetze().some(s => s !== cur && tagVon(s) === d)) { b.textContent = "An dem Tag ist schon ein Kegelabend"; return; }
    if (ergebnis && !ergebnis.ausgefallen && d > heute()) { b.textContent = "Der Abend ist schon abgeschlossen"; return; }
    const neu = neuFragen(d); if (neu.length && !bestaetigt(b, neuFragenText())) return;
    vergiss("t-"); speichern([["set", "verein/stamm", {termine: {verschoben: {[cur]: d}}}]].concat(ergebnis ? [["set", "ergebnisse/" + cur, {tag: d}]] : [], neu)); render(); },
  verschiebenWeg: b => { if (!abendDa()) return; const neu = neuFragen(cur); if (neu.length && !bestaetigt(b, neuFragenText())) return;
    speichern([["set", "verein/stamm", serverForm({termine: {verschoben: {[cur]: DEL}}})]].concat(ergebnis ? [["set", "ergebnisse/" + cur, {tag: cur}]] : [], neu)); },
  ausfall: b => { if (!abendDa()) return; if (ergebnis && !ergebnis.ausgefallen) { b.textContent = "Der Abend ist schon abgeschlossen"; return; }
    const grund = $("t-grund").value.trim(); if (!bestaetigt(b, `${datumText(tagVon(cur))} fällt aus? Nochmal tippen`)) return;
    vergiss("t-"); speichern([["set", "verein/stamm", {termine: {ausgefallen: {[cur]: grund}}}], ["set", "ergebnisse/" + cur, ergebnisFuerAusfall(cur, grund), false]]); render(); },
  ausfallWeg: b => { if (!abendDa()) return; const neu = neuFragen(tagVon(cur)); if (neu.length && !bestaetigt(b, neuFragenText())) return;
    speichern([["set", "verein/stamm", serverForm({termine: {ausgefallen: {[cur]: DEL}}})]].concat(ergebnis && ergebnis.ausgefallen ? [["delete", "ergebnisse/" + cur]] : [], neu)); },
  rhythmusNeu: b => { const ab = $("rhythmusAb").value, tage = ganz($("rhythmusTage").value);
    if (!istTag(ab) || tage < 1 || tage > 365) { b.textContent = "Bitte Datum und Tage (1 bis 365) angeben"; return; }
    if (ab <= heute()) { b.textContent = "Das Datum muss in der Zukunft liegen"; return; }
    if (!kasseDa()) return zeigeStatus("Einen Moment – die Daten werden noch geladen");
    vergiss("rhythmus"); rhythmusSpeichern((termine().segmente || []).filter(s => s.ab !== ab).concat([{ab, tage}]).sort((x, y) => x.ab < y.ab ? -1 : 1)); },
  rhythmusWeg: b => { const i = +b.dataset.i; if (!kasseDa()) return zeigeStatus("Einen Moment – die Daten werden noch geladen");
    if (i && bestaetigt(b, "Wirklich entfernen? Nochmal tippen")) rhythmusSpeichern(termine().segmente.filter((_, j) => j !== i)); },
  // --- Einstellungen: nur Kassierer
  beitragNeu: b => { const v = betrag($("mbBetrag").value, 0), ab = $("mbAb").value; if (v == null) { b.textContent = "Betrag prüfen"; return; }
    if (!bestaetigt(b, `${euro(v)} ab ${monatText(ab)} für alle? Nochmal tippen`)) return;
    vergiss("mb"); stammAendern({monatsbeitraege: R.beitragsStufen(stamm).slice(1).filter(s => s.ab !== ab).concat([{ab, betrag: v}]).sort((x, y) => x.ab < y.ab ? -1 : 1)}); },
  beitragWeg: b => { if (bestaetigt(b, "Wirklich entfernen? Nochmal tippen")) stammAendern({monatsbeitraege: R.beitragsStufen(stamm).slice(1, -1)}); },
  strafeNeu: b => { const n = $("neuStrafe").value.trim(), v = betrag($("neuBetrag").value, 0), l = R.strafen(stamm);
    if (!n || v == null || l.some(s => s.name.toLowerCase() === n.toLowerCase())) { b.textContent = !n ? "Erst einen Namen eintragen" : v == null ? "Betrag prüfen" : "Diese Strafe gibt es schon"; return; }
    vergiss("neuS", "neuB"); stammAendern({strafen: l.concat([{id: neueId("s"), name: n, betrag: v}])}); },
  katNeu: b => { const n = $("neuKat").value.trim(), l = kategorien(); if (!n || l.includes(n)) { b.textContent = n ? "Gibt es schon" : "Erst einen Namen eintragen"; return; }
    vergiss("neuKat"); speichern([["set", "kasse/start", {kategorien: l.concat([n])}]]); },
  katWeg: b => { const l = kategorien(), i = +b.dataset.i; if (!bestaetigt(b, "×?")) return zeigeStatus(`„${l[i]}“ entfernen? Nochmal tippen`);
    l.splice(i, 1); speichern([["set", "kasse/start", {kategorien: l}]]); },
  abschlussNeu: b => { const d = $("abschlussAm").value, l = abschluesse();
    b.textContent = !istTag(d) ? "Bitte ein Datum wählen" : d > heute() ? "Datum liegt in der Zukunft" : l.length && d <= letztes(l) ? `Muss nach dem ${datumText(letztes(l))} liegen` : b.textContent;
    if (!istTag(d) || d > heute() || (l.length && d <= letztes(l)) || !bestaetigt(b, `Kegeljahr am ${datumText(d)} abschließen? Nochmal tippen`)) return;
    vergiss("abschlussAm"); stammAendern({abschluesse: l.concat([d])}); },
  abschlussWeg: b => { if (bestaetigt(b, "Wirklich entfernen? Nochmal tippen")) stammAendern({abschluesse: abschluesse().slice(0, -1)}); },
  pushAnlass: b => { const k = b.dataset.k; if (k) pushEinst.anlaesse[k].an = !pushEinst.anlaesse[k].an; else pushEinst.an = !pushEinst.an; pushEinst.neu = true; render(); },
  pushSpeichern: async b => { const p = pushEinst, wert = (id, min, max) => { const n = Number($(id).value.trim()); return Number.isInteger(n) && $(id).value.trim() !== "" && n >= min && n <= max ? n : null; };
    for (const [k, a] of Object.entries(p.anlaesse)) { const t = $("pt-" + k).value.trim(), tage = $("pd-" + k) ? wert("pd-" + k, 0, 14) : 0, um = $("pu-" + k) ? wert("pu-" + k, 8, 23) : 0;
      if (!t || tage == null || um == null) { b.textContent = !t ? "Ein Text fehlt" : tage == null ? "Tage: 0 bis 14" : "Uhrzeit: 8 bis 23"; return; }
      a.text = t.slice(0, 160); if ($("pd-" + k)) a.tage = tage; if ($("pu-" + k)) a.uhr = um; }
    if (await online(b, [["set", "verein/push", {an: p.an, anlaesse: p.anlaesse}]], "Mitteilungen gespeichert")) { p.neu = false; b.textContent = "Gespeichert"; vergiss("pt-", "pd-", "pu-"); } },
  eigeneAuf: b => { const id = b.dataset.id, n = Object.assign(eigeneNeu(), pushEinst.eigene[id]); vergiss("en-"); eigen = {id, start: n, namen: Array.isArray(n.namen) ? n.namen.slice() : []}; render(); },
  eigeneZu: () => { eigen = null; vergiss("en-"); render(); },
  eigeneName: b => { const m = b.dataset.mid; eigen.namen = eigen.namen.includes(m) ? eigen.namen.filter(x => x !== m) : eigen.namen.concat([m]); render(); },
  eigeneAn: async b => { const id = b.dataset.id, an = !pushEinst.eigene[id].an; if (await online(b, [["set", "verein/push", {eigene: {[id]: {an, ab_: jetztStunde()}}}]])) { pushEinst.eigene[id].an = an; render(); } },
  // ab_ = ab dieser Stunde gilt sie: Was heute schon vorbei ist, wird nicht nachträglich verschickt
  eigeneSpeichern: async b => { const {n, fehlt} = eigeneAusForm(); eigen.fehlt = fehlt; if (fehlt) return render();
    const id = eigen.id || neueId("n"), alt = pushEinst.eigene[id] || {}, d = Object.assign(n, {z: alt.z || Date.now(), ab_: jetztStunde()});
    if (await online(b, [["set", "verein/push", {eigene: {[id]: d}}]], pushEinst.an ? "Mitteilung gespeichert" : "Gespeichert – „Mitteilungen für alle“ ist noch aus")) { pushEinst.eigene[id] = d; befehle.eigeneZu(); } },
  eigeneWeg: async b => { const id = eigen.id; if (await online(b, [["set", "verein/push", serverForm({eigene: {[id]: DEL}})]], "Mitteilung gelöscht")) { delete pushEinst.eigene[id]; befehle.eigeneZu(); } },
  kassenStartSpeichern: b => {
    const tag = $("ksTag").value, schritte = [], lies = (id, leer) => { const t = $(id).value.trim(); return t ? betrag(t) : leer; }, falsch = t => { b.textContent = t; };
    if (!istTag(tag) || tag > heute()) return falsch("Bitte einen Stichtag wählen, der nicht in der Zukunft liegt");
    const bar = lies("ksBar", null), konto = lies("ksKonto", null), monat = lies("ksMonat", null); if (bar == null || konto == null) return falsch("Kasse und Konto prüfen (0 eintragen, wenn leer)"); if (monat == null || monat < 0) return falsch("Monatsbeitrag prüfen");
    for (const m of alleMitglieder()) for (const [k, art] of [["ue", "uebertrag"], ["mu", "monatsuebertrag"]]) { const v = lies(k + "-" + m.id, 0), id = k + "_" + m.id, alt = buchungen.find(x => x.id === id), ab = k === "mu" ? $("ab-" + m.id).value : "";
      if (v == null) return falsch(`Betrag bei ${kurz(m.name)} prüfen`);
      if (!v) { if (alt) schritte.push(["delete", "buchungen/" + id]); }
      else if (!alt || alt.betrag !== v || alt.datum !== tag || alt.ab !== ab) schritte.push(["set", "buchungen/" + id, Object.assign({art, m: m.id, betrag: v, datum: tag, z: Date.now(), von: ich.m}, ab ? {ab} : {}), false]); }
    if (kasseStart && kasseStart.bar != null && !bestaetigt(b, "Anfangsbestände wirklich ändern? Alle Stände ändern sich mit. Nochmal tippen")) return;
    schritte.push(["set", "verein/stamm", {kassenStart: tag, monatsbeitrag: monat}], ["set", "kasse/start", {bar, konto}]);
    vergiss("ks", "ue-", "mu-", "ab-"); auf["set-kassenstart"] = false; speichern(schritte); zeigeStatus("Kassenbuch-Start gespeichert"); render(); },
  sicherungSpeichern: async b => {
    if (!navigator.onLine) { b.textContent = "Sicherung nur mit Internet möglich"; return; } b.textContent = "Wird gesammelt …";
    try {
      const [mitglieder, ergebnisse, zusagenAlle, abende, alleBuchungen, kasse, verein] = await Promise.all(["mitglieder", "ergebnisse", "zusagen", "abende", "buchungen", "kasse", "verein"].map(s => mitTimeout(fb.liste(s), 30000))), S = await import("./sicherung.js"), z = Date.now();
      const st = Object.assign({}, verein.find(x => x.id === "stamm")); delete st.id;
      const inhalt = JSON.stringify({art: "Kegelkasse-Sicherung", version: 2, z, stamm: st, mitglieder, ergebnisse, zusagen: zusagenAlle, abende, buchungen: alleBuchungen, kassenbuch: kasse, push: (({an, anlaesse, eigene}) => ({an, anlaesse, eigene}))(verein.find(x => x.id === "push") || {})}, null, 1);
      const daten = S.datenTabelle({stamm: st, mitglieder, ergebnisse, buchungen: alleBuchungen.map(R.normBuchung), kasseStart: kasse.find(x => x.id === "start"), heute: heute()});
      if (!await speichereDateien(b, [{name: `Kegelkasse-Sicherung_${heute()}.json`, inhalt, typ: "application/json"}, {name: `Kegelkasse-Daten_${heute()}.csv`, inhalt: daten, typ: "text/csv"}])) return;
      ablegen(LOKAL.sicherung, z); speichern([["set", "kasse/start", {sicherung: {z, von: ich.m}}]]); b.textContent = "Sicherung gespeichert"; planeRender();       // Zeitpunkt für alle Geräte merken
    } catch (e) { fehlerLeise(e); b.textContent = "Sicherung nicht vollständig – bitte nochmal versuchen"; } },
  belegeZip: async b => { b.textContent = "Belege werden gesammelt …";
    const S = await import("./sicherung.js"), z = await S.belegeZip(D(), belegHolen); if (!z.anzahl) { b.textContent = z.fehlt ? "Belege nur mit Internet verfügbar" : "Keine Belege vorhanden"; return; }
    if (await speichereDateien(b, [{name: `Kegelkasse-Belege_${heute()}.zip`, inhalt: z.zip, typ: "application/zip"}])) b.textContent = mehr(z.anzahl, "Beleg", "Belege") + " gespeichert" + (z.fehlt ? ` – ${z.fehlt} fehlen!` : ""); },
  sicherungJa: async b => { if (!sicherungDaten || !istKassierer()) return; if (!kasseDa(navigator.onLine ? 2 : 1)) return zeigeStatus("Einen Moment – die Daten werden noch geladen"); b.textContent = "Wird eingespielt …";
    try { const S = await import("./sicherung.js"); await mitTimeout(merkeSchreiben(fb.gemeinsam(S.einspielSchritte(sicherungDaten, {mitglieder: mitgliederDocs, buchungen, kasseStart}))), 60000); sicherungDaten = null; zeigeStatus("Sicherung eingespielt"); wechsleAbend(cur); }
    catch (e) { fehlerLeise(e); b.textContent = "Nicht vollständig eingespielt – bitte nochmal halten"; } },
  abendLoeschen: async b => { if (!istKassierer()) return; const slot = cur; b.textContent = "Moment …";
    try { const l = await mitTimeout(fb.liste(`abende/${slot}/verlauf`), 15000);
      if (await online(b, l.map(e => ["delete", `abende/${slot}/verlauf/${e.id}`]).concat(["abende", "ergebnisse", "zusagen", "stifte"].map(s => ["delete", `${s}/${slot}`])), `Abend vom ${datumText(tagVon(slot))} gelöscht`)) wechsleAbend(slot); }
    catch (e) { b.textContent = "Löschen nur mit Internet möglich"; } }
};
async function sicherungLesen(datei) {
  try { const o = JSON.parse(await datei.text()); if (!istObjekt(o) || o.art !== "Kegelkasse-Sicherung") throw 0; sicherungDaten = o; }
  catch (e) { sicherungDaten = null; zeigeStatus("Das ist keine Kegelkasse-Sicherung", true); }
  render();
}

// Antippen im Erfassen
function tippen(b) {
  const zeile = b.closest("[data-id],[data-g]"), a = abendA(), conf = grundlage(a), gast = zeile.dataset.g, id = gast || zeile.dataset.id, aktion = b.dataset.a, schritt = minus ? -1 : 1;
  if (!gast && !conf.mitglieder.some(m => m.id === id)) return;
  const o = gast ? a.g[id] : a.p[id] || R.LEER, wer = gast ? o.name || "Gast " + (+id.slice(1) + 1) : kurz(nameVon(id)), plus = schritt > 0 ? "+1" : "−1", setze = werte => ({[gast ? "g" : "p"]: {[id]: werte}});
  if (aktion === "gefehlt") { const weg = R.gefehltBei(a, conf, id); return abendAendern(setze(weg ? {st: 0} : {st: 1, t: 0}), weg ? `${wer} anwesend` : `${wer} als gefehlt markiert`); }
  if (aktion === "neune") return schritt < 0 && !o.n9 ? null : abendAendern(setze({n9: INC(schritt)}), `Alle Neune ${plus} bei ${wer}`);
  if (aktion === "spiel") {
    const sp = spieleKopie(), g = R.laufendesSpiel({sp});
    if (schritt > 0) { if (!g) return zeigeStatus("Das Spiel ist beendet – erst ein neues starten"); g.v.push(id); return abendAendern({sp}, `${wer} verliert im Spiel (${eur(R.einsatz(g.v.length - 1))})`); }
    const s = sp.slice().reverse().find(x => x.v.includes(id)); if (!s) return;
    s.v.splice(s.v.lastIndexOf(id), 1); s.ende = false; return abendAendern({sp}, `Spiel-Verlust von ${wer} zurückgenommen`);
  }
  if (aktion === "weg") {
    if (a.sp.some(s => s.v.includes(id))) return zeigeStatus("Gast hat im 0,25-€-Spiel verloren – erst dort zurücknehmen", true);
    if (R.hatEintraege(a, id) && !bestaetigt(b, "?")) return zeigeStatus("Gast hat Einträge – zum Löschen nochmal tippen", true);
    return abendAendern({g: {[id]: DEL}}, `Gast ${wer} entfernt`);
  }
  const st = conf.strafen[+aktion.slice(1)]; if (!st || (schritt < 0 && !zahl(o.s[st.id]))) return;
  abendAendern(setze({s: {[st.id]: INC(schritt)}}), `${st.name} ${plus} bei ${wer}`);
}

// Alle blättern bis zum zweiten kommenden Abend, Kassierer und Kegelvater zum Planen ein Jahr weit
function blaetterListe() {
  const p = plaetze(); if (istVerwalter()) { const bis = schluessel(T.plusTage(new Date(), 366)); return p.filter(s => tagVon(s) <= bis); }
  const n = T.naechsteAbende(termine(), heute()); return n.length ? p.slice(0, Math.max(...n.map(s => p.indexOf(s))) + 1) : p;
}
const blaettern = n => sicher(() => { eingabeBeenden(); const p = blaetterListe(), i = p.indexOf(cur), ziel = i < 0 ? T.naechstliegenderAbend(termine(), heute()) : p[i + n]; if (ziel) wechsleAbend(ziel); });
$("prev").onclick = blaettern(-1); $("next").onclick = blaettern(1);
$("nav").onclick = sicher(e => { const b = e.target.closest("button"); if (!b) return;
  aktiv(); eingabeBeenden(); zeigerUnten = false; tab = b.dataset.tab; kontrolle = 0; sync.verloren = false; rollenFrage = null; vergiss("pin"); if (tab === "set") { verwaltung = null; statistik = null; if (!(pushEinst && (pushEinst.neu || eigen))) pushEinst = null; } scrollTo(0, 0); render(); });
$("view").addEventListener("click", sicher(e => {
  aktiv(); zeigerUnten = false;
  if (haltFertig && e.detail) { haltFertig = false; return; }
  if ($("view").classList.contains("laedt")) return;
  const b = e.target.closest("button"), sum = e.target.closest("summary"), bild = e.target.closest(".fotos img");
  if (b || sum) eingabeBeenden();
  if (scharf && (!b || befehlVon(b) !== scharf.k)) entschaerfen();
  if (sum && !b) { const d = sum.parentElement; e.preventDefault(); auf[d.dataset.auf] = !d.open; return render(); }
  if (bild) return grossAnzeigen(bild.dataset.foto, bild.dataset.bid);
  if (!b) return;
  if (b.dataset.a) return tippen(b);
  if (b.dataset.halten) {                                                      // kurz getippt: erklären. Tastatur und Vorleseprogramme (ohne Zeiger) bestätigen durch zweimal Drücken
    if (e.detail) return zeigeStatus(`Um ${b.dataset.halten}, bitte gedrückt halten`);
    if (!bestaetigt(b, b.textContent.length < 3 ? "?" : "Nochmal drücken zum Bestätigen")) return;
  }
  return ausfuehren(b);
}));
$("view").addEventListener("input", sicher(e => {
  const el = e.target; aktiv();
  if (el.id && el.dataset.sofort === undefined && el.type !== "file") merk[el.id] = el.value;
  if (el.id === "code") { const c = normCode(el.value); if (c !== el.value && c.length === 14) el.value = merk.code = c; }
  if (el.dataset.zaehl) {                                                      // Zählhilfe: sofort rechnen, ohne neu zu zeichnen
    const z = zaehlStand(); z.n[el.dataset.zaehl] = ganz(el.value); z.z = Date.now(); ablegen(LOKAL.zaehlung, z);
    const ziel = $("zaehlErgebnis"); if (ziel) ziel.innerHTML = zaehlErgebnis(z.n, zahl(ziel.dataset.soll));
  }
}));
$("view").addEventListener("change", sicher(e => {
  const el = e.target, d = el.dataset;
  if (el.type === "file") { const f = el.files && el.files[0]; if (!f) return; eingabeBeenden(); return d.beleg !== undefined ? belegeNeu(el.files) : d.csv !== undefined ? kontoauszugLesen(f) : sicherungLesen(f); }
  if (el.id && d.sofort === undefined) merk[el.id] = el.value;
  else if (d.spalte) kontoImport.sp[d.spalte] = +el.value;
  else if (d.ki) { const x = kontoImport.zeilen[+d.ki]; x[d.f] = el.value; planeRender(); }
  else if (el.id === "bemerkung") abendAendern({bem: el.value.slice(0, 1000)}, "Bemerkung geändert");
  else if (d.gast) { const name = el.value.trim().slice(0, 40); abendAendern({g: {[d.gast]: {name, an: !!name}}}); }
  else if (d.titel) { const t = +d.titel, p = {}; Object.entries(abendA().p).forEach(([id, x]) => { if (x.t === t) p[id] = {t: 0}; }); if (el.value) p[el.value] = {t};
    abendAendern({p}, el.value ? `${TITEL[t]}: ${kurz(nameVon(el.value))}` : `${TITEL[t]} entfernt`); }
  else if (d.kat !== undefined) { const l = kategorien(), n = el.value.trim(), i = +d.kat; if (n && !l.includes(n)) { l[i] = n; speichern([["set", "kasse/start", {kategorien: l}]]); } else el.value = l[i] || ""; }
  else if (el.id.startsWith("c-")) { const v = betrag(el.value, 0), l = R.strafen(stamm), feld = {"c-beitrag": "beitrag", "c-neune": "alleNeune"}[el.id];
    if (v == null) { el.value = komma(feld ? R.preis(stamm, feld) : l.find(s => s.id === d.s).betrag); return zeigeStatus("Betrag nicht verstanden – nichts geändert", true); }
    el.value = komma(v); stammAendern(feld ? {[feld]: v} : {strafen: l.map(s => s.id === d.s ? Object.assign(s, {betrag: v}) : s)}); zeigeStatus("Betrag geändert auf " + eur(v)); }
  if (el.id.startsWith("en-")) { if (eigen) eigen.fehlt = ""; planeRender(); }                                  // eigene Mitteilung: Felder und Vorschau hängen von der Auswahl ab
  if (el.tagName === "SELECT") el.blur();                                      // Auswahl fertig: Ansicht darf wieder neu gezeichnet werden
}));
$("view").addEventListener("submit", sicher(e => {
  e.preventDefault(); const wert = id => $(id).value; eingabeBeenden();        // Enter/„Los“ schickt ab
  return {codeform: () => mitCodeAnmelden(wert("code")), einrichtform: () => einrichten(wert("ecode"), wert("ename")), pinform: () => pruefePin(wert("pin")), pinneuform: () => pinSetzen(wert("pinNeu"))}[e.target.id]();
}));

/* ===== Fotos: verkleinert auf diesem Gerät gespeichert (IndexedDB) ===== */
const fotoDB = new Promise((ok, nein) => {
  if (!window.indexedDB) return nein(new Error("Kein Fotospeicher"));
  const r = indexedDB.open("kegelkasse", 1);
  r.onupgradeneeded = () => r.result.createObjectStore("fotos");
  r.onsuccess = () => ok(r.result); r.onerror = () => nein(r.error);
});
fotoDB.catch(() => {});
async function fotoAktion(modus, fn) {
  const db = await fotoDB;
  return new Promise((ok, nein) => {
    const t = db.transaction("fotos", modus), req = fn(t.objectStore("fotos"));
    t.oncomplete = () => ok(req.result); t.onerror = () => nein(t.error); t.onabort = () => nein(t.error);
  });
}
const fotoLesen = id => fotoAktion("readonly", s => s.get(id)).catch(() => null);
const fotoSpeichern = (id, blob) => fotoAktion("readwrite", s => s.put(blob, id));
const fotoLoeschen = id => fotoAktion("readwrite", s => s.delete(id));
function verkleinern(d) {
  return new Promise((ok, nein) => {
    const url = URL.createObjectURL(d), img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const f = Math.min(1, 1200 / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement("canvas");
      c.width = Math.round(img.naturalWidth * f); c.height = Math.round(img.naturalHeight * f);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      const packe = q => c.toBlob(b => !b ? nein(new Error("Bild")) : b.size > 600000 && q > 0.3 ? packe(q - 0.15) : ok(b), "image/jpeg", q);     // der Server nimmt höchstens rund 700 KB je Foto
      packe(0.75);
    };
    img.onerror = () => { URL.revokeObjectURL(url); nein(new Error("Bild")); };
    img.src = url;
  });
}
let fotoLauf = 0;
async function fotosAnzeigen() {
  const lauf = ++fotoLauf;
  for (const box of document.querySelectorAll("[data-ids]")) {
    const ids = box.dataset.ids.split(",").filter(Boolean), fehlt = [];
    for (const id of ids) {
      const blob = await fotoLesen(id);                   // nur vom Gerät – aus der Cloud erst auf Wunsch
      if (lauf !== fotoLauf) return;
      if (!blob) { fehlt.push(id); continue; }
      const d = document.createElement("div"), img = document.createElement("img");
      img.src = URL.createObjectURL(blob); img.alt = "Beleg"; img.dataset.foto = id; img.dataset.bid = box.dataset.bid || ""; img.onload = () => URL.revokeObjectURL(img.src);
      d.append(img);
      if (istKassierer()) { const x = document.createElement("button"); x.textContent = "×"; x.setAttribute("aria-label", "Foto löschen");
        x.dataset.cmd = "belegFotoWeg"; x.dataset.halten = "das Foto zu löschen"; x.dataset.id = id; x.dataset.bid = box.dataset.bid || ""; d.append(x); }
      box.append(d);
    }
    if (fehlt.length && istVerwalter()) { const k = document.createElement("button"); k.className = "btn2 laden";
      k.textContent = `📎 ${fehlt.length} ${fehlt.length > 1 ? "Belege" : "Beleg"} laden`; k.dataset.cmd = "belegeLaden"; k.dataset.ids = fehlt.join(","); box.append(k); }
  }
}
// Foto groß anzeigen – mit „Speichern“ für Kassierer und Kegelvater; antippen schließt
async function grossAnzeigen(id, bid) {
  const blob = id && await belegHolen(id); if (!blob) return;
  const d = document.createElement("div"), img = document.createElement("img"), leiste = document.createElement("div"), sp = document.createElement("button"), zu = document.createElement("button");
  d.className = "gross"; d.setAttribute("role", "dialog"); d.setAttribute("aria-label", "Beleg");
  img.src = URL.createObjectURL(blob); img.alt = "Beleg";
  sp.className = "btn2"; sp.textContent = "Speichern"; zu.className = "btn2"; zu.textContent = "Schließen"; leiste.className = "row grossleiste"; leiste.append(sp, zu);
  const weg = () => { URL.revokeObjectURL(img.src); d.remove(); };
  const b = buchungen.find(x => x.id === bid);
  sp.onclick = sicher(async e => { e.stopPropagation(); const S = await import("./sicherung.js"); await speichereDateien(sp, [{name: S.belegName(D(), b, Math.max(0, b ? b.belege.indexOf(id) : 0)), inhalt: blob, typ: "image/jpeg"}]); });
  d.onclick = weg;                                         // Bild, Hintergrund oder „Schließen“ antippen schließt
  d.append(img, leiste); document.body.append(d);
}
async function belegeNeu(dateien) {
  try { for (const f of dateien) { if (neueBelege.length >= 10) { zeigeStatus("Höchstens 10 Fotos auf einmal", true); break; } neueBelege.push(await verkleinern(f)); } } catch (e) { zeigeStatus("Foto konnte nicht gelesen werden", true); }
  render();
}
/* ===== Bildschirm wachhalten ===== */
async function bildschirm() {
  if (!("wakeLock" in navigator)) return;
  try {
    if (wachAn && document.visibilityState === "visible" && !sperre) {
      sperre = await navigator.wakeLock.request("screen"); sperre.addEventListener("release", () => { sperre = null; });
    } else if (!wachAn && sperre) { const s = sperre; sperre = null; await s.release(); }
  } catch (e) { sperre = null; }
}
document.addEventListener("visibilitychange", sicher(bildschirm));
["gesturestart", "gesturechange"].forEach(ev => document.addEventListener(ev, e => e.preventDefault(), {passive: false}));

/* ===== Los geht’s ===== */
// Gehört dieses Gerät zu einem Mitglied? Ohne Netz gilt die zuletzt bekannte Anmeldung.
async function pruefeGeraet() {
  const gemerkt = laden(LOKAL.ich);
  if (gemerkt && gemerkt.uid === uid && gemerkt.m && !ich) { ich = {m: gemerkt.m}; beobachteGrund(); startPruefen(); }
  try {
    const g = await mitTimeout(fb.lesen("geraete/" + uid), 10000);
    if (!g || !g.m) { start.anmelden = true; if (ich || !start.offen) return abmelden(gemerkt ? "Dieses Gerät ist nicht mehr angemeldet. Bitte beim Kassierer einen neuen Code anfordern." : ""); return startPruefen(); }
    ablegen(LOKAL.ich, {uid, m: g.m});
    if (!ich) { ich = {m: g.m}; anmeldeFehler = ""; if (!start.offen) starten(); beobachteGrund(); }
  } catch (e) {
    fehlerLeise(e);
    if (!ich) { anmeldeFehler = navigator.onLine ? "Keine Verbindung zum Server – es wird gleich erneut versucht." : "Kein Internet – zum ersten Öffnen wird Internet gebraucht."; render(); setTimeout(() => { if (!ich) pruefeGeraet(); }, 15000); }
  }
}
starten(0);
(async () => {
  try {
    fb.start(FB_CONFIG, location.hostname === "kegelbomber2008.github.io" ? APPCHECK_SCHLUESSEL : "");   // Schlüssel gilt nur für diese Adresse
    await speicherAufraeumen();
    fb.beiAnmeldung(sicher(neueUid => {
      if (meldetAn || (neueUid && neueUid === uid && ich)) { uid = neueUid || uid; return; }
      uid = neueUid;
      if (uid) { altesSenden(); return pruefeGeraet(); }
      ich = null; start.anmelden = true; render();
    }));
  } catch (e) { fehler(e); start.anmelden = true; render(); }
})();
bildschirm(); setTimeout(pushAuffrischen, 6000);
// Foto über „Teilen → Kegelkasse“ (z. B. aus WhatsApp, Android) – der Offline-Speicher hat es abgelegt
if (/[?&]geteilt=1/.test(location.search) && window.caches) (async () => {
  start.ziel = "kas"; kbAnsicht = "ausgaben"; history.replaceState(null, "", location.pathname);
  try {
    const c = await caches.open("kk-geteilt"), r = await c.match("bild"); if (!r) return;
    neueBelege.push(await verkleinern(await r.blob())); await c.delete("bild"); zeigeStatus("Foto übernommen – jetzt die Ausgabe eintragen"); planeRender();
  } catch (e) { fehlerLeise(e); }
})();
try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); } catch (e) { /* nicht unterstützt */ }
// Offline-Speicher und Updates: Eine neue Version lädt im Hintergrund und wird erst nach dem Antippen (oder beim nächsten Öffnen) benutzt
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("sw.js").then(reg => {
    const zeige = () => { const u = $("upd"); u.hidden = false; u.onclick = () => reg.waiting && reg.waiting.postMessage("skip"); };
    const beobachte = w => w && w.addEventListener("statechange", () => { if (w.state === "installed" && navigator.serviceWorker.controller) zeige(); });
    if (reg.waiting) zeige();
    beobachte(reg.installing); reg.addEventListener("updatefound", () => beobachte(reg.installing));
    // bei jedem Öffnen nachsehen, und wenn die App lange offen bleibt, einmal am Tag
    let zuletzt = 0; const nachsehen = () => { if (document.visibilityState === "visible" && Date.now() - zuletzt > 864e5) { zuletzt = Date.now(); reg.update().catch(() => {}); } };
    setTimeout(nachsehen, 4000); document.addEventListener("visibilitychange", nachsehen);
  }).catch(() => {});
  let neuGeladen = !navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener("controllerchange", () => { if (!neuGeladen) { neuGeladen = true; location.reload(); } });
}
