import { test } from "node:test";
import assert from "node:assert/strict";
import { orePuntoDaRisposte, combinaOre, puntoCardinale } from "../motore.js";
import { MODELLI } from "../fonti/openmeteo.js";

const GIORNO = "2026-12-05";
function det(velocita, direzioni) {
  const time = [`${GIORNO}T08:00`, `${GIORNO}T09:00`];
  const d = { time };
  MODELLI.forEach((m, i) => {
    d[`precipitation_${m}`] = [0, 0];
    d[`wind_speed_10m_${m}`] = [velocita[i % velocita.length], 99];
    d[`wind_direction_10m_${m}`] = [direzioni[i % direzioni.length], 180];
  });
  return d;
}
const oraOtto = (d) => orePuntoDaRisposte(d, null, GIORNO).find((o) => o.ora === 8);

test("vento medio e direzione dell'ora di inizio", () => {
  const o = oraOtto(det([12], [90]));
  assert.equal(o.vento, 12);
  assert.equal(o.direzione, 90);
});

test("la direzione a cavallo del nord non diventa sud", () => {
  assert.equal(oraOtto(det([10], [350, 10])).direzione, 0);
});

test("senza dati del vento i campi sono nulli", () => {
  const o = oraOtto({ time: [`${GIORNO}T08:00`, `${GIORNO}T09:00`] });
  assert.equal(o.vento, null);
  assert.equal(o.direzione, null);
});

test("sul percorso vale il punto con il vento più forte, con la sua direzione", () => {
  const punto = (nome, v, dir) => ({ nome, ore: orePuntoDaRisposte(det([v], [dir]), null, GIORNO) });
  const [o] = combinaOre([punto("a", 5, 0), punto("b", 25, 270)], 8, 9);
  assert.equal(o.vento, 25);
  assert.equal(o.direzione, 270);
});

test("punti cardinali", () => {
  assert.deepEqual([0, 44, 90, 225, 350].map(puntoCardinale), ["N", "NE", "E", "SO", "N"]);
  assert.equal(puntoCardinale(null), "");
});
