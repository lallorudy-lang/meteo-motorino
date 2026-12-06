import { test } from "node:test";
import assert from "node:assert/strict";
import { orarioPunto, localiPer } from "../fonti/openmeteo.js?v=2026-12-06b";
import { svuotaCache } from "../rete.js?v=2026-12-06b";
import { orePuntoDaRisposte, combinaOre } from "../motore.js?v=2026-12-06b";
import { leggiQuote, puntoPiuAlto } from "../fonti/gpx.js?v=2026-12-06b";

const G = "2026-12-05";
const time = [`${G}T08:00`, `${G}T09:00`];

test("i modelli locali dipendono dalla zona", () => {
  assert.deepEqual(localiPer(45.9, 7.7), ["meteoswiss_icon_seamless", "knmi_harmonie_arome_europe"]);
  assert.deepEqual(localiPer(63, 10), ["metno_nordic", "dmi_harmonie_arome_europe"]);
  assert.deepEqual(localiPer(35, -100), []);
});

test("il modello locale si unisce agli altri; se fallisce, il resto resta", async () => {
  svuotaCache();
  const urls = [];
  globalThis.fetch = async (u) => {
    urls.push(u);
    if (u.includes("ensemble") || u.includes("knmi")) return new Response("{}", { status: 400 });
    const hourly = u.includes("meteoswiss") ? { time, temperature_2m: [1, 1] } : { time, temperature_2m_gfs_seamless: [3, 3] };
    return Response.json({ hourly, timezone: "Europe/Rome" });
  };
  const r = await orarioPunto(45.9, 7.7, G, 2500);
  assert.deepEqual(r.det.temperature_2m_meteoswiss_icon_seamless, [1, 1]);
  assert.deepEqual(r.locali, ["MeteoSwiss"]);
  assert.ok(urls.filter((u) => !u.includes("ensemble")).every((u) => u.includes("elevation=2500")));
});

test("percepita, zero termico e neve; sul percorso il valore più severo", () => {
  const det = (t, p, z, n) => {
    const d = { time };
    for (const m of ["gfs_seamless", "icon_seamless", "ukmo_seamless"]) {
      for (const [v, x] of [["temperature_2m", [t, t]], ["apparent_temperature", [p, p]], ["freezing_level_height", [z, z]], ["snowfall", [0, n]], ["precipitation", [0, 0]], ["precipitation_probability", [5, 5]]]) d[`${v}_${m}`] = x;
    }
    return d;
  };
  const punto = (nome, d) => ({ nome, ore: orePuntoDaRisposte(d, null, G) });
  const [o] = combinaOre([punto("a", det(8, 6, 2000, 0)), punto("b", det(-3, -9, 1840, 1.4))], 8, 9);
  assert.deepEqual([o.temp, o.percepita, o.zero, o.neve], [-3, -9, 1840, 1.4]);
});

test("quote dal GPX e punto più alto", () => {
  const xml = '<gpx><trk><trkseg><trkpt lat="45" lon="7"><ele>300</ele></trkpt><trkpt lat="45.1" lon="7"><ele>1500.4</ele></trkpt><trkpt lat="45.2" lon="7"/></trkseg></trk></gpx>';
  assert.deepEqual(leggiQuote(xml), [300, 1500, null]);
  const p = puntoPiuAlto([[45, 7], [45.1, 7], [45.2, 7]], [300, 1500, null]);
  assert.equal(p.quota, 1500);
  assert.ok(Math.abs(p.frazione - 0.5) < 0.01);
  assert.equal(puntoPiuAlto([[45, 7], [45.1, 7]], [null, null]), null);
});
