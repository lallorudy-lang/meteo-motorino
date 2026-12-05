// Scheda GPX: previsione su un percorso caricato da file. Riusa il motore di Partenza; non salva nulla.
import { calcolaPartenza, oraLocale, tabellaOre } from "./partenza.js";
import { orarioPunto } from "../fonti/openmeteo.js";
import { leggiGpx, leggiQuote } from "../fonti/gpx.js";
import { creaMappa } from "./mappa.js";
import { disegnaBarre } from "./barre.js";
import { distanzaKm, durataStimata, oraInizio, quando } from "../motore.js";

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

function numero(min, max, valore = "") {
  const i = el("input");
  Object.assign(i, { type: "number", min, max, value: valore });
  return i;
}

export function montaGpx(contenitore) {
  const form = el("form", undefined, "partenza-form");
  const file = el("input");
  file.type = "file";
  const giorno = el("select");
  const oggi = oraLocale("Europe/Rome").slice(0, 10);
  for (let i = 0; i < 16; i++) {
    const iso = new Date(Date.parse(`${oggi}T00:00:00Z`) + i * 86400000).toISOString().slice(0, 10);
    const o = el("option", new Intl.DateTimeFormat("it-IT", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" })
      .format(new Date(`${iso}T12:00:00Z`)));
    o.value = iso;
    giorno.append(o);
  }
  const durata = numero(5, 600);
  durata.placeholder = "vuoto = stima";
  const pulsante = el("button", "Calcola", "pulsante primario");
  pulsante.type = "submit";
  const messaggio = el("p", "", "esito");
  messaggio.setAttribute("role", "status");
  messaggio.setAttribute("aria-live", "polite");
  const risultato = el("div", undefined, "risultato");
  form.append(
    campo("File GPX", file, "gpx-file"), campo("Giorno", giorno, "gpx-giorno"),
    campo("Durata del viaggio (minuti)", durata, "gpx-durata"),
    campo("Dalle ore", numero(0, 23, "0"), "gpx-dalle"), campo("Alle ore", numero(1, 24, "24"), "gpx-alle"),
    pulsante, messaggio,
  );
  contenitore.replaceChildren(form, risultato);
  const $ = (id) => form.querySelector(`#${id}`);
  let mappa = null;

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const box = risultato;
    mappa?.distruggi();
    mappa = null;
    box.replaceChildren();
    messaggio.textContent = "Calcolo in corso…";
    try {
      const file = $("gpx-file").files[0];
      if (!file) throw new Error("Scegli un file GPX");
      const testoGpx = await file.text();
      const coordinate = leggiGpx(testoGpx);
      const lette = leggiQuote(testoGpx);
      const quote = lette.length === coordinate.length && lette.some((q) => q !== null) ? lette : null;
      let km = 0;
      for (let i = 1; i < coordinate.length; i++) km += distanzaKm(...coordinate[i - 1], ...coordinate[i]);
      const estremo = (nome, i) => ({ nome, lat: coordinate[i][0], lon: coordinate[i][1], quota: quote?.[i] ?? undefined });
      const da = estremo("Partenza", 0);
      const a = estremo("Arrivo", coordinate.length - 1);
      const durata = $("gpx-durata").value ? Number($("gpx-durata").value) : Math.min(600, Math.max(5, Math.round(durataStimata(km))));
      const giorno = $("gpx-giorno").value;
      const prima = await orarioPunto(da.lat, da.lon, giorno);
      const r = await calcolaPartenza(
        { da, a, giorno, durata_min: durata, dalle: Number($("gpx-dalle").value), alle: Number($("gpx-alle").value),
          adesso: oraLocale(prima.fuso) },
        // km minimo 45: così il motore controlla almeno 3 punti intermedi anche nei giri brevi.
        { orarioPunto, percorso: async () => ({ coordinate, quote, km: Math.max(km, 45) }) },
      );
      const c = r.consiglio;
      const testo = !c ? "Nessun consiglio: dati insufficienti o nessun orario rimasto."
        : c.consigliabile ? `Parti tra le ${quando(c.dalle)} e le ${quando(c.alle - 1)}`
          : `Nessun orario davvero buono. Meno sfavorevole: ${quando(c.dalle)}`;
      box.append(el("p", testo, c && c.consigliabile ? "banner ok" : "banner no"));
      box.append(el("p", `Percorso ${km.toFixed(1).replace(".", ",")} km, durata ${durata} minuti`, "nota"));
      for (const n of r.note.filter((x) => x.startsWith("Modelli locali"))) box.append(el("p", n, "nota"));
      box.append(el("p", quote ? "Meteo calcolato alle quote del file GPX." : "Il file non ha quote: uso quelle stimate dal servizio meteo.", "nota"));
      const mappaBox = el("div", undefined, "mappa-contenitore");
      box.append(mappaBox);
      mappa = creaMappa(mappaBox, { punti: r.punti, km, percorso: r.percorso });
      mappa.mostraOre(r.ore, Math.max(0, r.ore.findIndex((o) => c && o.ora === c.dalle)));
      box.append(el("h3", "Pioggia per ora (mm)"));
      const barre = el("div", undefined, "barre-ore-box");
      box.append(barre);
      disegnaBarre(barre, r.ore.map((o) => ({ etichetta: oraInizio(o.ora), mm: o.mm, livello: o.livello })), { unita: "mm" });
      box.append(tabellaOre(r.ore));
      messaggio.textContent = "";
    } catch (err) {
      messaggio.textContent = err.message;
    }
  });
}
