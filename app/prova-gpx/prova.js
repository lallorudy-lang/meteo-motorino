// PROVA usa e getta: previsione su un percorso GPX. Riusa il motore dell'app, non salva nulla.
import { calcolaPartenza, oraLocale } from "../viste/partenza.js";
import { orarioPunto } from "../fonti/openmeteo.js";
import { creaMappa } from "../viste/mappa.js";
import { disegnaBarre } from "../viste/barre.js";
import { distanzaKm, durataStimata } from "../motore.js";
import { leggiGpx } from "./gpx.js";

const $ = (id) => document.getElementById(id);
const fmt = (n) => String(n).padStart(2, "0");
const el = (tag, testo, classe) => {
  const e = document.createElement(tag);
  if (testo !== undefined) e.textContent = testo;
  if (classe) e.className = classe;
  return e;
};

const oggi = oraLocale("Europe/Rome").slice(0, 10);
for (let i = 0; i < 16; i++) {
  const iso = new Date(Date.parse(`${oggi}T00:00:00Z`) + i * 86400000).toISOString().slice(0, 10);
  const o = el("option", new Intl.DateTimeFormat("it-IT", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" })
    .format(new Date(`${iso}T12:00:00Z`)));
  o.value = iso;
  $("giorno").append(o);
}

$("modulo").addEventListener("submit", async (e) => {
  e.preventDefault();
  const box = $("risultato");
  box.replaceChildren();
  $("messaggio").textContent = "Calcolo in corso…";
  try {
    const file = $("file").files[0];
    if (!file) throw new Error("Scegli un file GPX");
    const coordinate = leggiGpx(await file.text());
    let km = 0;
    for (let i = 1; i < coordinate.length; i++) km += distanzaKm(...coordinate[i - 1], ...coordinate[i]);
    const estremo = (nome, [lat, lon]) => ({ nome, lat, lon });
    const da = estremo("Partenza", coordinate[0]);
    const a = estremo("Arrivo", coordinate[coordinate.length - 1]);
    const durata = $("durata").value ? Number($("durata").value) : Math.min(600, Math.max(5, Math.round(durataStimata(km))));
    const giorno = $("giorno").value;
    const prima = await orarioPunto(da.lat, da.lon, giorno);
    const r = await calcolaPartenza(
      { da, a, giorno, durata_min: durata, dalle: Number($("dalle").value), alle: Number($("alle").value),
        adesso: oraLocale(prima.fuso) },
      // km minimo 45: così il motore controlla almeno 3 punti intermedi anche nei giri brevi.
      { orarioPunto, percorso: async () => ({ coordinate, km: Math.max(km, 45) }) },
    );
    const c = r.consiglio;
    const testo = !c ? "Nessun consiglio: dati insufficienti o nessun orario rimasto."
      : c.consigliabile ? `Parti tra le ${fmt(c.dalle)}:00 e le ${fmt(c.alle - 1)}:00`
        : `Nessun orario davvero buono. Meno sfavorevole: ${fmt(c.dalle)}:00`;
    box.append(el("p", testo, c && c.consigliabile ? "banner ok" : "banner no"));
    box.append(el("p", `Percorso ${km.toFixed(1).replace(".", ",")} km, durata ${durata} minuti`, "nota"));
    const mappaBox = el("div", undefined, "mappa-contenitore");
    box.append(mappaBox);
    creaMappa(mappaBox, { punti: r.punti, km, percorso: r.percorso })
      .mostraOre(r.ore, Math.max(0, r.ore.findIndex((o) => c && o.ora === c.dalle)));
    box.append(el("h3", "Pioggia per ora (mm)"));
    const barre = el("div", undefined, "barre-ore-box");
    box.append(barre);
    disegnaBarre(barre, r.ore.map((o) => ({ etichetta: fmt(o.ora), mm: o.mm, livello: o.livello })), { unita: "mm" });
    $("messaggio").textContent = "";
  } catch (err) {
    $("messaggio").textContent = err.message;
  }
});
