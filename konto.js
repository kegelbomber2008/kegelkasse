// Kontoauszug (CSV) einlesen – läuft nur auf dem Gerät. Übernommen werden nur Datum, Name, Verwendungszweck, Betrag und Saldo;
// alle anderen Spalten (z. B. Kontonummern) werden verworfen und nie gespeichert. Wird erst geladen, wenn es gebraucht wird.
import {aufsKonto, rund} from "./rechnen.js";
import {istTag, tageZwischen} from "./termine.js";

// CSV in Zeilen zerlegen: Trennzeichen ; , oder Tab, Felder in "…" erlaubt
export function leseCsv(text) {
  text = String(text || "").replace(/^\ufeff/, "").replace(/\r\n?/g, "\n");
  const erste = text.split("\n").find(z => z.trim()) || "";
  const trenn = [";", "\t", ","].map(t => [t, erste.split(t).length]).sort((a, b) => b[1] - a[1])[0][0];
  const zeilen = []; let feld = "", zeile = [], inQ = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQ) { if (c === '"') { if (text[i + 1] === '"') { feld += '"'; i++; } else inQ = false; } else feld += c; }
    else if (c === '"') inQ = true;
    else if (c === trenn) { zeile.push(feld); feld = ""; }
    else if (c === "\n") { zeile.push(feld); zeilen.push(zeile); zeile = []; feld = ""; }
    else feld += c;
  }
  if (feld || zeile.length) { zeile.push(feld); zeilen.push(zeile); }
  const voll = zeilen.filter(z => z.some(f => f.trim()));
  return {kopf: (voll[0] || []).map(f => f.trim()), zeilen: voll.slice(1)};
}

// Spalten an den Überschriften erkennen (Reihenfolge egal). -1 = nicht gefunden.
const MUSTER = {
  datum: [/^buchungstag$/i, /buchungsdatum/i, /^datum$/i, /buchungstag/i, /valuta/i, /datum/i],
  name: [/zahlungsbeteiligter/i, /beg(ue|ü)nstigter|auftraggeber|empf(ae|ä)nger|zahlungspflichtiger/i, /^name/i, /name/i],
  zweck: [/verwendungszweck/i, /zweck|betreff|buchungsinfo|beschreibung/i],
  betrag: [/^betrag/i, /betrag|umsatz/i],
  saldo: [/saldo|kontostand/i],
  text: [/buchungstext|umsatzart|vorgang/i]
};
export function spaltenErkennen(kopf) {
  const r = {};
  Object.keys(MUSTER).forEach(k => {
    r[k] = -1;
    for (const m of MUSTER[k]) { const i = kopf.findIndex((h, j) => m.test(h) && !Object.values(r).includes(j)); if (i >= 0) { r[k] = i; break; } }
  });
  return r;
}
export const PFLICHT = ["datum", "name", "betrag"];

// Betrag aus der Bankdatei: „1.234,56“, „1,234.56“, „-20“. Unklares wird abgelehnt (null), nie geraten.
export function zahlAus(s) {
  let t = String(s || "").replace(/[€\s]|EUR/gi, "").replace(/^[−–]/, "-").replace(/^\+/, "");
  if (/^-?\d{1,3}(\.\d{3})*(,\d{1,2})?$/.test(t) || /^-?\d+,\d{1,2}$/.test(t)) t = t.replace(/\./g, "").replace(",", ".");
  else if (/^-?\d{1,3}(,\d{3})+(\.\d{1,2})?$/.test(t)) t = t.replace(/,/g, "");
  return /^-?\d+(\.\d{1,2})?$/.test(t) ? rund(Number(t)) : null;
}
export function datumAus(s) {
  const t = String(s || "").trim(), m = /^(\d{1,2})\.(\d{1,2})\.(\d{2}|\d{4})$/.exec(t), i = /^(\d{4}-\d{2}-\d{2})/.exec(t);
  const k = m ? `${m[3].length === 2 ? "20" + m[3] : m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}` : i ? i[1] : "";
  return istTag(k) ? k : "";
}
// Kontonummern, BIC und lange Ziffernfolgen aus Texten entfernen
export const bereinigen = s => String(s || "")
  .replace(/\b[A-Z]{2}\d{2}(?:\s?[A-Z0-9]{4}){3,7}(?:\s?[A-Z0-9]{1,4})?\b/g, "…")
  .replace(/\b[A-Z]{6}[A-Z0-9]{2}(?:[A-Z0-9]{3})?\b(?=\s|$)/g, m => /\d/.test(m) ? "…" : m)
  .replace(/\d{10,}/g, "…").replace(/\s+/g, " ").trim().slice(0, 140);

// Fingerabdruck einer Kontobewegung: gleich bei jedem erneuten Einlesen derselben Buchung
export function fingerabdruck(z) {
  const t = [z.datum, z.betrag.toFixed(2), normName(z.name), z.saldo == null ? "" : z.saldo.toFixed(2), normName(z.zweck).slice(0, 40)].join("|");
  let h1 = 0x811c9dc5, h2 = 5381;
  for (let i = 0; i < t.length; i++) { const c = t.charCodeAt(i); h1 = Math.imul(h1 ^ c, 16777619) >>> 0; h2 = (Math.imul(h2, 33) + c) >>> 0; }
  return h1.toString(36) + h2.toString(36);
}
export const normName = s => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

// Bank-Name einem Mitglied zuordnen: gemerkte Zuordnung, sonst Vorname + Anfangsbuchstabe des Nachnamens („Niklas H.“ ↔ „Niklas Heiermann“)
export function mitgliedFinden(name, mitglieder, aliase) {
  const n = normName(name); if (!n) return "";
  if (aliase && aliase[n]) return aliase[n];
  const woerter = n.split(" ");
  const passt = mitglieder.filter(m => {
    const t = normName(m.name).split(" "), vor = t[0], init = (t[t.length - 1] || "")[0];
    if (!vor || !woerter.includes(vor)) return false;
    return t.length < 2 || woerter.some(w => w !== vor && w[0] === init);
  });
  return passt.length === 1 ? passt[0].id : "";
}

// Zeilen einlesen. „unlesbar“ = Zeilen ohne gültiges Datum oder gültigen Betrag – die werden angezeigt, nie still übergangen.
export function zeilenAus(csv, sp) {
  let unlesbar = 0;
  const zeilen = csv.zeilen.map(f => ({datum: datumAus(f[sp.datum]), name: bereinigen(f[sp.name]), zweck: sp.zweck >= 0 ? bereinigen(f[sp.zweck]) : "",
    betrag: zahlAus(f[sp.betrag]), saldo: sp.saldo >= 0 ? zahlAus(f[sp.saldo]) : null, text: sp.text >= 0 ? bereinigen(f[sp.text]) : ""}))
    .filter(z => { const gut = z.datum && z.betrag != null; if (!gut) unlesbar++; return gut && z.betrag !== 0; });
  return {zeilen, unlesbar};
}
export function artVorschlag(z, mid, monatsbeitrag) {
  if (!mid || z.betrag < 0) return z.betrag > 0 ? "einnahme" : "ausgabe";
  const dauer = /dauerauftrag/i.test(z.text), straf = /straf|offen/i.test(z.zweck);
  if (monatsbeitrag && !straf && (dauer || /monat|beitrag/i.test(z.zweck)) && Math.round(z.betrag * 100) % Math.round(monatsbeitrag * 100) === 0) return "monat";
  return monatsbeitrag && !straf && z.betrag === monatsbeitrag ? "monat" : "zahlung";
}
// Mit den vorhandenen Buchungen abgleichen: Jede Buchung kann nur zu einer Zeile gehören, nichts wird doppelt angelegt.
//   vor/kuenftig = zählt (noch) nicht · da = schon eingelesen · verknuepfen = schon von Hand eingetragen · neu
export function abgleichen(zeilen, {buchungen, start, heute, mitglieder, aliase, beitrag}) {
  const oft = {}, vergeben = new Set(), abstand = (a, b) => Math.abs(tageZwischen(a, b));
  const l = zeilen.map(z => { const f = fingerabdruck(z), n = oft[f] = (oft[f] || 0) + 1;     // völlig gleiche Zeilen bekommen eine laufende Nummer
    const mid = mitgliedFinden(z.name, mitglieder, aliase);
    return Object.assign({}, z, {fp: n > 1 ? f + "-" + n : f, mid, alias: normName(z.name), kat: "Sonstiges", art: artVorschlag(z, mid, beitrag),
      status: z.datum <= start ? "vor" : z.datum > heute ? "kuenftig" : ""}); });
  // 1. genau diese Zeile ist schon eingelesen
  l.filter(x => !x.status).forEach(x => { const b = buchungen.find(y => !vergeben.has(y.id) && (y.bank === x.fp || y.id === "bk_" + x.fp)); if (b) { vergeben.add(b.id); x.status = "da"; } });
  // 2. gleicher Betrag, gleiches Mitglied: am selben Banktag aus einer anderen Bankdatei eingelesen – oder bis 3 Tage daneben von Hand eingetragen
  const passt = (y, x) => y.bankTag ? y.bankTag === x.datum : abstand(y.datum, x.datum) <= 3;
  l.filter(x => !x.status).forEach(x => {
    const b = buchungen.filter(y => !vergeben.has(y.id) && aufsKonto(y) === x.betrag && passt(y, x) && (!x.mid || !y.m || y.m === x.mid))
      .sort((a, c) => !!a.bank - !!c.bank || abstand(a.datum, x.datum) - abstand(c.datum, x.datum))[0];
    if (!b) { x.status = "neu"; return; }
    vergeben.add(b.id); x.status = "verknuepfen"; x.ziel = b.id; });
  return l;
}
// Neuester Saldo der Datei. Die Reihenfolge (neueste oben oder unten) ergibt sich aus den Beträgen dazwischen.
export function letzterSaldo(zeilen) {
  const l = zeilen.filter(z => z.saldo != null); if (!l.length) return null;
  let ab = 0, auf = 0;
  for (let i = 1; i < l.length; i++) { if (rund(l[i].saldo + l[i - 1].betrag) === l[i - 1].saldo) ab++; if (rund(l[i - 1].saldo + l[i].betrag) === l[i].saldo) auf++; }
  const neuestes = l.reduce((t, z) => z.datum > t ? z.datum : t, ""), tag = l.filter(z => z.datum === neuestes), z = auf > ab ? tag[tag.length - 1] : tag[0];
  return {datum: z.datum, saldo: z.saldo};
}
