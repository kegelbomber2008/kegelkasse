// Kassenbericht zum Ausdrucken bzw. „Als PDF speichern“. Seite 1 im bisherigen Layout, ab Seite 2 die Übersicht für die Kassenprüfer.
// Wird erst geladen, wenn jemand den Bericht öffnet (spart Daten). Die Zeilen auf Seite 1 lassen sich vor dem Drucken ändern.
import * as R from "./rechnen.js";
const {rund, eur, euro, komma, kurz, datumText, kurzDatum: tag, aufsKonto, wirkung} = R;
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const summe = l => rund(l.reduce((t, x) => t + x.betrag, 0));

// Alle Zahlen für den Kassenbericht eines Kegeljahres (Seite 1 wie bisher, Seite 2 als Übersicht für die Kassenprüfer)
export function berichtDaten(D, key) {
  const g = R.jahrGrenzen(D.stamm, key), laufend = key.startsWith("~"), start = R.kassenStart(D.stamm);
  const von = g.von > start ? g.von : start, bis = laufend || key > D.heute ? D.heute : key, drin = d => d > von && d <= bis;
  const bl = D.buchungen.filter(b => drin(b.datum)).sort(R.aeltesteZuerst);
  const alt = R.kassenstand(D, von), neu = R.kassenstand(D, bis);
  const nach = (l, f) => { const r = {}; l.forEach(b => { const k = f(b); (r[k] = r[k] || []).push(b); }); return r; };
  const art = (a, w) => bl.filter(b => b.art === a && (!w || b.weg === w));
  const aufBar = art("ausgabe", "bar"), gut = bl.filter(b => b.art === "gutschrift" && b.kat !== "Erlass"), erl = bl.filter(b => b.art === "gutschrift" && b.kat === "Erlass");
  const zeilenNachKat = (l, zusatz = "") => Object.entries(nach(l, b => b.kat || "Sonstiges")).map(([k, x]) => ({text: x.length > 1 ? `${k} (${x.length}×)${zusatz}` : (x[0].notiz ? `${k}: ${x[0].notiz}` : k) + zusatz, betrag: summe(x)}));
  const aus = zeilenNachKat(aufBar).concat(zeilenNachKat(gut, ", verrechnet"));
  const barEin = summe(art("zahlung", "bar")) + summe(art("einnahme", "bar"));
  const ein = [{text: `Grundbetrag (${komma(R.preis(D.stamm, "beitrag"))}€) + Strafen + Sonstiges`, betrag: rund(barEin)}].concat(gut.length ? [{text: "Verrechnete Auslagen (Gutschriften)", betrag: summe(gut)}] : []);
  const einz = summe(bl.filter(b => b.art === "umbuchung" && b.weg === "konto")), abh = summe(bl.filter(b => b.art === "umbuchung" && b.weg === "bar"));
  const monat = art("monat"), zk = art("zahlung", "konto");
  const spar = [].concat(monat.length ? [{text: `Dauerauftrag ${komma(R.beitragIm(D.stamm, bis.slice(0, 7)))}€ (${monat.length} Zahlungen)`, vz: "+", betrag: summe(monat)}] : [],
    zk.length ? [{text: `Strafen per Überweisung (${zk.length} Zahlungen)`, vz: "+", betrag: summe(zk)}] : [],
    art("einnahme", "konto").map(b => ({text: b.notiz || b.kat || "Einnahme", vz: "+", betrag: b.betrag})),
    art("ausgabe", "konto").map(b => ({text: b.notiz || b.kat || "Ausgabe", vz: "-", betrag: b.betrag})),
    einz ? [{text: "Einzahlung aus der Barkasse", vz: "+", betrag: einz}] : [], abh ? [{text: "Abhebung für die Barkasse", vz: "-", betrag: abh}] : []);
  const umb = [].concat(einz ? [{text: "Einzahlung aufs Sparbuch", vz: "-", betrag: einz}] : [], abh ? [{text: "Abhebung vom Sparbuch", vz: "+", betrag: abh}] : []);
  // Seite 2
  const name = b => b.m ? kurz(R.nameVon(D, b.m)) : "";
  const nr = b => b.belege.length ? ` (Beleg ${R.belegNr(b) || "ohne Nr."})` : "";
  const konto = bl.filter(b => aufsKonto(b)).map(b => ({datum: b.datum, wer: name(b) || b.kat, text: R.buchungText(D, b).replace(/^(Zahlung|Monatsbeitrag) [^ ]+ [^ ]+/, "$1") + (b.notiz ? ": " + b.notiz : "") + nr(b), betrag: aufsKonto(b)}));
  const barL = bl.filter(b => wirkung(b, "bar")).map(b => ({datum: b.datum, wer: name(b) || b.kat, text: R.buchungText(D, b).replace(/^Zahlung [^ ]+ [^ ]+/, "Zahlung") + (b.notiz ? ": " + b.notiz : "") + nr(b), betrag: wirkung(b, "bar")}));
  const gutL = gut.concat(erl).map(b => ({datum: b.datum, wer: name(b), text: (b.kat || "") + (b.notiz ? ": " + b.notiz : ""), beleg: b.belege.length ? (R.belegNr(b) || "ohne Nr.") + (b.belege.length > 1 ? " (" + b.belege.length + ")" : "") : "–", betrag: b.betrag}));
  const abende = R.abendeZwischen(D, von, bis).map(({e, tag: am}) => {
    const r = R.abendRechnung(e); return {datum: am, hinweis: e.ausgefallen ? "ausgefallen" : `${r.rows.filter(x => !x.gefehlt).length} da, ${r.rows.filter(x => x.gefehlt).length} gefehlt${r.grows.length ? ", " + r.grows.length + " Gäste" : ""}`,
      beitraege: rund(r.rows.reduce((t, x) => t + x.beitrag, 0)), faellig: r.rows.reduce((t, x) => t + x.gesamt, 0), gaeste: r.grows.reduce((t, x) => t + x.gesamt, 0)}; });
  const offen = R.alleMitglieder(D).map(m => { const z = R.auszug(D, m.id).zeilen, vor = rund(z.filter(x => x.datum <= von || x.b && x.b.art === "uebertrag").reduce((t, x) => t + x.betrag, 0));
    const im = z.filter(x => drin(x.datum) && !(x.b && x.b.art === "uebertrag")), abend = rund(im.filter(x => !x.b).reduce((t, x) => t + x.betrag, 0)), bez = rund(-im.filter(x => x.b).reduce((t, x) => t + x.betrag, 0));
    return {name: kurz(m.name), vor, abend, bez, offen: rund(vor + abend - bez), passiv: m.aktiv === false}; }).filter(x => !x.passiv || x.vor || x.abend || x.bez || x.offen);
  const ml = R.monatsListe(D, laufend ? undefined : key).filter(ym => ym <= bis.slice(0, 7));
  const monate = {monate: ml, zeilen: R.alleMitglieder(D).map(m => ({m, k: R.monatsKonto(D, m.id)})).filter(x => x.m.aktiv !== false || x.k.eigene.some(b => drin(b.datum))).map(({m, k}) => { const alt = k.nach.alt;
    return {name: kurz(m.name), alt: laufend && alt.soll ? (alt.bez >= alt.soll ? "✓" : euro(alt.soll - alt.bez)) : "",
      zellen: ml.map(ym => { const p = k.nach[ym]; if (!p || !p.soll) return "–"; return p.bez >= p.soll ? p.d.map(x => datumText(x.datum).slice(0, 6)).join(" ") : p.bez > 0 ? komma(p.bez) + " €" : "offen"; }),
      offen: rund(ml.reduce((t, ym) => { const p = k.nach[ym]; return t + (p ? p.soll - p.bez : 0); }, 0) + (laufend ? alt.soll - alt.bez : 0))}; })};
  const kas = D.mitglieder.find(m => m.kassierer);
  return {verein: "„KC die Kegelbomber 2008 n.e.V.“", titel: "Kassenbericht " + bis.slice(0, 4) + (laufend ? " (Zwischenstand)" : ""), von: datumText(von), bis: datumText(bis),
    kassenfuehrer: kas ? kas.name : "", erstellt: datumText(D.heute),
    aus, ein, barAlt: alt.bar, barNeu: neu.bar, umb, sparAlt: alt.konto, spar, sparNeu: neu.konto,
    konto, bar: barL, gut: gutL, abende, offen, monate, zahlen: jahresZahlen(D, g.von, bis)};
}
// Kegeljahr in Zahlen: Statistik je Mitglied, Abende kompakt, Bestwerte (bei Gleichstand alle)
export function jahresZahlen(D, von, bis) {
  const ev = R.abendeZwischen(D, von, bis);
  const strafNamen = {}, pers = {}, abende = [], name = r => { const m = D.mitglieder.find(x => x.id === r.id); return kurz(m ? m.name : r.name); };
  const p = r => pers[r.id] = pers[r.id] || {id: r.id, name: name(r), abende: 0, da: 0, cnt: {}, n9: 0, spiel: 0, strafen: 0, zahlen: 0, koenig: 0, arsch: 0, teuer: 0};
  ev.forEach(({e, tag: am}) => {
    const r = R.abendRechnung(e);
    R.grundlage(e).strafen.forEach(x => strafNamen[x.id] = x.name);
    if (e.ausgefallen) { abende.push({datum: am, ausgefallen: true, summe: r.summe}); r.rows.forEach(x => { p(x).zahlen += x.gesamt; }); return; }
    const da = r.rows.filter(x => !x.gefehlt);
    abende.push({datum: am, da: da.length, von: r.rows.length, gaeste: r.grows.length, koenig: r.koenig === "–" ? "–" : kurz(r.koenig), arsch: r.arsch === "–" ? "–" : kurz(r.arsch), summe: r.summe});
    r.rows.forEach(x => { const q = p(x); q.abende++; q.zahlen += x.gesamt;
      if (x.gefehlt) return;
      q.da++; Object.keys(x.p.s).forEach(id => q.cnt[id] = (q.cnt[id] || 0) + x.p.s[id]); q.n9 += x.p.n9;
      q.spiel = rund(q.spiel + x.spiel); q.strafen = rund(q.strafen + x.strafen); q.teuer = Math.max(q.teuer, x.gesamt);
      if (x.p.t === 1) q.koenig++; if (x.p.t === 2) q.arsch++; });
  });
  const leute = Object.values(pers).sort((a, b) => b.da - a.da || a.name.localeCompare(b.name, "de"));
  const spalten = Object.keys(strafNamen).filter(id => leute.some(q => q.cnt[id] > 0)).map(id => ({id, name: strafNamen[id]}));
  const best = [], gezaehlt = abende.filter(x => !x.ausgefallen).length;
  const sieger = (titel, wert, einheit) => { const l = leute.filter(q => q.abende), max = Math.max(0, ...l.map(wert)); if (!(max > 0)) return;
    const w = l.filter(q => wert(q) === max);
    best.push({titel, wer: w.length === l.length && l.length > 3 ? "alle Mitglieder" : w.map(q => q.name).join(", "), wert: einheit(max)}); };
  const mal = n => n + " Mal";
  sieger(`Fleißigste${leute.filter(q => q.da === Math.max(...leute.map(x => x.da))).length > 1 ? " Besucher" : "r Besucher"}`, q => q.da, n => `${n} von ${gezaehlt} Abenden`);
  spalten.forEach(st => sieger("Meiste " + st.name, q => q.cnt[st.id] || 0, n => mal(n)));
  sieger("Meiste Alle Neune", q => q.n9, n => mal(n));
  sieger("Am häufigsten Kegelkönig", q => q.koenig, n => mal(n));
  sieger("Am häufigsten Arschkönig", q => q.arsch, n => mal(n));
  const echte = abende.filter(x => !x.ausgefallen), hoch = Math.max(0, ...echte.map(x => x.summe));
  if (hoch > 0) best.push({titel: "Höchste Summe an einem Abend", wer: echte.filter(x => x.summe === hoch).map(x => datumText(x.datum)).join(", "), wert: euro(hoch)});
  return {spalten, leute, abende, best};
}

const STIL = `
@font-face{font-family:"KK Titel";src:url("archivo-black.woff2") format("woff2");font-display:swap}
#bericht{position:fixed;inset:0;z-index:30;background:#6b746d;display:flex;flex-direction:column;color:#000}
#bericht .rolle{flex:1;min-height:0;overflow:auto;-webkit-overflow-scrolling:touch}#bericht .blaetter{zoom:var(--z,1);width:max-content;min-width:100%;padding:0 8px;box-sizing:border-box}
#bericht .bleiste{flex:none;display:flex;gap:5px;flex-wrap:wrap;justify-content:center;padding:calc(env(safe-area-inset-top,0px) + 8px) 8px 8px;background:#141a16}
#bericht .bleiste button{background:#3ec95a;color:#06200d;font-weight:700;font-size:14px;padding:0 9px;min-height:44px;border-radius:12px}
#bericht .bleiste button.zu{background:#e2eae4;color:#121a14}
#bericht .bleiste p{flex-basis:100%;margin:0;text-align:center;color:#c9d4cb;font-size:13px}
#bericht .seite{display:flex;flex-direction:column;width:210mm;min-height:297mm;margin:12px auto;background:#fff;padding:20mm 20mm 16mm 24mm;position:relative;box-shadow:0 2px 12px rgba(0,0,0,.4);
  font-family:Calibri,Carlito,"Liberation Sans",Arial,sans-serif;font-size:10.5pt;line-height:1.3;-webkit-user-select:text;user-select:text}
#bericht .t1{font-family:"KK Titel","Arial Black",sans-serif;font-size:22pt;text-align:center;text-decoration:underline;text-underline-offset:3px;margin:4mm 0 0}
#bericht .t2{font-family:"KK Titel","Arial Black",sans-serif;font-size:15pt;text-align:center;margin:1.5mm 0 7mm}
#bericht .kopf{font-family:Arial,"Liberation Sans",sans-serif;font-size:12pt;margin:0 0 9mm 16mm}
#bericht h2{font-family:"KK Titel","Arial Black",sans-serif;font-size:14pt;font-weight:normal;margin:7mm 0 2.5mm;display:block;color:#000}
#bericht table{width:100%;border-collapse:collapse}
#bericht .z td{padding:.5mm 0;vertical-align:bottom}
#bericht .z td.vz{width:8mm;text-align:center}#bericht .z td.b{width:26mm;text-align:right;white-space:nowrap}
#bericht td.ul{border-bottom:1px solid #000}#bericht tr.s td.b{border-top:2px solid #000;padding-top:1.5mm}#bericht tr.luft td{padding-top:4mm}
#bericht .gesamt{font-family:Arial,"Liberation Sans",sans-serif}
#bericht [contenteditable]{outline:1px dashed #9bb8a1;outline-offset:1px}
#bericht .unter{margin:auto 0 8mm;padding-top:16mm;display:flex;justify-content:center;gap:22mm;break-inside:avoid;font-family:Arial,sans-serif;font-size:10pt}
#bericht .unter div{border-top:2px solid #000;padding-top:1.5mm;width:28mm;text-align:center;white-space:nowrap}
#bericht .fuss{position:absolute;bottom:8mm;left:24mm;right:20mm;display:flex;justify-content:space-between;font-family:Arial,sans-serif;font-size:7.5pt;color:#666}
#bericht .seite.lang{display:block}
#bericht .s2 h1{font-family:"KK Titel","Arial Black",sans-serif;font-size:15pt;font-weight:normal;margin:0 0 1mm}
#bericht .s2 .k2{font-family:Arial,sans-serif;font-size:10pt;margin:0 0 2mm}
#bericht .s2 h2{font-size:11pt;margin:4.5mm 0 1.2mm}
#bericht .tl{font-size:9pt}#bericht .tl th{text-align:left;border-bottom:1.5px solid #000;padding:.8mm 1.2mm;white-space:nowrap}
#bericht .tl td{padding:.5mm 1.2mm;border-bottom:.5px solid #bbb;vertical-align:top}#bericht .tl .r{text-align:right;white-space:nowrap}
#bericht .tl tfoot td{border-top:1.5px solid #000;border-bottom:0;font-weight:bold}#bericht .tl td:first-child{white-space:nowrap}
#bericht .mon{font-size:7.5pt}#bericht .mon td,#bericht .mon th{text-align:center;padding:.5mm .4mm}#bericht .mon td:first-child,#bericht .mon th:first-child{text-align:left}
#bericht .leer{font-size:9pt;color:#555;margin:0}
#bericht .stat{font-size:8.5pt}#bericht .stat th,#bericht .stat td{padding:.6mm .9mm}#bericht .stat th.d{writing-mode:vertical-rl;transform:rotate(180deg);text-align:left;vertical-align:bottom;white-space:nowrap;padding:1mm .4mm;font-weight:600}
#bericht .stat td.c{text-align:center}#bericht .stat td.n{color:#bbb}#bericht tr.aus td{color:#888;font-style:italic}
#bericht .zusammen{break-inside:avoid;page-break-inside:avoid}#bericht .best{border:1.5px solid #000;border-radius:2mm;padding:2mm 3mm;margin-top:3mm;font-size:9.5pt}#bericht .best p{margin:.6mm 0}#bericht .best b{display:inline-block;min-width:62mm}
@media print{
  @page{size:A4;margin:12mm 0}
  body>*:not(#bericht){display:none!important}
  body{background:#fff;padding:0}
  #bericht{position:static;display:block;background:#fff}
  #bericht .rolle{overflow:visible}#bericht .blaetter{zoom:1!important;padding:0;width:auto}
  #bericht .bleiste{display:none}
  #bericht .seite{margin:0;box-shadow:none;break-after:page;min-height:271mm;padding-top:8mm;padding-bottom:14mm}
  #bericht .seite.lang{display:block;min-height:0}
  #bericht .seite:last-child{break-after:auto}
  #bericht [contenteditable]{outline:0}
}`;

// eine Zeile auf Seite 1: Text (änderbar), Vorzeichen, Betrag
const zeile = (text, betrag, vz = "", cls = "", aendern = true) =>
  `<tr class="${cls}"><td${aendern ? " contenteditable" : ""}>${esc(text)}</td><td class="vz">${vz}</td><td class="b${/ul/.test(cls) ? " ul" : ""}">${eur(betrag)}</td></tr>`;

function seite1(d) {
  const aus = summe(d.aus), ein = summe(d.ein);
  return `<section class="seite">
  <p class="t1">${esc(d.verein)}</p><p class="t2" contenteditable>${esc(d.titel)}</p>
  <p class="kopf">Kassenbericht über dem Zeitraum vom ${d.von} – ${d.bis}<br>Kassenführer: <span contenteditable>${esc(d.kassenfuehrer)}</span></p>
  <h2>Ausgaben:</h2><table class="z">${d.aus.length ? d.aus.map(x => zeile(x.text, x.betrag)).join("") : zeile("keine", 0)}
    <tr class="s luft"><td></td><td class="vz"></td><td class="b">${eur(aus)}</td></tr></table>
  <h2>Einnahmen:</h2><table class="z">${d.ein.map(x => zeile(x.text, x.betrag)).join("")}
    <tr class="s luft"><td></td><td class="vz"></td><td class="b">${eur(ein)}</td></tr></table>
  <h2>Sparbuch:</h2><table class="z">${zeile("alter Bestand " + d.von, d.sparAlt, "", "ul", false)}
    ${d.spar.map((x, i) => zeile(x.text, x.betrag, x.vz, i === d.spar.length - 1 ? "ul" : "")).join("")}
    ${zeile("Bestand " + d.bis, d.sparNeu, "", "", false)}</table>
  <h2>Gesamt:</h2><table class="z gesamt">${zeile("Kassenbestand Bargeld " + d.von, d.barAlt, "", "ul", false)}
    <tr class="luft"><td>Ausgaben</td><td class="vz">-</td><td class="b">${eur(aus)}</td></tr>
    <tr><td>Einnahmen</td><td class="vz">+</td><td class="b">${eur(ein)}</td></tr>
    ${d.umb.map(x => `<tr><td>${esc(x.text)}</td><td class="vz">${x.vz}</td><td class="b">${eur(x.betrag)}</td></tr>`).join("")}
    <tr class="s luft"><td>Kassenbestand Bargeld ${d.bis}</td><td class="vz"></td><td class="b">${eur(d.barNeu)}</td></tr></table>
  <div class="unter"><div>Kassenführer</div><div>Kassenprüfer</div><div>Kassenprüfer</div></div>
  <div class="fuss"><span>Erstellt mit der Kegelkasse mobil am ${d.erstellt}</span><span>Seite 1</span></div></section>`;
}

const liste = (titel, kopf, zeilen, fuss = "") => `<h2>${titel}</h2>` + (zeilen.length
  ? `<table class="tl"><thead><tr>${kopf.map(k => `<th class="${/Betrag|€|offen|bezahlt|Übertrag|Abende|Fällig|Beitr/.test(k) ? "r" : ""}">${k}</th>`).join("")}</tr></thead><tbody>${zeilen.join("")}</tbody>${fuss}</table>`
  : `<p class="leer">Keine Einträge im Zeitraum.</p>`);
const vz = n => (n < 0 ? "− " : "+ ") + eur(Math.abs(n));

function seite2(d) {
  const m = d.monate;
  return `<section class="seite s2 lang">
  <h1>Übersicht zum ${esc(d.titel)}</h1><p class="k2">Zeitraum ${d.von} – ${d.bis} · Grundlage für die Kassenprüfung</p>
  ${liste("Kontobewegungen (Sparbuch) nach Datum", ["Datum", "Von / an", "Art", "Betrag"],
    d.konto.map(x => `<tr><td>${tag(x.datum)}</td><td>${esc(x.wer)}</td><td>${esc(x.text)}</td><td class="r">${vz(x.betrag)}</td></tr>`),
    d.konto.length ? `<tfoot><tr><td colspan="3">Summe</td><td class="r">${vz(summe(d.konto))}</td></tr></tfoot>` : "")}
  ${liste("Bargeld (Kasse) nach Datum", ["Datum", "Von / an", "Art", "Betrag"],
    d.bar.map(x => `<tr><td>${tag(x.datum)}</td><td>${esc(x.wer)}</td><td>${esc(x.text)}</td><td class="r">${vz(x.betrag)}</td></tr>`),
    d.bar.length ? `<tfoot><tr><td colspan="3">Summe</td><td class="r">${vz(summe(d.bar))}</td></tr></tfoot>` : "")}
  ${liste("Gutschriften und Erlasse (verrechnet mit offenen Beträgen)", ["Datum", "Mitglied", "Grund", "Beleg", "Betrag"],
    d.gut.map(x => `<tr><td>${tag(x.datum)}</td><td>${esc(x.wer)}</td><td>${esc(x.text)}</td><td>${esc(x.beleg)}</td><td class="r">${eur(x.betrag)}</td></tr>`))}
  ${liste("Kegelabende", ["Datum", "Hinweis", "Beiträge", "Fällig Mitglieder", "Gäste bar"],
    d.abende.map(x => `<tr><td>${tag(x.datum)}</td><td>${esc(x.hinweis)}</td><td class="r">${eur(x.beitraege)}</td><td class="r">${eur(x.faellig)}</td><td class="r">${x.gaeste ? eur(x.gaeste) : "–"}</td></tr>`),
    d.abende.length ? `<tfoot><tr><td colspan="3">Summe</td><td class="r">${eur(summe(d.abende.map(x => ({betrag: x.faellig}))))}</td><td class="r">${eur(summe(d.abende.map(x => ({betrag: x.gaeste}))))}</td></tr></tfoot>` : "")}
  ${liste("Offene Beträge Kegeln (bar) je Mitglied", ["Mitglied", "Übertrag", "Abende", "bezahlt*", "offen"],
    d.offen.map(x => `<tr><td>${esc(x.name)}${x.passiv ? " (passiv)" : ""}</td><td class="r">${eur(x.vor)}</td><td class="r">${eur(x.abend)}</td><td class="r">${eur(x.bez)}</td><td class="r"><b>${eur(x.offen)}</b></td></tr>`),
    `<tfoot><tr><td>Summe</td>${["vor", "abend", "bez", "offen"].map(k => `<td class="r">${eur(summe(d.offen.map(x => ({betrag: x[k]}))))}</td>`).join("")}</tr></tfoot>`)}
  <p class="leer">* bezahlt oder gutgeschrieben. Minus = Guthaben.</p>
  ${m.monate.length ? `<h2>Monatsbeiträge (Konto) – Eingangsdatum je Monat</h2><table class="tl mon"><thead><tr><th>Mitglied</th>${m.zeilen.some(z => z.alt) ? "<th>alt</th>" : ""}
    ${m.monate.map(ym => `<th>${["Jan", "Feb", "Mär", "Apr", "Mai", "Jun", "Jul", "Aug", "Sep", "Okt", "Nov", "Dez"][+ym.slice(5) - 1]} ${ym.slice(2, 4)}</th>`).join("")}<th class="r">offen</th></tr></thead><tbody>
    ${m.zeilen.map(z => `<tr><td>${esc(z.name)}</td>${m.zeilen.some(y => y.alt) ? `<td>${esc(z.alt || "–")}</td>` : ""}${z.zellen.map(c => `<td>${esc(c)}</td>`).join("")}<td class="r">${z.offen ? eur(z.offen) : "–"}</td></tr>`).join("")}</tbody></table>` : ""}
  <div class="fuss"><span>Belegfotos liegen mit gleicher Nummer (z. B. ${d.bis.slice(6)}-B01) in der ZIP-Datei der Datensicherung.</span><span>Seite 2</span></div></section>`;
}

// Kegeljahr in Zahlen – nur zur Information
function seite3(d) {
  const z = d.zahlen; if (!z || !z.abende.length) return "";
  const sp = z.spalten, n = v => v ? `<td class="c">${v}</td>` : `<td class="c n">·</td>`;
  const sum = f => z.leute.reduce((t, q) => t + f(q), 0);
  const kopf = ["Dabei", "Gefehlt"].concat(sp.map(x => x.name), ["Alle 9", "Kegel­könig", "Arsch­könig"]);
  const statistik = `<h2>Statistik je Mitglied</h2><table class="tl stat"><thead><tr><th>Mitglied</th>${kopf.map(k => `<th class="d">${esc(k)}</th>`).join("")}<th class="r">Spiel</th><th class="r">Strafen*</th><th class="r">Gesamt**</th></tr></thead><tbody>
    ${z.leute.map(q => `<tr><td>${esc(q.name)}</td>${n(q.da)}${n(q.abende - q.da)}${sp.map(x => n(q.cnt[x.id] || 0)).join("")}${n(q.n9)}${n(q.koenig)}${n(q.arsch)}
      <td class="r">${q.spiel ? eur(q.spiel) : "–"}</td><td class="r">${eur(q.strafen)}</td><td class="r">${eur(q.zahlen)}</td></tr>`).join("")}</tbody>
    <tfoot><tr><td>Verein</td>${n(sum(q => q.da))}${n(sum(q => q.abende - q.da))}${sp.map(x => n(sum(q => q.cnt[x.id] || 0))).join("")}${n(sum(q => q.n9))}${n(sum(q => q.koenig))}${n(sum(q => q.arsch))}
      <td class="r">${eur(sum(q => q.spiel))}</td><td class="r">${eur(sum(q => q.strafen))}</td><td class="r">${eur(sum(q => q.zahlen))}</td></tr></tfoot></table>
    <p class="leer">Zahlen = Anzahl. * Strafen der anwesenden Abende einschließlich Alle-Neune-Umlage, ohne Spiel. ** Alles, was zu zahlen war: Beitrag, Strafen, Spiel und bei Fehlen die höchste Strafe.</p>`;
  const abende = liste("Kegelabende", ["Datum", "Dabei", "Gäste", "Kegelkönig", "Arschkönig", "Summe €"],
    z.abende.map(x => x.ausgefallen ? `<tr class="aus"><td>${tag(x.datum)}</td><td colspan="4">ausgefallen – nur Beitrag</td><td class="r">${eur(x.summe)}</td></tr>`
      : `<tr><td>${tag(x.datum)}</td><td>${x.da} von ${x.von}</td><td>${x.gaeste || "–"}</td><td>${esc(x.koenig)}</td><td>${esc(x.arsch)}</td><td class="r">${eur(x.summe)}</td></tr>`),
    `<tfoot><tr><td colspan="5">Summe (${z.abende.length} Abende)</td><td class="r">${eur(summe(z.abende.map(x => ({betrag: x.summe}))))}</td></tr></tfoot>`);
  const best = z.best.length ? `<div class="zusammen"><h2>Bestwerte</h2><div class="best">${z.best.map(b => `<p><b>${esc(b.titel)}:</b> ${esc(b.wer)} <span>(${esc(b.wert)})</span></p>`).join("")}</div></div>` : "";
  return `<section class="seite s2 lang"><h1>Kegeljahr in Zahlen</h1><p class="k2">Nur zur Information – Zeitraum bis ${d.bis}</p>
  ${statistik}${abende}${best}
  <div class="fuss"><span>Erstellt mit der Kegelkasse mobil am ${d.erstellt}</span><span>Statistik</span></div></section>`;
}

export function zeigeBericht(d) {
  if (!document.getElementById("bericht-stil")) { const s = document.createElement("style"); s.id = "bericht-stil"; s.textContent = STIL; document.head.append(s); }
  const alt = document.getElementById("bericht"); if (alt) alt.remove();
  const w = document.createElement("div"); w.id = "bericht"; w.setAttribute("role", "dialog"); w.setAttribute("aria-label", "Kassenbericht");
  w.innerHTML = `<div class="bleiste"><button data-b="druck">Drucken / PDF</button><button class="zu" data-b="kleiner" aria-label="Kleiner">−</button><button class="zu" data-b="passend" aria-label="Ganze Seite einpassen">⛶</button><button class="zu" data-b="groesser" aria-label="Größer">+</button><button class="zu" data-b="zu">Schließen</button>
    <p>Gestrichelte Texte lassen sich ändern – das gilt nur bis zum Schließen.</p></div><div class="rolle"><div class="blaetter">` + seite1(d) + seite2(d) + seite3(d) + `</div></div>`;
  document.body.append(w); document.body.style.overflow = "hidden";
  const zoom = zoomen(w.querySelector(".rolle"), w.querySelector(".blaetter"));
  w.addEventListener("click", e => { const b = e.target.closest("button[data-b]"); if (!b) return;
    ({zu: () => { zoom.ende(); w.remove(); document.body.style.overflow = ""; }, druck: () => window.print(), kleiner: () => zoom.um(1 / 1.3), groesser: () => zoom.um(1.3), passend: zoom.passend})[b.dataset.b](); });
}
// Vorschau vergrößern: mit Knöpfen oder zwei Fingern. Wirkt nur auf dem Bildschirm, nie auf Ausdruck und PDF.
function zoomen(rolle, blaetter) {
  let z = 1, von = 0, start = 1, angepasst = true;
  const breite = 794 + 16, passt = () => Math.min(1, rolle.clientWidth / breite);        // 794 Pixel = 210 mm
  // Der Punkt (x, y) unter den Fingern bleibt beim Vergrößern an seiner Stelle
  const setze = (neu, x = rolle.clientWidth / 2, y = rolle.clientHeight / 2) => { neu = Math.min(3, Math.max(passt() * 0.8, neu)); const f = neu / z, l = (rolle.scrollLeft + x) * f - x, o = (rolle.scrollTop + y) * f - y;
    z = neu; blaetter.style.setProperty("--z", z.toFixed(4)); rolle.scrollLeft = l; rolle.scrollTop = o; };
  const passend = () => { angepasst = true; setze(passt()); rolle.scrollLeft = 0; }, gedreht = () => { if (angepasst) passend(); };
  const abstand = t => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
  rolle.addEventListener("touchstart", e => { if (e.touches.length === 2) { von = abstand(e.touches); start = z; } }, {passive: true});
  rolle.addEventListener("touchmove", e => { if (e.touches.length !== 2 || !von) return; e.preventDefault(); angepasst = false;
    const k = rolle.getBoundingClientRect(), t = e.touches; setze(start * abstand(t) / von, (t[0].clientX + t[1].clientX) / 2 - k.left, (t[0].clientY + t[1].clientY) / 2 - k.top); }, {passive: false});
  rolle.addEventListener("touchend", () => { von = 0; }, {passive: true});
  window.addEventListener("resize", gedreht); passend();
  return {passend, um: f => { angepasst = false; setze(z * f); }, ende: () => window.removeEventListener("resize", gedreht)};
}
