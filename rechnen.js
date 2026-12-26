// Rechenkern der Kegelkasse: alle Beträge entstehen hier. Reine Funktionen – kein Bildschirm, keine Datenbank –
// und dadurch einzeln prüfbar. „D“ ist immer der Datenstand: {stamm, mitglieder, ergebnisse, buchungen, kasseStart, heute}.
import * as T from "./termine.js";
const {schluessel, istTag} = T;

/* ===== Zahlen und Schreibweisen ===== */
export const istObjekt = o => !!o && typeof o === "object" && !Array.isArray(o);
export const zahl = v => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
export const ganz = v => Math.max(0, Math.floor(zahl(v)));
export const rund = n => Math.round(n * 100) / 100 + 0;                       // + 0: nie „-0“
const summe = (l, f) => rund(l.reduce((t, x) => t + f(x), 0));
export const letztes = l => l && l.length ? l[l.length - 1] : null;
export const komma = v => String(v).replace(".", ",");
export const eur = n => rund(n).toLocaleString("de-DE", {minimumFractionDigits: 2, maximumFractionDigits: 2}) + " €";
export const euro = n => Number.isInteger(rund(n)) ? rund(n).toLocaleString("de-DE") + " €" : eur(n);
export const datumText = k => k.slice(8, 10) + "." + k.slice(5, 7) + "." + k.slice(0, 4);
export const kurzDatum = k => k.slice(8, 10) + "." + k.slice(5, 7) + "." + k.slice(2, 4);
const MONATE = ["Jan", "Feb", "Mär", "Apr", "Mai", "Jun", "Jul", "Aug", "Sep", "Okt", "Nov", "Dez"];
export const monatName = ym => MONATE[+ym.slice(5, 7) - 1] || "?";
export const monatText = ym => monatName(ym) + " " + ym.slice(2, 4);
export const istMonat = s => /^\d{4}-(0[1-9]|1[0-2])$/.test(s || "");
export const monatPlus = (ym, n) => schluessel(new Date(+ym.slice(0, 4), +ym.slice(5, 7) - 1 + n, 1)).slice(0, 7);
export const kurz = n => { const t = String(n).trim().split(/\s+/); return t.length > 1 ? t[0] + " " + letztes(t)[0] + "." : String(n); };

// Eingetippten Betrag lesen. Versteht „4.582,29“, „1.500“, „12,5“, „12.50“, „5,-“, „10 €“ – alles Unklare wird abgelehnt (null), nie geraten.
export function betrag(text, min = -Infinity) {
  let t = String(text == null ? "" : text).replace(/€|EUR|\s/gi, "").replace(/^[−–]/, "-").replace(/,[-–]+$/, "");
  if (/^-?[1-9]\d{0,2}(\.\d{3})+(,\d{0,2})?$/.test(t)) t = t.replace(/\./g, "");         // Tausenderpunkte
  t = t.replace(",", ".");
  if (!/^-?(\d+(\.\d{0,2})?|\.\d{1,2})$/.test(t)) return null;
  const v = rund(Number(t));
  return v >= min && Math.abs(v) < 1e6 ? v : null;
}

/* ===== Stammdaten ===== */
export const GAESTE = ["g0", "g1", "g2", "g3", "g4"];                          // höchstens 5 Gäste
export const TITEL = ["", "Kegelkönig", "Arschkönig"];
export const WEG = {bar: "bar", konto: "Überweisung"};
export const STANDARD = {
  beitrag: 5, alleNeune: 1,
  strafen: [{id: "s1", name: "Pumpe", betrag: 0.5}, {id: "s2", name: "Klingelband", betrag: 1}, {id: "s3", name: "Kegeln vergessen", betrag: 1}],
  termine: T.STANDARD_TERMINE
};
const normStrafen = l => (Array.isArray(l) ? l : []).filter(s => istObjekt(s) && s.id).map(s => ({id: String(s.id), name: String(s.name || s.id), betrag: Math.max(0, rund(zahl(s.betrag)))}));
export const strafen = stamm => normStrafen(stamm && Array.isArray(stamm.strafen) ? stamm.strafen : STANDARD.strafen);
export const preis = (stamm, feld) => Math.max(0, rund(stamm && stamm[feld] != null ? zahl(stamm[feld]) : STANDARD[feld]));
export const kassenStart = stamm => stamm && istTag(stamm.kassenStart) ? stamm.kassenStart : "2026-11-13";
export const alleMitglieder = D => D.mitglieder.slice().sort((a, b) => zahl(a.nr) - zahl(b.nr) || String(a.name).localeCompare(String(b.name)));
export const aktive = D => alleMitglieder(D).filter(m => m.aktiv !== false);
export const nameVon = (D, id) => { const m = D.mitglieder.find(x => x.id === id); return m ? String(m.name) : "?"; };

/* ===== Kegelabend ===== */
const zaehler = o => { const r = {}; if (istObjekt(o)) Object.keys(o).forEach(k => { const n = ganz(o[k]); if (n) r[k] = n; }); return r; };
const normWerte = x => ({s: zaehler(x.s), n9: ganz(x.n9), sx: Math.max(0, rund(zahl(x.sx)))});
export const LEER = {st: -1, t: 0, s: {}, n9: 0, sx: 0};
// Rechengrundlage eines Abends, wie sie im Ergebnis eingefroren ist: wer zählt mit, welche Preise galten
export function grundlage(e) {
  if (!istObjekt(e) || !Array.isArray(e.reihe)) return null;
  const namen = istObjekt(e.namen) ? e.namen : {};
  return {beitrag: Math.max(0, zahl(e.beitrag)), alleNeune: Math.max(0, zahl(e.alleNeune)), strafen: normStrafen(e.strafen),
    mitglieder: [...new Set(e.reihe.map(String))].map(id => ({id, name: String(namen[id] || "?")})), zusagen: {}, ausgefallen: !!e.ausgefallen,
    tag: istTag(e.tag) ? e.tag : "", quelle: String(e.quelle || "")};
}
export function normAbend(a) {
  a = istObjekt(a) ? a : {};
  const p = {}, g = {};
  if (istObjekt(a.p)) Object.keys(a.p).forEach(id => { const x = a.p[id];
    if (istObjekt(x)) p[id] = Object.assign({st: x.st === 1 ? 1 : x.st === 0 ? 0 : -1, t: x.t === 1 || x.t === 2 ? x.t : 0}, normWerte(x)); });
  GAESTE.forEach(k => { const x = istObjekt(a.g) && istObjekt(a.g[k]) ? a.g[k] : {};
    g[k] = Object.assign({name: String(x.name || "").trim().slice(0, 40), an: !!x.an}, normWerte(x)); });
  const sp = (Array.isArray(a.sp) ? a.sp : []).filter(istObjekt).map(x => ({
    max: Math.min(20, Math.max(0.25, zahl(x.max) || 3)), ende: !!x.ende, v: (Array.isArray(x.v) ? x.v : []).map(String)}));
  return {p, g, sp, bem: String(a.bem || ""), status: a.status === "abgeschlossen" ? "abgeschlossen" : "offen", korrektur: grundlage(a.korrektur)};
}
// Änderung („Patch“) auf einen Stand anwenden – genau wie der Server: Objekte mischen, __inc zählt weiter, __del entfernt, alles andere ersetzt
export function anwenden(alt, patch) {
  const r = istObjekt(alt) ? Object.assign({}, alt) : {};
  Object.keys(patch).forEach(k => { const v = patch[k];
    if (istObjekt(v) && v.__del) delete r[k];
    else if (istObjekt(v) && v.__inc != null) r[k] = zahl(r[k]) + v.__inc;
    else r[k] = istObjekt(v) ? anwenden(r[k], v) : v; });
  return r;
}
export const einsatz = k => (k + 1) * 0.25;
export const spielVorbei = g => g.ende || g.v.length >= Math.round(g.max * 4);
export const laufendesSpiel = a => { const g = letztes(a.sp); return g && !spielVorbei(g) ? g : null; };
export const gefehltBei = (a, conf, id) => { const st = (a.p[id] || LEER).st; return st === 1 || (st !== 0 && conf.zusagen[id] === "nein"); };
export const hatEintraege = (a, id) => { const o = a.p[id] || a.g[id]; return !!o && (Object.keys(o.s).length > 0 || o.n9 > 0 || o.sx > 0) || a.sp.some(g => g.v.includes(id)); };
// Laufender Abend: aktive Mitglieder, dazu jeder, der schon Einträge hat (falls ihn jemand mitten im Abend auf „passiv“ stellt)
export function grundlageHeute(D, a, zusagen, ausgefallen) {
  if (a && a.korrektur) return a.korrektur;                                    // zum Korrigieren geöffnet: Preise und Mitglieder von damals
  return {beitrag: preis(D.stamm, "beitrag"), alleNeune: preis(D.stamm, "alleNeune"), strafen: strafen(D.stamm),
    mitglieder: alleMitglieder(D).filter(m => m.aktiv !== false || (a && ((a.p[m.id] || LEER).st === 0 || hatEintraege(a, m.id)))).map(m => ({id: m.id, name: String(m.name)})),
    zusagen: zusagen || {}, ausgefallen: !!ausgefallen, tag: "", quelle: ""};
}
// Abrechnung: Beitrag (Kegelkönig frei) + Strafen + Alle-Neune-Umlage + 0,25-€-Spiel, je Person auf ganze Euro aufgerundet.
// Wer fehlt, zahlt Beitrag + höchste Strafe des Abends. Gäste zahlen weder Beitrag noch Umlage. Ausgefallen: nur Beitrag.
export function rechne(a, conf) {
  if (conf.ausgefallen) {
    const rows = conf.mitglieder.map(m => ({id: m.id, name: m.name, p: LEER, gefehlt: false, beitrag: conf.beitrag, strafen: 0, spiel: 0, gesamt: Math.ceil(rund(conf.beitrag))}));
    return {rows, grows: [], alle: rows, hoechste: 0, summe: summe(rows, r => r.gesamt), koenig: "–", arsch: "–"};
  }
  const verspielt = {};
  a.sp.forEach(g => g.v.forEach((id, k) => verspielt[id] = rund((verspielt[id] || 0) + einsatz(k))));
  const strafSumme = o => summe(conf.strafen, x => zahl(o.s[x.id]) * x.betrag), spiel = (o, id) => rund((verspielt[id] || 0) + o.sx);
  const gaeste = GAESTE.map((k, i) => Object.assign({}, a.g[k], {key: k, name: a.g[k].name || "Gast " + (i + 1), da: !!a.g[k].name || hatEintraege(a, k)})).filter(g => g.da);
  const leute = conf.mitglieder.map(m => ({m, p: a.p[m.id] || LEER, gefehlt: gefehltBei(a, conf, m.id)})), da = leute.filter(x => !x.gefehlt);
  const neune = da.reduce((t, x) => t + x.p.n9, 0) + gaeste.reduce((t, g) => t + g.n9, 0);
  const mitTitel = t => da.find(x => x.p.t === t), koenig = mitTitel(1), arsch = mitTitel(2);
  const rows = leute.map(x => ({id: x.m.id, name: x.m.name, p: x.p, gefehlt: x.gefehlt, beitrag: x === koenig ? 0 : conf.beitrag,
    spiel: x.gefehlt ? 0 : spiel(x.p, x.m.id), strafen: x.gefehlt ? 0 : rund(strafSumme(x.p) + conf.alleNeune * (neune - x.p.n9))}));
  const hoechste = rund(Math.max(0, ...rows.filter(r => !r.gefehlt).map(r => r.strafen + r.spiel)));
  rows.forEach(r => { if (r.gefehlt) r.strafen = hoechste; r.gesamt = Math.ceil(rund(r.beitrag + r.strafen + r.spiel)); });
  const grows = gaeste.map(g => { const s = strafSumme(g), sp = spiel(g, g.key);
    return {name: g.name + " (Gast)", key: g.key, beitrag: 0, strafen: s, spiel: sp, gesamt: Math.ceil(rund(s + sp))}; });
  const alle = rows.concat(grows);
  return {rows, grows, alle, hoechste, summe: summe(alle, r => r.gesamt), koenig: koenig ? koenig.m.name : "–", arsch: arsch ? arsch.m.name : "–"};
}
// Ergebnis zum Speichern: eingefrorener Stand mit Mitgliedern und Preisen
export function ergebnisDaten(a, conf, {tag, z, von}) {
  const p = {}, g = {}, namen = {};
  const werte = x => Object.assign({s: x.s, n9: x.n9}, x.sx ? {sx: x.sx} : {});
  conf.mitglieder.forEach(m => { const x = a.p[m.id] || LEER, gefehlt = gefehltBei(a, conf, m.id); namen[m.id] = m.name;
    p[m.id] = Object.assign({st: gefehlt ? 1 : 0, t: gefehlt ? 0 : x.t}, werte(x)); });
  GAESTE.forEach(k => { const x = a.g[k]; if (x.name || hatEintraege(a, k)) g[k] = Object.assign({name: x.name, an: true}, werte(x)); });
  return Object.assign({p, g, sp: a.sp, bem: a.bem, reihe: conf.mitglieder.map(m => m.id), namen, strafen: conf.strafen, beitrag: conf.beitrag, alleNeune: conf.alleNeune,
    ausgefallen: !!conf.ausgefallen, tag: conf.tag || tag, z, von}, conf.quelle ? {quelle: conf.quelle} : {});
}
// Abgeschlossenen Abend zum Korrigieren öffnen: der laufende Abend bekommt alle Einträge und die Preise von damals
export function zumKorrigieren(e) {
  const a = normAbend(e);
  return {status: "offen", p: a.p, g: a.g, sp: a.sp, bem: a.bem,
    korrektur: Object.assign({reihe: e.reihe, namen: e.namen || {}, strafen: e.strafen || [], beitrag: zahl(e.beitrag), alleNeune: zahl(e.alleNeune), tag: e.tag || ""}, e.quelle ? {quelle: e.quelle} : {})};
}
const abendMemo = new WeakMap();
export function abendRechnung(e) { let r = abendMemo.get(e); if (!r) { r = rechne(normAbend(e), grundlage(e) || grundlage({reihe: []})); abendMemo.set(e, r); } return r; }
export const tagVonErgebnis = (D, e) => istTag(e.tag) ? e.tag : T.tagVon(D.stamm && D.stamm.termine, e.id);
// Abende in einem Zeitraum (von < Tag <= bis). Was in der Zukunft liegt, zählt erst ab seinem Tag – auch ein vorab eingetragener Ausfall.
export const abendeZwischen = (D, von, bis) => D.ergebnisse.map(e => ({e, tag: tagVonErgebnis(D, e)})).filter(x => x.tag > von && x.tag <= bis && x.tag <= D.heute)
  .sort((a, b) => a.tag < b.tag ? -1 : a.tag > b.tag ? 1 : 0);

/* ===== Buchungen und Kassenstand ===== */
export const normBuchung = b => ({id: String(b.id), art: String(b.art || ""), betrag: rund(zahl(b.betrag)), datum: istTag(b.datum) ? b.datum : "2000-01-01", m: b.m ? String(b.m) : "",
  weg: b.weg === "konto" ? "konto" : "bar", kat: String(b.kat || ""), notiz: String(b.notiz || ""), bank: String(b.bank || ""), bankTag: istTag(b.bankTag) ? b.bankTag : "", monat: istMonat(b.monat) ? b.monat : "",
  ab: istMonat(b.ab) ? b.ab : "", z: zahl(b.z), belege: Array.isArray(b.belege) ? b.belege.map(String).slice(0, 30) : [], belegNr: /^\d{4}-B\d{2,5}$/.test(b.belegNr || "") ? b.belegNr : ""});
export const neuesteZuerst = (a, b) => a.datum < b.datum ? 1 : a.datum > b.datum ? -1 : b.z - a.z || (a.id < b.id ? 1 : -1);
export const aeltesteZuerst = (a, b) => -neuesteZuerst(a, b);
const REIN = ["zahlung", "einnahme", "monat"];
// Wirkung einer Buchung auf Kasse oder Konto (+/−). Gutschriften und Überträge bewegen kein Geld.
export const wirkung = (b, weg) => b.art === "umbuchung" ? (b.weg === weg ? b.betrag : -b.betrag) : b.weg !== weg ? 0 : REIN.includes(b.art) ? b.betrag : b.art === "ausgabe" ? -b.betrag : 0;
export const aufsKonto = b => wirkung(b, "konto");
// Kassenstand: Anfangsbestände am Stichtag + alle Buchungen danach
export function kassenstand(D, bis = D.heute) {
  const s = {bar: zahl(D.kasseStart && D.kasseStart.bar), konto: zahl(D.kasseStart && D.kasseStart.konto)}, start = kassenStart(D.stamm);
  D.buchungen.forEach(b => { if (b.datum > start && b.datum <= bis && b.datum <= D.heute) { s.bar += wirkung(b, "bar"); s.konto += wirkung(b, "konto"); } });
  return {bar: rund(s.bar), konto: rund(s.konto)};
}
// Verlauf eines Mitglieds fürs Kegeln (bar): Abende (+), Zahlungen und Gutschriften (−), Übertrag zum Stichtag
export function auszug(D, mid) {
  const z = [];
  abendeZwischen(D, kassenStart(D.stamm), D.heute).forEach(({e, tag}) => {
    const x = abendRechnung(e).rows.find(y => y.id === mid); if (!x) return;
    const detail = e.ausgefallen ? "ausgefallen, nur Beitrag" : x.gefehlt ? "gefehlt: Beitrag + höchste Strafe"
      : [x.beitrag ? "Beitrag " + komma(x.beitrag) : "Kegelkönig", x.strafen ? "Strafen " + komma(x.strafen) : "", x.spiel ? "Spiel " + komma(x.spiel) : ""].filter(Boolean).join(", ");
    z.push({datum: tag, sort: 1, text: "Kegelabend", detail, betrag: x.gesamt});
  });
  D.buchungen.filter(b => b.m === mid && ["zahlung", "gutschrift", "uebertrag"].includes(b.art) && b.datum <= D.heute).forEach(b => z.push({datum: b.datum, sort: b.art === "uebertrag" ? 0 : 2, b,
    text: b.art === "zahlung" ? "bezahlt, " + WEG[b.weg] : b.art === "gutschrift" ? "Gutschrift" + (b.kat ? ", " + b.kat : "") : "Übertrag zum Jahresabschluss",
    detail: b.notiz, betrag: b.art === "uebertrag" ? b.betrag : -b.betrag}));
  z.sort((a, b) => a.datum < b.datum ? -1 : a.datum > b.datum ? 1 : a.sort - b.sort || zahl(a.b && a.b.z) - zahl(b.b && b.b.z));
  let stand = 0; z.forEach(x => { stand = rund(stand + x.betrag); x.stand = stand; });
  return {zeilen: z.reverse(), stand};
}
export const buchungText = (D, b) => b.art === "umbuchung" ? (b.weg === "konto" ? "Bargeld aufs Konto" : "Bargeld vom Konto")
  : b.art === "gutschrift" ? `Gutschrift ${kurz(nameVon(D, b.m))}` + (b.kat ? ", " + b.kat : "")
  : b.art === "monat" ? `Monatsbeitrag ${kurz(nameVon(D, b.m))}` + (b.monat ? " für " + monatText(b.monat) : "")
  : b.art === "zahlung" ? `Zahlung ${kurz(nameVon(D, b.m))}` : b.art === "uebertrag" || b.art === "monatsuebertrag" ? `Übertrag ${kurz(nameVon(D, b.m))}`
  : b.kat || (b.art === "einnahme" ? "Einnahme" : "Ausgabe");

/* ===== Kegeljahre: enden mit dem Jahresabschluss (Generalversammlung) ===== */
const STANDARD_ABSCHLUESSE = ["2025-12-05", "2026-11-13"];
export const abschluesse = stamm => [...new Set((stamm && Array.isArray(stamm.abschluesse) ? stamm.abschluesse : STANDARD_ABSCHLUESSE).filter(istTag))].sort();
export function kegeljahr(stamm, tag) {                                        // ein Abend gehört zum Jahr, das an oder nach ihm endet
  const a = abschluesse(stamm), i = a.findIndex(x => tag <= x);
  if (i < 0) return {key: "~" + (letztes(a) || ""), titel: `Laufendes Kegeljahr${a.length ? " seit " + datumText(letztes(a)) : ""}`};
  return {key: a[i], titel: `Kegeljahr ${i ? datumText(a[i - 1]) + " – " : "bis "}${datumText(a[i])}`};
}
export function jahrGrenzen(stamm, key) {
  const a = abschluesse(stamm), i = a.indexOf(key);
  return key.startsWith("~") ? {von: letztes(a) || "0000-00-00", bis: "9999-12-31"} : {von: i > 0 ? a[i - 1] : "0000-00-00", bis: key};
}
// Liste nach Kegeljahr gruppieren, neuestes zuerst: [[key, titel, liste], …]
export function nachKegeljahr(stamm, l) {
  const g = {}, rang = k => k.startsWith("~") ? "9" : k;
  l.forEach(b => { const j = kegeljahr(stamm, b.datum); (g[j.key] = g[j.key] || [j.key, j.titel, []])[2].push(b); });
  return Object.values(g).sort((a, b) => rang(a[0]) < rang(b[0]) ? 1 : -1);
}
// Belegnummern: 2026-B01, 2026-B02 … je Kalenderjahr des Buchungsdatums. Einmal vergeben, bleibt die Nummer an der Buchung.
export const belegNr = b => b.belegNr && b.belegNr.slice(0, 4) === b.datum.slice(0, 4) ? b.belegNr : "";
// Welche Buchungen mit Foto brauchen noch eine Nummer? (neu, Datum in ein anderes Jahr geändert oder doppelt vergeben – dann behält sie die ältere)
export function ohneBelegNr(buchungen) {
  const vergeben = new Set(), r = [];
  buchungen.slice().sort((a, b) => a.z - b.z || (a.id < b.id ? -1 : 1)).forEach(b => { const n = belegNr(b);
    if (n && !vergeben.has(n)) vergeben.add(n); else if (b.belege.length) r.push(b); });
  return r.sort(aeltesteZuerst);
}
// Neue Nummern: {vergeben: {Buchung: Nummer}, zaehler}. Der Zähler merkt sich je Jahr die höchste – Nummern gelöschter Belege kommen nie wieder.
export function belegNummern(buchungen, zaehler) {
  const hoch = {}, vergeben = {}, offen = ohneBelegNr(buchungen), merke = (j, n) => { hoch[j] = Math.max(hoch[j] || 0, n); };
  Object.entries(istObjekt(zaehler) ? zaehler : {}).forEach(([j, n]) => merke(j, ganz(n)));
  buchungen.forEach(b => { if (b.belegNr) merke(b.belegNr.slice(0, 4), +b.belegNr.slice(6)); });
  offen.forEach(b => { const j = b.datum.slice(0, 4); merke(j, (hoch[j] || 0) + 1); vergeben[b.id] = `${j}-B${String(hoch[j]).padStart(2, "0")}`; });
  return {vergeben, zaehler: hoch};
}

/* ===== Monatsbeiträge (Überweisung aufs Konto) ===== */
// Beitragsstufen: der Grundbetrag gilt von Anfang an, jede weitere Stufe erst ab ihrem Monat – nie rückwirkend
export const beitragsStufen = stamm => [{ab: "", betrag: stamm && stamm.monatsbeitrag != null ? Math.max(0, rund(zahl(stamm.monatsbeitrag))) : 20}]
  .concat((stamm && Array.isArray(stamm.monatsbeitraege) ? stamm.monatsbeitraege : []).filter(s => istObjekt(s) && istMonat(s.ab))
    .map(s => ({ab: s.ab, betrag: Math.max(0, rund(zahl(s.betrag)))})).sort((a, b) => a.ab < b.ab ? -1 : 1));
export const beitragIm = (stamm, ym) => letztes(beitragsStufen(stamm).filter(s => s.ab <= ym)).betrag;
export const mitMonatsbeitrag = stamm => beitragsStufen(stamm).some(s => s.betrag > 0);
const pausen = m => (Array.isArray(m.pausen) ? m.pausen : []).filter(p => istObjekt(p) && istMonat(p.von)).map(p => ({von: p.von, bis: istMonat(p.bis) ? p.bis : ""}));
export const offenePause = m => pausen(m).find(p => !p.bis);
export const zahltIm = (m, ym) => (!istMonat(m.beitragAb) || ym >= m.beitragAb) && !pausen(m).some(p => ym >= p.von && (!p.bis || ym <= p.bis));
// aktiv ↔ passiv: Der Beitrag läuft bis zum laufenden Monat und beginnt wieder im Monat nach der Rückkehr
export function mitgliedUmstellen(D, m, aktiv) {
  const monat = D.heute.slice(0, 7), l = pausen(m), o = l.find(p => !p.bis);
  if (!aktiv) return {aktiv, pausen: o ? l : l.concat([{von: monatPlus(monat, 1), bis: ""}])};
  if (o) o.bis = monat;
  else { const offen = monatsKonto(D, m.id).plaetze.find(p => !p.vor && p.bez < p.soll); if (offen) l.push({von: offen.k, bis: monat}); }   // früher ohne Pause auf passiv gestellt
  return {aktiv, pausen: l.filter(p => !p.bis || p.von <= p.bis)};             // im selben Monat hin und her: keine Pause
}
// Monate eines Kegeljahres. Laufendes Jahr: mindestens 12 Monate, bei später Versammlung auch mehr.
export function monatsListe(D, key) {
  const a = abschluesse(D.stamm), start = kassenStart(D.stamm), jetzt = D.heute.slice(0, 7), l = [];
  if (!key || key.startsWith("~")) { const s = letztes(a) || start, ab = (s > start ? s : start).slice(0, 7);
    for (let i = 1, ym = monatPlus(ab, 1); i <= 12 || (ym <= jetzt && i < 240); ym = monatPlus(ab, ++i)) l.push(ym); return l; }
  const i = a.indexOf(key), vor = i > 0 ? a[i - 1] : "", ab = (vor > start ? vor : start).slice(0, 7);
  for (let ym = monatPlus(ab, 1); ym <= key.slice(0, 7) && l.length < 240; ym = monatPlus(ym, 1)) l.push(ym);
  return l;
}
// Fällig ist jeder Monat nach dem Kassenbuch-Start, dazu ein Übertrag zum Stichtag. Eine Zahlung füllt zuerst den gewählten Monat, der Rest den ältesten offenen.
export function monatsKonto(D, mid) {
  const m = D.mitglieder.find(x => x.id === mid) || {}, start = kassenStart(D.stamm), jetzt = D.heute.slice(0, 7);
  const eigene = D.buchungen.filter(b => b.m === mid && b.art === "monat" && b.datum <= D.heute).sort(aeltesteZuerst);
  const ueB = D.buchungen.filter(b => b.m === mid && b.art === "monatsuebertrag"), ue = summe(ueB, b => b.betrag), ab = (ueB.find(b => b.ab) || {}).ab;
  const liste = monatsListe(D), erster = liste[0], ende = [jetzt, letztes(liste)].concat(eigene.map(b => b.monat)).sort().pop();
  // Übertrag am Stichtag: mit „offen seit“ in einzelne Monate aufteilen, sonst ein Platz „alt“
  const vorher = [];
  if (ab && ue > 0) for (let ym = ab; ym <= start.slice(0, 7) && vorher.length < 240; ym = monatPlus(ym, 1)) vorher.push({k: ym, soll: beitragIm(D.stamm, ym), bez: 0, d: [], vor: true});
  const plaetze = vorher.length && summe(vorher, p => p.soll) === ue ? vorher : [{k: "alt", soll: Math.max(0, ue), bez: 0, d: [], vor: true}];
  for (let ym = monatPlus(start.slice(0, 7), 1), i = 0; ym <= ende && i < 600; ym = monatPlus(ym, 1), i++) plaetze.push({k: ym, soll: zahltIm(m, ym) ? beitragIm(D.stamm, ym) : 0, bez: 0, d: []});
  const fuelle = (p, rest, datum) => { const x = Math.min(rest, rund(p.soll - p.bez)); if (!(x > 0)) return rest; p.bez = rund(p.bez + x); p.d.push({datum, v: x}); return rund(rest - x); };
  let guthaben = Math.max(0, -ue);
  if (guthaben) for (const p of plaetze) { if (guthaben <= 0) break; guthaben = fuelle(p, guthaben, start); }        // Guthaben am Stichtag gilt als schon bezahlt
  eigene.forEach(b => { let rest = b.betrag; const ziel = b.monat && plaetze.find(p => p.k === b.monat);
    if (ziel) rest = fuelle(ziel, rest, b.datum);
    for (const p of plaetze) { if (rest <= 0) break; rest = fuelle(p, rest, b.datum); }
    guthaben = rund(guthaben + Math.max(0, rest)); });
  const faellig = plaetze.filter(p => p.vor || p.k <= jetzt), nach = {}; plaetze.forEach(p => nach[p.k] = p);
  const alt = plaetze.filter(p => p.vor || p.k < erster);                      // fürs Raster: alles vor dem laufenden Kegeljahr als „alt“
  nach.alt = {k: "alt", soll: summe(alt, p => p.soll), bez: summe(alt, p => p.bez), d: alt.flatMap(p => p.d)};
  return {nach, plaetze, erster, faellig: summe(faellig, p => p.soll), offen: summe(faellig, p => p.soll - p.bez), bezahlt: rund(summe(eigene, b => b.betrag) + Math.max(0, -ue)), eigene, guthaben};
}
// Offene Monatsbeiträge eines Mitglieds. Passive ohne erfasste Pause (vor Version 19 umgestellt) schulden nichts.
export const monatsOffen = (D, m) => !mitMonatsbeitrag(D.stamm) || (m.aktiv === false && !offenePause(m)) ? 0 : monatsKonto(D, m.id).offen;

// Alles, was ein Mitglied noch zahlen muss – wie ganz oben in „Mein Stand“. Ein Guthaben zählt nur gegen das Bargeld, nie gegen den Monatsbeitrag.
export function nochOffen(D, m) {
  const bar = auszug(D, m.id).stand, konto = monatsOffen(D, m);
  return {bar, konto, gesamt: rund(Math.max(0, bar) + konto)};
}

/* ===== Auflösung und Selbstkontrolle ===== */
// Vermögen = Kasse + Konto + was Mitglieder schulden − Guthaben. Jedes aktive Mitglied bekommt gleich viel, abzüglich der eigenen offenen Beträge.
export function aufloesung(D) {
  const st = kassenstand(D), geld = rund(st.bar + st.konto), alle = alleMitglieder(D).map(m => ({m, offen: rund(auszug(D, m.id).stand + monatsOffen(D, m))}));
  const leute = alle.filter(x => x.m.aktiv !== false); if (!leute.length) return null;
  const vermoegen = rund(geld + summe(alle, x => x.offen));
  return {geld, vermoegen, anteil: rund(vermoegen / leute.length), leute};
}
// Was passt nicht zusammen? Leere Liste = alles in Ordnung.
export function auffaelliges(D) {
  const start = kassenStart(D.stamm), r = [], text = b => `${kurzDatum(b.datum)} ${buchungText(D, b)}, ${euro(b.betrag)}`, termine = (D.stamm && D.stamm.termine) || T.STANDARD_TERMINE;
  const da = new Set(D.ergebnisse.map(e => e.id));
  T.plaetze(termine, D.heute).forEach(s => { const t = T.tagVon(termine, s);
    if (t > start && t < D.heute && !da.has(s)) r.push(`Der Kegelabend vom ${datumText(t)} ist ${T.ausgefallen(termine, s) == null ? "noch nicht abgeschlossen" : "ausgefallen, aber der Beitrag fehlt"} – dafür wurde noch nichts berechnet.`); });
  D.buchungen.forEach(b => {
    if (/uebertrag$/.test(b.art)) return;
    if (!(b.betrag > 0)) r.push(`Buchung ohne gültigen Betrag: ${text(b)}`);
    if (b.datum <= start) { if (wirkung(b, "bar") || aufsKonto(b)) r.push(`Buchung am oder vor dem Stichtag zählt nicht zum Kassenstand: ${text(b)}`); }
    else if (b.datum > D.heute) r.push(`Buchung in der Zukunft zählt erst ab ihrem Datum: ${text(b)}`);
    if (["zahlung", "gutschrift", "monat"].includes(b.art) && !D.mitglieder.some(m => m.id === b.m)) r.push(`Buchung ohne bekanntes Mitglied: ${text(b)}`);
  });
  return r;
}
