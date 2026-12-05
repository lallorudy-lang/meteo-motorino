import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

test("il service worker copre tutti i file del programma: niente versioni mescolate", () => {
  const app = new URL("../", import.meta.url);
  const sw = readFileSync(new URL("sw.js", app), "utf8");
  const js = ["", "fonti/", "viste/"].flatMap((d) => readdirSync(new URL(d || ".", app))
    .filter((f) => f.endsWith(".js") && f !== "sw.js").map((f) => d + f));
  assert.deepEqual(js.filter((f) => !sw.includes(`"${f}"`)), []);
});
