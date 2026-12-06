import { test } from "node:test";
import assert from "node:assert/strict";
import { calcolaPartenza } from "../viste/partenza.js?v=2026-12-06c";
import { statoUltimo } from "../freschezza.js?v=2026-12-06c";
import { MODELLI } from "../motore.js?v=2026-12-06c";

const TORINO = { nome: "Torino", lat: 45.07, lon: 7.69, fuso: "Europe/Rome" };
const piu = (g, n) => new Date(Date.parse(`${g}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const fonti = {
  orarioPunto: async (lat, lon, giorno) => {
    const time = Array.from({ length: 25 }, (_, h) => new Date(Date.parse(`${giorno}T00:00:00Z`) + h * 3600000).toISOString().slice(0, 16));
    const det = { time };
    for (const m of Object.keys(MODELLI)) {
      det[`precipitation_${m}`] = time.map(() => 0);
      det[`precipitation_probability_${m}`] = time.map(() => 5);
    }
    return { det, ens: null, fuso: "Europe/Rome" };
  },
};
const calcola = (extra) => calcolaPartenza({ da: TORINO, a: null, durata_min: null, giorno: "2026-11-09", ...extra }, fonti);
const ore = (r) => r.ore.map((o) => o.ora);

test("oggi: le prossime 24 ore, fino a domani", async () => {
  const r = await calcola({ adesso: "2026-11-09T17:30" });
  assert.deepEqual(ore(r), Array.from({ length: 24 }, (_, i) => 18 + i));
  assert.equal(r.partenze.length, 24);
  assert.ok(r.ore.every((o) => o.livello !== null));
});

test("giorno futuro: da 00 a 24", async () => {
  const r = await calcola({ adesso: "2026-11-08T17:30" });
  assert.deepEqual(ore(r), Array.from({ length: 24 }, (_, i) => i));
});

test("oggi con fascia 6-9 al pomeriggio: la mattina di domani", async () => {
  const r = await calcola({ adesso: "2026-11-09T17:30", dalle: 6, alle: 9 });
  assert.deepEqual(ore(r), [30, 31, 32]);
  assert.deepEqual(r.partenze.map((p) => p.ora), [30, 31, 32]);
});

test("un consiglio per domani resta valido dopo mezzanotte", () => {
  const adesso = Date.parse(`${piu("2026-11-09", 1)}T05:00:00Z`); // 06:00 a Roma
  const s = statoUltimo({ acquisito_ms: adesso, fuso: "Europe/Rome", giorno: "2026-11-09", consiglio: { consigliabile: true, dalle: 30, alle: 33 } }, adesso);
  assert.equal(s.tipo, "attuale");
  assert.deepEqual(s.rimaste, { dalle: 6, alle: 9 });
});
