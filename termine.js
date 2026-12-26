// Kegelabende („Plätze“) aus dem Rhythmus berechnen – gemeinsam genutzt von der App und vom Mitteilungs-Versand (GitHub).
// Ein Platz behält seinen Schlüssel (Datum laut Rhythmus), auch wenn der Abend verschoben wird.
export const STANDARD_TERMINE = {segmente: [{ab: "2026-01-02", tage: 28}], verschoben: {}, ausgefallen: {}};
export const schluessel = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const ausSchluessel = k => { const [y, m, d] = String(k).split("-").map(Number); return new Date(y, m - 1, d); };
export const plusTage = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
// echtes Datum? („2027-02-31“ und Unsinn fallen durch)
export const istTag = s => /^\d{4}-\d\d-\d\d$/.test(s || "") && schluessel(ausSchluessel(s)) === s;
export const tageZwischen = (a, b) => Math.round((ausSchluessel(b) - ausSchluessel(a)) / 864e5);

export function plaetze(t, heute) {
  const seg = (t && Array.isArray(t.segmente) ? t.segmente : STANDARD_TERMINE.segmente)
    .filter(s => s && istTag(s.ab)).slice().sort((a, b) => a.ab < b.ab ? -1 : 1);
  const ende = schluessel(plusTage(ausSchluessel(heute), 3 * 365)), r = [];
  seg.forEach((s, i) => {
    const bis = seg[i + 1] ? seg[i + 1].ab : ende, schritt = Math.min(365, Math.max(1, Math.floor(Number(s.tage)) || 28));
    for (let d = ausSchluessel(s.ab); schluessel(d) < bis && r.length < 2000; d = plusTage(d, schritt)) r.push(schluessel(d));
  });
  return r.length ? r : [STANDARD_TERMINE.segmente[0].ab];
}
export const tagVon = (t, slot) => { const v = ((t && t.verschoben) || {})[slot]; return istTag(v) ? v : slot; };
export const ausgefallen = (t, slot) => { const a = ((t && t.ausgefallen) || {})[slot]; return a == null ? null : String(a); };
export function naechsterAbend(t, heute) {
  const p = plaetze(t, heute);
  return p.find(s => tagVon(t, s) >= heute) || p[p.length - 1];
}
// Kommende Abende, die stattfinden – nur für die nächsten zwei kann man zu- und absagen
export const naechsteAbende = (t, heute, n = 2) => plaetze(t, heute).filter(s => tagVon(t, s) >= heute && ausgefallen(t, s) == null).slice(0, n);
// Start-Abend: der vom Datum her nächstliegende (letzter oder kommender, auch wenn ausgefallen); bei Gleichstand der kommende
export function naechstliegenderAbend(t, heute) {
  const abstand = s => { const n = tageZwischen(heute, tagVon(t, s)); return n >= 0 ? n : -n + 0.5; };
  return plaetze(t, heute).reduce((a, b) => abstand(b) < abstand(a) ? b : a);
}

/* ===== Eigene Mitteilungen des Kassierers – gleich für Vorschau (App) und Versand (GitHub) ===== */
export const VERSCHOBEN_TEXT = "Der Kegelabend vom {alt} findet am {datum} statt. Bitte neu zu- oder absagen.";
const letzterTag = tag => new Date(+tag.slice(0, 4), +tag.slice(5, 7), 0).getDate();
// Ist sie an diesem Tag dran? Liefert [{k: Merker, slot}] – leer, wenn nicht. „Am 31.“ heißt in kurzen Monaten: am letzten Tag.
export function eigeneFaellig(t, n, tag) {
  if (n.art === "einmal") return n.tag === tag ? [{k: tag}] : [];
  if (n.art === "monat") return +tag.slice(8) === Math.min(Math.max(1, Number(n.monatstag) || 1), letzterTag(tag)) ? [{k: tag}] : [];
  if (n.art !== "abend") return [];
  const ziel = schluessel(plusTage(ausSchluessel(tag), -(Number(n.tage) || 0)));                    // tage: −2 = zwei Tage vorher, 0 = am Kegeltag, 1 = am Tag danach
  return plaetze(t, tag).filter(s => tagVon(t, s) === ziel && ausgefallen(t, s) == null).map(slot => ({k: slot + "_" + ziel, slot}));
}
// Nächster Tag, an dem sie dran ist (höchstens ein gutes Jahr voraus), sonst null
export function eigeneNaechste(t, n, ab) {
  if (n.art === "einmal") return istTag(n.tag) && n.tag >= ab ? n.tag : null;
  for (let i = 0, d = ausSchluessel(ab); i < 400; i++, d = plusTage(d, 1)) if (eigeneFaellig(t, n, schluessel(d)).length) return schluessel(d);
  return null;
}
