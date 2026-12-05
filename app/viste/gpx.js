// Scheda GPX: meteo lungo una gara. Ora di partenza e tempo previsto dicono dove si sarà a ogni ora
// (e a che quota). Non salva nulla.
import { oraLocale } from "./partenza.js";
import { orarioPunto } from "../fonti/openmeteo.js";
import { leggiGpx, leggiQuote, tappeGara } from "../fonti/gpx.js";
import { creaMappa } from "./mappa.js";
import { orePuntoDaRisposte, valutaOra, puntoCardinale, mm, LIVELLI, RAFFICHE_FORTI } from "../motore.js";
import { conLimite } from "../rete.js";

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
      mappa.mostraOre(righe.map((r) => {
        const livello = valutaOra(r.meteo).livello;
        return {
          ora: r.ora, livello, giudizio: livello === null ? "dati mancanti" : LIVELLI[livello],
          raffiche_forti: (r.meteo?.raffiche ?? 0) >= RAFFICHE_FORTI,
          livelli: { [r.nome]: livello }, per_punto: { [r.nome]: r.meteo },
        };
      }), 0);

      risultato.append(tabellaGara(righe));
      messaggio.textContent = "";
    } catch (err) {
      messaggio.textContent = err.message;
    }
  });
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
