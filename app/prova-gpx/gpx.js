// PROVA: lettura di un file GPX. Restituisce [[lat, lon], ...] dalla traccia (o dalla rotta).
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
