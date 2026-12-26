// Datensicherung: lesbare Tabelle, Belege als ZIP, Sicherung wieder einspielen. Wird erst geladen, wenn es gebraucht wird.
import * as R from "./rechnen.js";
import {istTag} from "./termine.js";
const {rund, zahl, komma, kurz, datumText, istObjekt, WEG, TITEL} = R;
const ART = {zahlung: "Zahlung", gutschrift: "Gutschrift", uebertrag: "Übertrag Kegeln", monatsuebertrag: "Übertrag Monatsbeiträge", ausgabe: "Ausgabe", einnahme: "Einnahme", umbuchung: "Umbuchung", monat: "Monatsbeitrag"};
const alsCsv = zeilen => "\ufeff" + zeilen.map(z => z.map(v => String(v == null ? "" : v).replace(/[;\r\n]+/g, " ")).join(";")).join("\r\n");

// Lesbare Tabelle aller Daten (für Excel)
export function datenTabelle(D) {
  const z = v => komma(rund(v)), zeilen = [], abschnitt = (titel, kopf, daten) => zeilen.push([], ["### " + titel], kopf, ...daten), st = R.kassenstand(D);
  zeilen.push([`Kegelkasse Die Kegelbomber 2008 – Stand ${datumText(D.heute)}`]);
  abschnitt("Kassenstand heute", ["Kasse (bar) €", "Konto €"], [[z(st.bar), z(st.konto)]]);
  abschnitt("Offene Beträge je Mitglied", ["Name", "offen Kegeln €", "offen Monatsbeiträge €", "aktiv"],
    R.alleMitglieder(D).map(m => [m.name, z(R.auszug(D, m.id).stand), z(R.monatsOffen(D, m)), m.aktiv === false ? "passiv" : "aktiv"]));
  const abende = [];
  D.ergebnisse.map(e => ({e, tag: R.tagVonErgebnis(D, e)})).sort((a, b) => a.tag < b.tag ? -1 : 1).forEach(({e, tag}) => {
    const a = R.normAbend(e), r = R.abendRechnung(e), preise = R.grundlage(e).strafen, jahr = R.kegeljahr(D.stamm, tag).titel, bem = (e.ausgefallen ? "ausgefallen " : "") + a.bem;
    r.rows.forEach(x => abende.push([datumText(tag), jahr, x.name, x.gefehlt ? "gefehlt" : "da", TITEL[x.p.t], preise.map(s => s.name + " " + zahl(x.p.s[s.id])).join(" / "), x.p.n9, z(x.beitrag), z(x.strafen), z(x.spiel), x.gesamt, bem]));
    r.grows.forEach(x => abende.push([datumText(tag), jahr, x.name, "Gast", "", "", a.g[x.key].n9, 0, z(x.strafen), z(x.spiel), x.gesamt, bem]));
  });
  abschnitt("Kegelabende je Mitglied", ["Datum", "Kegeljahr", "Name", "Status", "Titel", "Strafen (Anzahl)", "Alle Neune", "Beitrag €", "Strafen €", "Spiel €", "Gesamt €", "Bemerkung"], abende);
  abschnitt("Buchungen", ["Datum", "Art", "Name", "Kategorie / Monat", "Weg", "Betrag €", "Notiz", "Beleg"], D.buchungen.slice().sort(R.aeltesteZuerst).map(x =>
    [datumText(x.datum), ART[x.art] || x.art, x.m ? R.nameVon(D, x.m) : "", x.kat || (x.monat ? R.monatText(x.monat) : ""),
      x.art === "umbuchung" ? (x.weg === "konto" ? "bar → Konto" : "Konto → bar") : ["gutschrift", "uebertrag", "monatsuebertrag"].includes(x.art) ? "" : WEG[x.weg], z(x.betrag), x.notiz, x.belege.length ? R.belegNr(x) || "ja" : ""]));
  abschnitt("Mitglieder", ["Name", "Status", "Rolle"], R.alleMitglieder(D).map(m => [m.name, m.aktiv === false ? "passiv" : "aktiv", m.kassierer ? "Kassierer" : m.kegelvater ? "Kegelvater" : ""]));
  return alsCsv(zeilen);
}

// Dateiname für einen Beleg, z. B. 2026-B03_Gutschrift_Philipp-K_Getränke_13.11.2026.jpg (ohne Sonderzeichen, auch für Windows).
// „_1“, „_2“ nur bei mehreren Fotos zu einer Buchung.
const sauber = t => String(t || "").normalize("NFC").replace(/[^0-9A-Za-zäöüÄÖÜß]+/g, "-").replace(/^-+|-+$/g, "");
export const belegName = (D, b, i) => !b ? `Beleg_${D.heute}_${i + 1}.jpg`
  : [R.belegNr(b) || "ohne-Nr-" + b.id, ART[b.art] || b.art, b.m ? kurz(R.nameVon(D, b.m)) : "", b.kat].map(sauber).concat(datumText(b.datum)).filter(Boolean).join("_") + (b.belege.length > 1 ? `_${i + 1}` : "") + ".jpg";
// Alle Belege als ZIP mit Liste. holen(id) liefert das Foto; was fehlt, wird gezählt und gemeldet.
export async function belegeZip(D, holen) {
  const dateien = [], liste = [["Beleg-Nr.", "Datei", "Datum", "Art", "Name", "Kategorie", "Betrag €", "Notiz"]]; let fehlt = 0;
  for (const x of D.buchungen.filter(b => b.belege.length).sort((a, b) => R.belegNr(a) && R.belegNr(b) ? (R.belegNr(a) < R.belegNr(b) ? -1 : 1) : R.aeltesteZuerst(a, b))) for (const [i, id] of x.belege.entries()) {
    const blob = await holen(id); if (!blob) { fehlt++; continue; }
    const name = belegName(D, x, i); dateien.push({name, blob});
    liste.push([R.belegNr(x), name, datumText(x.datum), R.buchungText(D, x), x.m ? R.nameVon(D, x.m) : "", x.kat, komma(x.betrag), x.notiz]);
  }
  const anzahl = dateien.length;
  return {anzahl, fehlt, zip: anzahl ? await zipBauen(dateien.concat([{name: "Belege-Liste.csv", blob: new Blob([alsCsv(liste)])}])) : null};
}
// ZIP-Datei ohne Kompression (Fotos sind schon komprimiert) – kleine eigene Umsetzung, keine fremde Bibliothek
function crc32(u) {
  const t = crc32.t || (crc32.t = Array.from({length: 256}, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; }));
  let r = 0xFFFFFFFF; for (let i = 0; i < u.length; i++) r = t[(r ^ u[i]) & 255] ^ (r >>> 8); return (r ^ 0xFFFFFFFF) >>> 0;
}
async function zipBauen(dateien) {
  const enc = new TextEncoder(), teile = [], zentral = []; let off = 0;
  for (const f of dateien) {
    const daten = new Uint8Array(await f.blob.arrayBuffer()), name = enc.encode(f.name), crc = crc32(daten);
    const k = new DataView(new ArrayBuffer(30)), z = new DataView(new ArrayBuffer(46));
    [[0, 0x04034b50, 4], [4, 20, 2], [6, 0x0800, 2], [12, 0x21, 2], [14, crc, 4], [18, daten.length, 4], [22, daten.length, 4], [26, name.length, 2]]
      .forEach(([o, v, n]) => n === 4 ? k.setUint32(o, v, true) : k.setUint16(o, v, true));
    [[0, 0x02014b50, 4], [4, 20, 2], [6, 20, 2], [8, 0x0800, 2], [14, 0x21, 2], [16, crc, 4], [20, daten.length, 4], [24, daten.length, 4], [28, name.length, 2], [42, off, 4]]
      .forEach(([o, v, n]) => n === 4 ? z.setUint32(o, v, true) : z.setUint16(o, v, true));
    teile.push(k, name, daten); zentral.push(z, name); off += 30 + name.length + daten.length;
  }
  const groesse = zentral.reduce((t, x) => t + x.byteLength, 0), ende = new DataView(new ArrayBuffer(22));
  ende.setUint32(0, 0x06054b50, true); ende.setUint16(8, dateien.length, true); ende.setUint16(10, dateien.length, true); ende.setUint32(12, groesse, true); ende.setUint32(16, off, true);
  return new Blob([...teile, ...zentral, ende], {type: "application/zip"});
}

// da = {mitglieder, buchungen, kasseStart}: was es jetzt gibt. Belegnummern überleben auch eine alte Sicherung, in der sie noch fehlten.
// Sicherung prüfen und in Schreibschritte übersetzen. Gleiche Id oder gleicher Name = gleiches Mitglied; Ids aus der Datei werden auf die vorhandenen umgeschrieben.
export function einspielSchritte(o, da) {
  const vorhandene = da.mitglieder, nummern = Object.fromEntries((da.buchungen || []).filter(b => b.belegNr).map(b => [b.id, b.belegNr]));
  const gut = l => (Array.isArray(l) ? l : []).filter(x => istObjekt(x) && /^[\w-]{1,80}$/.test(x.id || "")), ohneId = x => { const r = Object.assign({}, x); delete r.id; return r; };
  const neu = {}, um = id => neu[id] || id, umMap = m => Object.fromEntries(Object.entries(istObjekt(m) ? m : {}).map(([k, v]) => [um(k), v])), schritte = [];
  const mitglieder = gut(o.mitglieder).filter(m => m.name);
  mitglieder.forEach(m => { const da = vorhandene.find(x => x.id === m.id) || vorhandene.find(x => x.name === m.name); if (da) neu[m.id] = da.id; });
  if (istObjekt(o.stamm)) schritte.push(["set", "verein/stamm", o.stamm, true]);
  mitglieder.forEach(m => {
    if (!neu[m.id]) return schritte.push(["set", "mitglieder/" + m.id, Object.assign(ohneId(m), {kassierer: false, kegelvater: false}), false]);   // Rollen kommen nie aus einer Datei
    const stand = Object.fromEntries(["aktiv", "beitragAb", "pausen"].filter(k => m[k] != null).map(k => [k, m[k]]));
    if (Object.keys(stand).length) schritte.push(["set", "mitglieder/" + neu[m.id], stand, true]);
  });
  const umAbend = x => Object.assign({}, x, x.p ? {p: umMap(x.p)} : {}, Array.isArray(x.reihe) ? {reihe: x.reihe.map(um)} : {}, x.namen ? {namen: umMap(x.namen)} : {}, x.von ? {von: um(x.von)} : {},
    istObjekt(x.korrektur) ? {korrektur: umAbend(x.korrektur)} : {}, Array.isArray(x.sp) ? {sp: x.sp.map(g => Object.assign({}, g, {v: (g.v || []).map(um)}))} : {});
  const setze = (s, l, f, id = x => x.id) => l.forEach(x => schritte.push(["set", `${s}/${id(x)}`, f(ohneId(x)), false])), abend = l => gut(l).filter(x => istTag(x.id));
  setze("ergebnisse", abend(o.ergebnisse), umAbend); setze("abende", abend(o.abende), umAbend); setze("zusagen", abend(o.zusagen), umMap);
  setze("buchungen", gut(o.buchungen).filter(x => x.art && zahl(x.betrag) && istTag(x.datum)).map(x => !x.belegNr && nummern[x.id] ? Object.assign({belegNr: nummern[x.id]}, x) : x), x => Object.assign({}, x, x.m ? {m: um(x.m)} : {}, x.von ? {von: um(x.von)} : {}),
    x => String(x.id).replace(/^(ue_|mu_|mb_)([^_]+)/, (_, p, mid) => p + um(mid)));
  const hoch = Object.assign({}, da.kasseStart && da.kasseStart.belegZaehler);
  setze("kasse", gut(o.kassenbuch), x => { const r = istObjekt(x.bankNamen) ? Object.assign({}, x, {bankNamen: Object.fromEntries(Object.entries(x.bankNamen).map(([n, id]) => [n, um(id)]))}) : x;
    Object.entries(istObjekt(x.belegZaehler) ? x.belegZaehler : {}).forEach(([jahr, n]) => hoch[jahr] = Math.max(zahl(hoch[jahr]), zahl(n)));
    return Object.keys(hoch).length ? Object.assign({}, r, {belegZaehler: hoch}) : r; });
  // Einstellungen der Mitteilungen, ohne Versand-Merker
  if (istObjekt(o.push) && istObjekt(o.push.anlaesse)) schritte.push(["set", "verein/push", {an: !!o.push.an, anlaesse: o.push.anlaesse, eigene: Object.fromEntries(Object.entries(istObjekt(o.push.eigene) ? o.push.eigene : {}).filter(([, n]) => istObjekt(n))
    .map(([id, n]) => [id, Array.isArray(n.namen) ? Object.assign({}, n, {namen: n.namen.map(um)}) : n]))}, true]);
  return schritte;
}
