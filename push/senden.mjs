// Mitteilungen der Kegelkasse verschicken – läuft stündlich bei GitHub (siehe .github/workflows/mitteilungen.yml).
// Schickt jede Mitteilung pro Abend höchstens einmal und merkt sich das sofort nach dem Versand in verein/push.gesendet.
// Die Empfänger werden erst geladen, wenn wirklich etwas zu verschicken ist (spart Zugriffe).
import admin from "firebase-admin";
import * as T from "../termine.js";
import * as R from "../rechnen.js";

let konto = {}; try { konto = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT || "{}"); } catch (e) { /* unten gemeldet */ }
if (!konto.project_id) { console.error("Fehler: Kein gültiges Dienstkonto hinterlegt – Secret FIREBASE_SERVICE_ACCOUNT fehlt, ist leer oder unvollständig. Es werden keine Mitteilungen verschickt."); process.exit(1); }
admin.initializeApp({credential: admin.credential.cert(konto)});
const db = admin.firestore(), {FieldPath, FieldValue} = admin.firestore, TAG = 864e5, NACHTRUHE_BIS = 8;
const TEST = process.env.TEST === "1";

// Datum und Uhrzeit in Deutschland
const t = Object.fromEntries(new Intl.DateTimeFormat("de-DE", {timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23"}).formatToParts(new Date()).map(p => [p.type, p.value]));
const heute = `${t.year}-${t.month}-${t.day}`, stunde = Number(t.hour), datumText = k => k.slice(8, 10) + "." + k.slice(5, 7) + "." + k.slice(0, 4);
const daten = async pfad => (await db.doc(pfad).get()).data();

let empfaenger = null;                        // eingeschaltete Geräte, deren Anmeldung noch gilt, von aktiven Mitgliedern
async function ladeEmpfaenger() {
  const [geraete, angemeldet, mitglieder] = await Promise.all([db.collection("pushGeraete").where("an", "==", true).get(), db.collection("geraete").get(), db.collection("mitglieder").get()]);
  const gueltig = new Set(angemeldet.docs.map(d => d.id)), aktiv = new Set(mitglieder.docs.filter(d => d.data().aktiv !== false).map(d => d.id));
  return geraete.docs.map(d => ({uid: d.id, m: d.data().m, t: d.data().t})).filter(x => x.t && gueltig.has(x.uid) && aktiv.has(x.m));
}
let gestoert = false;
// gibt true zurück, wenn die Mitteilung erledigt ist; bei einer Störung wird sie beim nächsten Lauf nochmal versucht
async function sende(wen, titel, text, tag) {
  empfaenger = empfaenger || await ladeEmpfaenger();
  const an = empfaenger.filter(wen); if (!an.length) { console.log(`„${titel}“: niemand zu benachrichtigen`); return true; }
  const r = await admin.messaging().sendEach(an.map(x => ({token: x.t, data: {titel, text, tag, url: "./"}, webpush: {headers: {Urgency: "normal", TTL: "86400"}}})));
  const fehler = r.responses.map((x, i) => x.success ? null : {uid: an[i].uid, code: (x.error && x.error.code) || "unbekannt"}).filter(Boolean);
  const weg = fehler.filter(f => /registration-token-not-registered|invalid-registration-token/.test(f.code));     // App gelöscht o. Ä. – nur dann vergessen
  for (const f of weg) await db.doc("pushGeraete/" + f.uid).delete();
  console.log(`„${titel}“ an ${r.successCount} von ${an.length} Geräten${weg.length ? `, ${weg.length} ungültige Adressen entfernt` : ""}`);
  fehler.filter(f => !weg.includes(f)).forEach(f => console.warn("Nicht zugestellt: " + f.code));
  if (!r.successCount && fehler.length > weg.length) { gestoert = true; return false; }
  return true;
}

async function lauf() {
  if (TEST) { await sende(() => true, "Kegelkasse – Test", "Mitteilungen funktionieren.", "test"); return; }
  const p = await daten("verein/push");
  if (!p || !p.an) return console.log("Mitteilungen sind ausgeschaltet.");
  const push = db.doc("verein/push"), gesendet = Object.assign({}, p.gesendet), a = Object.assign({verschoben: {an: true}}, p.anlaesse);
  // Lebenszeichen für die App (höchstens alle 20 Stunden) und alte Merker nach 60 Tagen aufräumen
  if (!(Date.now() - p.lauf < 20 * 36e5)) await push.update({lauf: Date.now()});
  for (const k of Object.keys(gesendet)) if (Date.now() - gesendet[k] > 60 * TAG) await push.update(new FieldPath("gesendet", k), FieldValue.delete());
  if (stunde < NACHTRUHE_BIS) return console.log("Nachtruhe bis 8 Uhr.");

  const termine = ((await daten("verein/stamm")) || {}).termine || T.STANDARD_TERMINE, tag = s => T.tagVon(termine, s);
  const einmal = async (k, wen, titel, text, grund = "") => { if (gesendet[k]) return;
    const slot = k.split("_")[1], fertig = String(text || "").replace(/\{datum\}/g, datumText(tag(slot))).replace(/\{grund\}/g, grund).trim();
    if (await sende(typeof wen === "function" ? wen : await wen, titel, fertig, k)) await push.update(new FieldPath("gesendet", k), Date.now()); };
  const zusagen = async slot => (await daten("zusagen/" + slot)) || {}, an = k => a[k] && a[k].an, uhr = k => Number(a[k].uhr) || 0;
  const alle = T.plaetze(termine, heute), kommend = alle.filter(s => tag(s) >= heute && T.ausgefallen(termine, s) == null), geaendert = p.gemeldet || {};
  const merker = (art, slot) => art + "_" + slot + (tag(slot) === slot ? "" : "_" + tag(slot));                 // verschoben: neues Datum, neue Erinnerung

  // 0) Abend verschoben (auch zurück) oder findet doch statt: an alle. „gemeldet“ merkt sich je Abend das zuletzt bekannte Datum.
  for (const slot of kommend) { const alt = T.istTag(geaendert[slot]) ? geaendert[slot] : slot, neu = tag(slot), doch = gesendet["ausfall_" + slot]; if (alt === neu && !doch) continue;
    if (an("verschoben") && !await sende(() => true, doch ? "Kegeln findet doch statt" : "Kegelabend verschoben", doch ? `Der Kegelabend am ${datumText(neu)} findet doch statt. Bitte neu zu- oder absagen.`
      : String(a.verschoben.text || T.VERSCHOBEN_TEXT).replace(/\{alt\}/g, datumText(alt)).replace(/\{datum\}/g, datumText(neu)), "verschoben_" + slot + "_" + neu)) continue;
    await push.update(new FieldPath("gemeldet", slot), neu); const weg = [...new Set(["ausfall_" + slot, "zusage_" + slot, merker("zusage", slot), merker("kegeltag", slot)])];
    for (const k of weg) if (gesendet[k]) { await push.update(new FieldPath("gesendet", k), FieldValue.delete()); delete gesendet[k]; } }
  for (const k of Object.keys(geaendert)) if (T.istTag(k) && T.tageZwischen(k, heute) > 60 && T.tageZwischen(geaendert[k], heute) > 60) await push.update(new FieldPath("gemeldet", k), FieldValue.delete());

  // 1) Erinnerung zum Zu- und Absagen an alle ohne Antwort: X Tage vorher ab der eingestellten Uhrzeit – fiel der Lauf aus, wird sie an den Tagen danach nachgeholt
  if (an("zusage")) for (const slot of T.naechsteAbende(termine, heute)) { const rest = T.tageZwischen(heute, tag(slot)), vor = Math.max(0, Number(a.zusage.tage) || 0);
    if (rest > vor || (rest === vor && stunde < uhr("zusage")) || gesendet[merker("zusage", slot)]) continue;
    const z = await zusagen(slot); await einmal(merker("zusage", slot), x => !z[x.m], "Kegeln am " + datumText(tag(slot)), a.zusage.text); }
  // 2) Am Kegeltag an alle, die zugesagt haben
  if (an("kegeltag")) for (const slot of kommend.filter(s => tag(s) === heute)) { if (stunde < uhr("kegeltag") || gesendet[merker("kegeltag", slot)]) continue;
    const z = await zusagen(slot); await einmal(merker("kegeltag", slot), x => ["ja", "spaet"].includes(z[x.m]), "Heute ist Kegeln", a.kegeltag.text); }
  // 3) Ergebnis veröffentlicht: in den letzten 3 Tagen abgeschlossen, Abend höchstens 14 Tage her (keine Meldung bei späten Korrekturen)
  if (an("ergebnis")) for (const d of (await db.collection("ergebnisse").where("z", ">", Date.now() - 3 * TAG).get()).docs) { const e = d.data();
    if (e.ausgefallen || T.tageZwischen(e.tag || tag(d.id), heute) > 14) continue;
    await einmal("ergebnis_" + d.id, () => true, "Ergebnis vom " + datumText(tag(d.id)), a.ergebnis.text); }
  // 4) Ein kommender Abend fällt aus
  if (an("ausfall")) for (const slot of Object.keys(termine.ausgefallen || {})) { if (!T.istTag(slot) || tag(slot) < heute) continue;
    await einmal("ausfall_" + slot, () => true, "Kegeln am " + datumText(tag(slot)) + " fällt aus", a.ausfall.text, T.ausgefallen(termine, slot)); }
  // 5) Eigene Mitteilungen des Kassierers. Eine kaputte hält die anderen nicht auf.
  for (const [id, n] of Object.entries(p.eigene || {})) try {
    const um = Number(n.uhr) || 0; if (!n.an || !n.text || stunde < um || `${heute}T${String(um).padStart(2, "0")}` < String(n.ab_ || "")) continue;
    for (const {k, slot} of T.eigeneFaellig(termine, n, heute)) { const m = `eigen_${id}_${k}`; if (gesendet[m]) continue;
      if (await sende(await eigeneEmpfaenger(n, slot, zusagen), String(n.titel || "Kegelkasse"), String(n.text).replace(/\{datum\}/g, datumText(slot ? tag(slot) : heute)), m)) await push.update(new FieldPath("gesendet", m), Date.now()); }
  } catch (e) { console.error(`Eigene Mitteilung ${id}: ${e.message}`); gestoert = true; }
}
// Wer bekommt eine eigene Mitteilung? Offene Beträge rechnet derselbe Rechenkern aus wie die App; geladen wird nur, wenn es gebraucht wird.
async function eigeneEmpfaenger(n, slot, zusagen) {
  if (n.wen === "alle") return () => true;
  if (n.wen === "namen") return x => Array.isArray(n.namen) && n.namen.includes(x.m);
  if (slot && ["offen", "ja", "nein"].includes(n.wen)) { const z = await zusagen(slot); return x => n.wen === "offen" ? !z[x.m] : n.wen === "ja" ? ["ja", "spaet"].includes(z[x.m]) : z[x.m] === "nein"; }
  if (n.wen !== "betrag") return () => false;                                   // unbekannt: lieber niemandem als allen
  const liste = async s => (await db.collection(s).get()).docs.map(d => Object.assign({}, d.data(), {id: d.id}));
  const [mitglieder, ergebnisse, buchungen, stamm] = await Promise.all([liste("mitglieder"), liste("ergebnisse"), liste("buchungen"), daten("verein/stamm")]);
  const D = {stamm, mitglieder, ergebnisse, buchungen: buchungen.map(R.normBuchung), kasseStart: null, heute}, ab = Number(n.ab) || 0;
  const offen = Object.fromEntries(mitglieder.map(m => [m.id, R.nochOffen(D, m).gesamt])); return x => offen[x.m] > 0 && offen[x.m] >= ab;
}
await lauf();
console.log(`${heute} ${stunde} Uhr – fertig.`);
if (gestoert) { console.error("Mindestens eine Mitteilung konnte nicht verschickt werden – neuer Versuch beim nächsten Lauf."); process.exitCode = 1; }
