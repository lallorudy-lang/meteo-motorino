// Scheda GPX: meteo lungo una gara. Ora di partenza e tempo previsto dicono dove si sarà a ogni ora
// (e a che quota). Non salva nulla.
import { oraLocale } from "./partenza.js?v=2026-12-06c";
import { orarioPunto } from "../fonti/openmeteo.js?v=2026-12-06c";
import { leggiGpx, leggiQuote, tappeGara } from "../fonti/gpx.js?v=2026-12-06c";
import { creaMappa } from "./mappa.js?v=2026-12-06c";
import { orePuntoDaRisposte, valutaOra, puntoCardinale, mm, LIVELLI, RAFFICHE_FORTI } from "../motore.js?v=2026-12-06c";
import { conLimite } from "../rete.js?v=2026-12-06c";

const MAX_ORE = 48;
const due = (n) => String(n).padStart(2, "0");
const manca = (v) => v === null || v === undefined;
const el = (tag, testo, classe) => {
  const e = document.createElement(tag);
  if (testo !== undefined) e.textContent = testo;
  if (classe) e.className = classe;
  return e;
};

function campo(etichetta, controllo, id) {
  const wrap = el("div", undefined, "campo");
  const label = el("label", etichetta);
  controllo.id = id;
  label.htmlFor = id;
  wrap.append(label, controllo);
  return wrap;
}

function input(type, attributi = {}) {
  const i = el("input");
  Object.assign(i, { type, ...attributi });
  return i;
}

const giornoPiu = (iso, n) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

export function montaGpx(contenitore) {
  const form = el("form", undefined, "partenza-form");
  const giorno = el("select");
  const oggi = oraLocale("Europe/Rome").slice(0, 10);
  for (let i = 0; i < 16; i++) {
    const iso = giornoPiu(oggi, i);
    const o = el("option", new Intl.DateTimeFormat("it-IT", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" })
      .format(new Date(`${iso}T12:00:00Z`)));
    o.value = iso;
    giorno.append(o);
  }
  const pulsante = el("button", "Calcola", "pulsante primario");
  pulsante.type = "submit";
  const messaggio = el("p", "", "esito");
  messaggio.setAttribute("role", "status");
  messaggio.setAttribute("aria-live", "polite");
  const risultato = el("div", undefined, "risultato");
  form.append(
    campo("File GPX", input("file"), "gpx-file"), campo("Giorno della gara", giorno, "gpx-giorno"),
    campo("Ora di partenza", input("time", { value: "08:00" }), "gpx-partenza"),
    campo("Tempo previsto: ore", input("number", { min: 0, max: MAX_ORE, placeholder: "es. 5" }), "gpx-ore"),
    campo("Tempo previsto: minuti", input("number", { min: 0, max: 59, placeholder: "es. 30" }), "gpx-minuti"),
    pulsante, messaggio,
  );
  contenitore.replaceChildren(form, risultato);
  const $ = (id) => form.querySelector(`#${id}`);
  let mappa = null;

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    mappa?.distruggi();
    mappa = null;
    risultato.replaceChildren();
    messaggio.textContent = "Calcolo in corso…";
    try {
      const file = $("gpx-file").files[0];
      if (!file) throw new Error("Scegli un file GPX");
      const [h, min] = $("gpx-partenza").value.split(":").map(Number);
      if (!Number.isFinite(min)) throw new Error("Scrivi l'ora di partenza");
      const durata = Number($("gpx-ore").value) * 60 + Number($("gpx-minuti").value);
      if (!(durata >= 10 && durata <= MAX_ORE * 60)) throw new Error(`Scrivi il tempo previsto (da 10 minuti a ${MAX_ORE} ore)`);
      const testo = await file.text();
      const coordinate = leggiGpx(testo);
      const lette = leggiQuote(testo);
      const quote = lette.length === coordinate.length && lette.some((q) => q !== null) ? lette : null;
      const gara = tappeGara(coordinate, quote, durata);
      const data = giorno.value;

      const locali = new Set();
      const righe = await conLimite(3, gara.tappe.map((t, i) => async () => {
        const assoluti = h * 60 + min + t.minuti;
        const quando = giornoPiu(data, Math.floor(assoluti / 1440));
        const ora = Math.floor(assoluti / 60) % 24;
        const r = await orarioPunto(t.lat, t.lon, quando, t.quota ?? undefined);
        (r.locali || []).forEach((n) => locali.add(n));
        const meteo = orePuntoDaRisposte(r.det, r.ens, quando).find((o) => o.ora === ora) ?? null;
        const nome = `${i + 1}. ${t.alto ? "punto più alto" : `km ${Math.round(t.km)}`}`;
        return { ...t, nome, giornoDopo: quando !== data, orologio: `${due(ora)}:${due(assoluti % 60)}`, ora, meteo };
      }));

      risultato.append(el("p", `Percorso ${gara.km.toFixed(1).replace(".", ",")} km`
        + (quote ? `, salita circa ${gara.salita} m` : "") + `, tempo previsto ${Math.floor(durata / 60)} h ${due(durata % 60)} min`, "nota"));
      risultato.append(el("p", quote
        ? "Quote e orari di passaggio sono stime: il tempo è distribuito tenendo conto delle salite."
        : "Il file non ha quote: niente altitudine, e il tempo è distribuito solo sulla distanza.", "nota"));
      if (locali.size) risultato.append(el("p", `Modelli locali usati: ${[...locali].sort().join(", ")}`, "nota"));
      if (righe.some((r) => !r.meteo)) risultato.append(el("p", "Per alcune ore mancano le previsioni (righe con -).", "banner no"));

      const mappaBox = el("div", undefined, "mappa-contenitore");
      risultato.append(mappaBox);
      const punti = righe.map((r) => ({ nome: r.nome, lat: r.lat, lon: r.lon }));
      mappa = creaMappa(mappaBox, { punti, km: gara.km, percorso: coordinate });
      let evidenzia = () => {};
      const profilo = profiloGara(gara, righe, (i) => evidenzia(i));
      evidenzia = mappa.mostraTappe(righe.map((r) => ({
        ora: r.ora, livello: valutaOra(r.meteo).livello, forti: (r.meteo?.raffiche ?? 0) >= RAFFICHE_FORTI,
        titolo: `${r.nome}, ore ${r.orologio}`, contenuto: () => schedaTappa(r),
      })), (i) => profilo.scegli(i));
      evidenzia(0);

      risultato.append(profilo.box, tabellaGara(righe));
      messaggio.textContent = "";
    } catch (err) {
      messaggio.textContent = err.message;
    }
  });
}

/** I dati di una tappa come coppie [nome, valore], per la finestra del profilo. */
function datiTappa(r) {
  const o = r.meteo || {};
  const v = (x, unita = "") => (manca(x) ? "-" : `${x}${unita}`);
  const { livello } = valutaOra(r.meteo);
  return [
    ["Quota prevista", v(r.quota, " m")], ["Km", r.km.toFixed(1).replace(".", ",")],
    ["Temperatura", v(o.temp, "°")], ["Percepita", v(o.percepita, "°")],
    ["Vento", manca(o.vento) ? "-" : `${o.vento} km/h ${puntoCardinale(o.direzione)}`.trim()],
    ["Raffiche", v(o.raffiche, " km/h")], ["Pioggia", manca(o.mm) ? "-" : `${mm(o.mm)} mm`],
    ["Probabilità", v(o.prob, "%")], ["Ensemble", v(o.ensemble_pct, "%")],
    ["Neve", manca(o.neve) ? "-" : `${mm(o.neve)} cm`], ["Zero termico", v(o.zero, " m")],
    ["Giudizio", (livello === null ? "dati mancanti" : LIVELLI[livello]) + (o.raffiche >= RAFFICHE_FORTI ? ", raffiche forti" : "")],
  ];
}

/** Titolo e dati di una tappa: la stessa finestra sotto il profilo e sulla cartina. */
function schedaTappa(r) {
  const box = el("div");
  const titolo = el("b", `Ore ${r.orologio}${r.giornoDopo ? " (giorno dopo)" : ""}${r.alto ? " · punto più alto" : ""}`);
  const tabella = el("table", undefined, "dett");
  tabella.style.width = "100%";
  for (const [a, b] of datiTappa(r)) {
    const tr = el("tr");
    tr.append(el("td", a), el("td", b));
    tabella.append(tr);
  }
  box.append(titolo, tabella);
  return box;
}

const SVG = "http://www.w3.org/2000/svg";
function svg(tag, attributi, testo) {
  const e = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attributi)) e.setAttribute(k, v);
  if (testo !== undefined) e.textContent = testo;
  return e;
}

/** Profilo altimetrico con le ore segnate, cursore e finestra con i dati della tappa scelta. */
function profiloGara(gara, righe, onScegli) {
  const box = el("div", undefined, "profilo");
  box.append(el("h3", "Profilo del percorso"));
  const L = 340, A = 170, sx = 40, dx = 10, su = 12, giu = 24;
  const quote = gara.profilo?.map(([, q]) => q);
  const minimo = quote ? Math.min(...quote) : 0;
  const massimo = quote ? Math.max(...quote) : 1;
  const x = (km) => sx + (km / (gara.km || 1)) * (L - sx - dx);
  const y = (q) => su + (1 - (q - minimo) / (massimo - minimo || 1)) * (A - su - giu);
  let linea = null, punto = null;
  if (gara.profilo) {
    const disegno = svg("svg", { viewBox: `0 0 ${L} ${A}`, width: "100%", role: "img", "aria-label": `Profilo altimetrico, da ${minimo} a ${massimo} metri` });
    const passo = Math.max(1, Math.floor(gara.profilo.length / 600));
    const scelti = gara.profilo.filter((_, i) => i % passo === 0 || i === gara.profilo.length - 1 || quote[i] === massimo);
    const traccia = scelti.map(([k, q]) => `${x(k).toFixed(1)},${y(q).toFixed(1)}`).join(" ");
    disegno.append(
      svg("polygon", { points: `${x(0)},${A - giu} ${traccia} ${x(gara.km)},${A - giu}`, fill: "#1f6fd1", "fill-opacity": 0.18 }),
      svg("polyline", { points: traccia, fill: "none", stroke: "#1f6fd1", "stroke-width": 2 }),
      svg("text", { x: 2, y: su + 4, "font-size": 10, fill: "currentColor" }, `${massimo} m`),
      svg("text", { x: 2, y: A - giu, "font-size": 10, fill: "currentColor" }, `${minimo} m`),
      svg("text", { x: x(gara.km), y: A - 2, "font-size": 10, "text-anchor": "end", fill: "currentColor" }, `${Math.round(gara.km)} km`),
    );
    // Un segno a ogni tappa; l'ora si scrive solo se c'è spazio, per non sovrapporre le etichette.
    let ultima = -99;
    righe.forEach((r, i) => {
      const segno = svg("circle", { cx: x(r.km), cy: y(r.quota), r: 3.5, fill: "#1c2430" });
      segno.addEventListener("click", () => scegli(i));
      disegno.append(segno);
      if (x(r.km) - ultima >= 32) {
        ultima = x(r.km);
        disegno.append(svg("text", { x: x(r.km), y: A - 13, "font-size": 9, "text-anchor": x(r.km) > L - 25 ? "end" : "middle", fill: "currentColor" }, r.orologio));
      }
    });
    linea = svg("line", { y1: su, y2: A - giu, stroke: "#d9480f", "stroke-width": 1.5 });
    punto = svg("circle", { r: 6, fill: "#d9480f" });
    disegno.append(linea, punto);
    box.append(disegno);
  }
  const cursore = input("range", { min: 0, max: righe.length - 1, step: 1, value: 0 });
  cursore.setAttribute("aria-label", "Scorri lungo il percorso");
  cursore.style.width = "100%";
  const finestra = el("div", undefined, "finestra-meteo");
  finestra.setAttribute("aria-live", "polite");
  finestra.style.cssText = "border:1px solid #9cc3ee;border-radius:12px;padding:10px;margin:8px 0";
  box.append(cursore, finestra);

  function scegli(i) {
    const r = righe[i];
    cursore.value = String(i);
    if (linea) {
      linea.setAttribute("x1", x(r.km));
      linea.setAttribute("x2", x(r.km));
      punto.setAttribute("cx", x(r.km));
      punto.setAttribute("cy", y(r.quota));
    }
    finestra.replaceChildren(schedaTappa(r));
    onScegli(i);
  }
  cursore.addEventListener("input", () => scegli(Number(cursore.value)));
  scegli(0);
  return { box, scegli };
}

function tabellaGara(righe) {
  const tabella = el("table", undefined, "tabella-ore");
  const testa = el("tr");
  ["Ora", "Quota", "Km", "Temp", "Percepita", "Vento", "Raffiche", "Pioggia mm", "Probabilità", "Neve cm", "Zero termico", "Giudizio"]
    .forEach((t) => testa.append(el("th", t)));
  tabella.append(testa);
  for (const r of righe) {
    const o = r.meteo || {};
    const v = (x, unita = "") => (manca(x) ? "-" : `${x}${unita}`);
    const { livello } = valutaOra(r.meteo);
    const forti = o.raffiche >= RAFFICHE_FORTI ? ", raffiche forti" : "";
    const tr = el("tr");
    [`${r.orologio}${r.giornoDopo ? " (+1g)" : ""}${r.alto ? " ▲" : ""}`, v(r.quota, " m"), Math.round(r.km),
      v(o.temp, "°"), v(o.percepita, "°"), manca(o.vento) ? "-" : `${o.vento} km/h ${puntoCardinale(o.direzione)}`.trim(),
      v(o.raffiche, " km/h"), manca(o.mm) ? "-" : mm(o.mm), v(o.prob, "%"), manca(o.neve) ? "-" : mm(o.neve), v(o.zero, " m"),
      (livello === null ? "dati mancanti" : LIVELLI[livello]) + forti]
      .forEach((t) => tr.append(el("td", String(t))));
    tabella.append(tr);
  }
  return tabella;
}
