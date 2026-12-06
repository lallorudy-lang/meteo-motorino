// Guscio dell'app: schede, preferiti, impostazioni e schermata privacy.
// Le schede Partenza e Più giorni si montano nei passi 10 e 11.
export const VERSIONE_APP = "2026-12-06b";
import { leggi, salva, togli, esporta, importa, cancellaDatiLocali } from "./preferiti.js?v=2026-12-06b";
import { montaPartenza } from "./viste/partenza.js?v=2026-12-06b";
import { montaGiorni } from "./viste/giorni.js?v=2026-12-06b";
import { montaAdesso } from "./viste/adesso.js?v=2026-12-06b";
import { montaGpx } from "./viste/gpx.js?v=2026-12-06b";

const CHIAVE_PRIVACY = "meteo-motorino.privacy-letta";
const archivio = globalThis.localStorage;

/** Sceglie una scheda: aggiorna i pulsanti e mostra il pannello giusto. Restituisce il nome scelto. */
export function apriScheda(nome) {
  const pulsanti = [...document.querySelectorAll(".schede [role=tab]")];
  const scelto = pulsanti.find((b) => b.dataset.scheda === nome) || pulsanti[0];
  for (const b of pulsanti) {
    const attiva = b === scelto;
    b.setAttribute("aria-selected", String(attiva));
    b.tabIndex = attiva ? 0 : -1;
    document.getElementById(b.getAttribute("aria-controls")).hidden = !attiva;
  }
  return scelto.dataset.scheda;
}

function disegnaPreferiti() {
  const contenitore = document.getElementById("preferiti");
  contenitore.replaceChildren();
  for (const p of leggi(archivio)) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "pulsante";
    b.textContent = `☆ ${p.nome}`;
    b.title = p.a ? `${p.da.nome} → ${p.a.nome}` : p.da.nome;
    b.addEventListener("click", () => {
      document.dispatchEvent(new CustomEvent("preferito-scelto", { detail: p }));
      apriScheda("partenza");
    });
    contenitore.appendChild(b);
  }
  if (!contenitore.children.length) {
    const p = document.createElement("span");
    p.textContent = "Nessun preferito: salvane uno dalla scheda Partenza.";
    p.className = "esito";
    contenitore.appendChild(p);
  }
}

function esito(messaggio) {
  document.getElementById("esito-impostazioni").textContent = messaggio;
}

function collegaImpostazioni() {
  document.getElementById("esporta").addEventListener("click", async () => {
    const testo = esporta(archivio);
    try {
      await navigator.clipboard.writeText(testo);
      esito("Preferiti copiati negli appunti.");
    } catch {
      document.getElementById("testo-importa").value = testo;
      esito("Copia il testo qui sotto: il browser non ha permesso di copiare.");
    }
  });
  document.getElementById("importa").addEventListener("click", () => {
    try {
      const n = importa(archivio, document.getElementById("testo-importa").value);
      esito(`Importati ${n} preferiti nuovi.`);
      disegnaPreferiti();
    } catch (e) {
      esito(e.message);
    }
  });
  document.getElementById("cancella-dati").addEventListener("click", () => {
    if (!confirm("Cancellare preferiti, ultimi risultati e la scelta della privacy da questo dispositivo?")) return;
    cancellaDatiLocali(archivio);
    disegnaPreferiti();
    esito("Dati locali cancellati.");
  });
}

function collegaQui() {
  const finestra = document.getElementById("privacy");
  document.getElementById("pulsante-qui").addEventListener("click", () => {
    if (archivio.getItem(CHIAVE_PRIVACY) === "1") return chiediPosizione();
    finestra.showModal();
  });
  document.getElementById("privacy-annulla").addEventListener("click", () => finestra.close());
  document.getElementById("privacy-continua").addEventListener("click", () => {
    archivio.setItem(CHIAVE_PRIVACY, "1");
    finestra.close();
    chiediPosizione();
  });
}

const esitoQui = (messaggio) => { document.getElementById("esito-qui").textContent = messaggio; };

/** Nome del paese o della città in cui si trova il telefono; null se il servizio non risponde. */
async function nomeDelPosto(lat, lon) {
  try {
    const q = new URLSearchParams({ format: "jsonv2", zoom: "14", addressdetails: "1", "accept-language": "it", lat, lon });
    const r = await fetch(`https://nominatim.openstreetmap.org/reverse?${q}`, { signal: AbortSignal.timeout(5000) });
    const a = (await r.json()).address || {};
    return a.city || a.town || a.village || a.municipality || null;
  } catch {
    return null;
  }
}

function chiediPosizione() {
  if (!navigator.geolocation) return esitoQui("Il browser non permette di usare la posizione: scrivi la città.");
  esitoQui("Cerco la posizione…");
  navigator.geolocation.getCurrentPosition(
    async (pos) => {
      const posto = await nomeDelPosto(pos.coords.latitude, pos.coords.longitude);
      const luogo = { etichetta: posto ? `${posto} (la mia posizione)` : "La mia posizione", nome: posto || "La mia posizione",
        regione: "", paese: "", codice_paese: "", lat: pos.coords.latitude, lon: pos.coords.longitude, fuso: null };
      // Le schede restano dove sono: ognuna riceve la posizione.
      document.dispatchEvent(new CustomEvent("posizione", { detail: luogo }));
      esitoQui("Posizione del telefono scelta in Partenza, Adesso e Più giorni.");
    },
    () => esitoQui("Posizione non disponibile: controlla il GPS e il permesso, oppure scrivi la città."),
    { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 },
  );
}

function collegaSchede() {
  const pulsanti = [...document.querySelectorAll(".schede [role=tab]")];
  pulsanti.forEach((b, i) => {
    b.addEventListener("click", () => apriScheda(b.dataset.scheda));
    b.addEventListener("keydown", (e) => {
      if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
      const prossimo = pulsanti[(i + (e.key === "ArrowRight" ? 1 : pulsanti.length - 1)) % pulsanti.length];
      prossimo.focus();
      apriScheda(prossimo.dataset.scheda);
    });
  });
}

collegaSchede();
collegaQui();
collegaImpostazioni();
disegnaPreferiti();
document.addEventListener("preferito-salvato", disegnaPreferiti);
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("sw.js").catch(() => {}); // senza SW l'app funziona lo stesso, solo online
}
montaPartenza(document.getElementById("contenuto-partenza"));
montaGiorni(document.getElementById("contenuto-giorni"));
montaAdesso(document.getElementById("contenuto-adesso"));
montaGpx(document.getElementById("contenuto-gpx"));
apriScheda("partenza");

// Versione dell'app che sta girando davvero sul telefono: quella del programma, quella delle copie salvate.
(async () => {
  const campo = document.getElementById("versione-app");
  try {
    const chiavi = await caches.keys();
    const salvata = chiavi.filter((k) => k.startsWith("meteo-motorino-")).join(", ") || "nessuna";
    campo.textContent = `Versione app: ${VERSIONE_APP}. Copie salvate: ${salvata}.`;
  } catch {
    campo.textContent = `Versione app: ${VERSIONE_APP}.`;
  }
})();
