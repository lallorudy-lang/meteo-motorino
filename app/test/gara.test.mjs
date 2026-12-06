import { test } from "node:test";
import assert from "node:assert/strict";
import { tappeGara } from "../fonti/gpx.js?v=2026-12-06c";

// Due tratti uguali di circa 11 km: il primo sale di 1100 m, il secondo è in piano.
const linea = [[45, 7], [45.1, 7], [45.2, 7]];

test("una tappa a ogni ora, più l'arrivo", () => {
  const t = tappeGara(linea, [500, 1600, 1600], 150);
  assert.deepEqual(t.tappe.map((x) => x.minuti), [0, 60, 100, 120, 150]); // a 100 minuti si arriva in cima (punto più alto)
  assert.equal(t.salita, 1100);
  assert.equal(t.tappe[0].quota, 500);
  assert.equal(t.tappe.at(-1).quota, 1600);
});

test("la salita richiede più tempo: a metà tempo non si è ancora in cima", () => {
  const t = tappeGara(linea, [500, 1600, 1600], 120);
  const aUnOra = t.tappe[1];
  assert.ok(aUnOra.quota > 500 && aUnOra.quota < 1600, String(aUnOra.quota));
  assert.ok(aUnOra.km < t.km / 2);
});

test("senza quote il tempo si divide sulla distanza", () => {
  const t = tappeGara(linea, null, 120);
  assert.ok(Math.abs(t.tappe[1].km - t.km / 2) < 0.1);
  assert.equal(t.tappe[1].quota, null);
});

test("il punto più alto è aggiunto con l'ora prevista di passaggio", () => {
  const t = tappeGara([[45, 7], [45.05, 7], [45.1, 7]], [500, 2000, 500], 100);
  const alto = t.tappe.find((x) => x.alto);
  assert.equal(alto.quota, 2000);
  assert.ok(alto.minuti > 50 && alto.minuti < 100, String(alto.minuti));
});
