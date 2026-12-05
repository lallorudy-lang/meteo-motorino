import { distanzaKm } from "../motore.js";
// Lettura di un file GPX. Restituisce [[lat, lon], ...] dalla traccia (o dalla rotta).
export function leggiGpx(testo, Parser = globalThis.DOMParser) {
  const doc = new Parser().parseFromString(testo, "application/xml");
  let nodi = Array.from(doc.getElementsByTagNameNS("*", "trkpt"));
  if (!nodi.length) nodi = Array.from(doc.getElementsByTagNameNS("*", "rtept"));
  const punti = nodi
    .map((n) => [parseFloat(n.getAttribute("lat")), parseFloat(n.getAttribute("lon"))])
    .filter(([la, lo]) => Math.abs(la) <= 90 && Math.abs(lo) <= 180);
  if (punti.length < 2) throw new Error("Nel file non trovo un percorso GPX (traccia o rotta).");
  return punti;
}

/** Quote (m) dei punti del GPX, nello stesso ordine di leggiGpx; null dove mancano. */
export function leggiQuote(testo) {
  const blocchi = (tag) => testo.match(new RegExp(`<(?:\\w+:)?${tag}\\b[^>]*?(?:/>|>[\\s\\S]*?</(?:\\w+:)?${tag}>)`, "g")) || [];
  const punti = blocchi("trkpt").length ? blocchi("trkpt") : blocchi("rtept");
  return punti.map((p) => {
    const m = p.match(/<(?:\w+:)?ele>\s*(-?[\d.]+)\s*</);
    return m && Number.isFinite(Number(m[1])) ? Math.round(Number(m[1])) : null;
  });
}

/** Il punto più alto del percorso: {lat, lon, quota, frazione, km}; null senza quote. */
export function puntoPiuAlto(coordinate, quote) {
  if (!quote || quote.length !== coordinate.length) return null;
  let totale = 0, alto = null;
  for (let i = 0; i < coordinate.length; i++) {
    if (i) totale += distanzaKm(...coordinate[i - 1], ...coordinate[i]);
    if (quote[i] !== null && (!alto || quote[i] > alto.quota)) {
      alto = { lat: coordinate[i][0], lon: coordinate[i][1], quota: quote[i], km: totale };
    }
  }
  return alto && { ...alto, frazione: totale ? alto.km / totale : 0 };
}
