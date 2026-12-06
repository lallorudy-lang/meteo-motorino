import { distanzaKm } from "../motore.js?v=2026-12-06c";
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

/**
 * Dove si prevede di essere a ogni ora di gara. Il tempo si distribuisce sul "chilometro sforzo"
 * (km + dislivello positivo / 100), così le salite durano di più. Senza quote conta solo la distanza.
 */
export function tappeGara(coordinate, quote, durataMin) {
  // Quote mancanti: si tiene l'ultima nota.
  let nota = quote?.find((q) => q !== null) ?? null;
  const alt = coordinate.map((_, i) => (nota = quote?.[i] ?? nota));
  const km = [0], sforzo = [0];
  let salita = 0, base = alt[0];
  for (let i = 1; i < coordinate.length; i++) {
    const d = distanzaKm(...coordinate[i - 1], ...coordinate[i]);
    let su = 0;
    // Variazioni sotto i 3 m sono rumore del GPS e non contano.
    if (alt[i] !== null && Math.abs(alt[i] - base) >= 3) {
      su = Math.max(0, alt[i] - base);
      base = alt[i];
    }
    salita += su;
    km.push(km[i - 1] + d);
    sforzo.push(sforzo[i - 1] + d + su / 100);
  }
  const totale = sforzo.at(-1) || 1;
  const alMinuto = (minuti) => {
    const meta = (totale * minuti) / durataMin;
    let i = sforzo.findIndex((s) => s >= meta);
    if (i <= 0) i = i === 0 ? 1 : sforzo.length - 1;
    const t = Math.min(1, Math.max(0, (meta - sforzo[i - 1]) / (sforzo[i] - sforzo[i - 1] || 1)));
    const tra = (a, b) => a + t * (b - a);
    return {
      minuti, km: tra(km[i - 1], km[i]),
      lat: tra(coordinate[i - 1][0], coordinate[i][0]), lon: tra(coordinate[i - 1][1], coordinate[i][1]),
      quota: alt[i] === null ? null : Math.round(tra(alt[i - 1], alt[i])),
    };
  };
  const tappe = [];
  for (let m = 0; m < durataMin; m += 60) tappe.push(alMinuto(m));
  tappe.push(alMinuto(durataMin));
  if (alt[0] !== null) {
    const i = alt.indexOf(Math.max(...alt));
    const minuti = Math.round((sforzo[i] / totale) * durataMin);
    const alto = { minuti, km: km[i], lat: coordinate[i][0], lon: coordinate[i][1], quota: alt[i], alto: true };
    const uguale = tappe.find((x) => Math.abs(x.minuti - minuti) < 5);
    if (uguale) Object.assign(uguale, alto, { minuti: uguale.minuti });
    else tappe.push(alto);
  }
  return { tappe: tappe.sort((a, b) => a.minuti - b.minuti), km: km.at(-1), salita: Math.round(salita),
    profilo: alt[0] === null ? null : km.map((k, i) => [k, alt[i]]) };
}
