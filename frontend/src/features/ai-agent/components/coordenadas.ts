/** «1.2136, -77.2811», como lo copia Google Maps. */
export function coordenadas(texto: string) {
  const m = /^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/.exec(texto);
  const lat = Number(m?.[1]);
  const lng = Number(m?.[2]);
  return m && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null;
}
