/** P4 · El WhatsApp del dueño: indicativo + número. Misma regla que el servidor (`whatsapp-dueno.ts` del backend); el servidor decide. */
export const PAISES = [
  { indicativo: "57", nombre: "Colombia", ejemplo: "300 123 4567" },
  { indicativo: "52", nombre: "México", ejemplo: "55 1234 5678" },
  { indicativo: "54", nombre: "Argentina", ejemplo: "11 2345 6789" },
  { indicativo: "56", nombre: "Chile", ejemplo: "9 1234 5678" },
  { indicativo: "51", nombre: "Perú", ejemplo: "912 345 678" },
  { indicativo: "593", nombre: "Ecuador", ejemplo: "99 123 4567" },
  { indicativo: "58", nombre: "Venezuela", ejemplo: "412 123 4567" },
  { indicativo: "507", nombre: "Panamá", ejemplo: "6123 4567" },
  { indicativo: "34", nombre: "España", ejemplo: "612 345 678" },
  { indicativo: "1", nombre: "Estados Unidos", ejemplo: "415 555 2671" },
] as const;

export const MENSAJE_WHATSAPP = "Escribe tu WhatsApp con el indicativo del país, por ejemplo +57 300 123 4567.";

/** Junta el indicativo y lo que la persona escribió. Devuelve el número en formato internacional o null si no es válido. */
export function armarWhatsapp(indicativo: string, numero: string): string | null {
  const digitos = numero.replace(/\D/g, "");
  const completo = `${indicativo}${digitos}`;
  if (completo.length < 8 || completo.length > 15) return null;
  if (indicativo === "57" && !/^3\d{9}$/.test(digitos)) return null;
  return `+${completo}`;
}

/** Parte un número guardado (+573001234567) en indicativo y resto, para volver a mostrarlo en el formulario. */
export function separarWhatsapp(guardado: string | null | undefined): { indicativo: string; numero: string } {
  if (!guardado) return { indicativo: "57", numero: "" };
  const digitos = guardado.replace(/\D/g, "");
  const pais = [...PAISES].sort((a, b) => b.indicativo.length - a.indicativo.length).find((p) => digitos.startsWith(p.indicativo));
  return pais ? { indicativo: pais.indicativo, numero: digitos.slice(pais.indicativo.length) } : { indicativo: "57", numero: digitos };
}

/** Para mostrarlo: «+57 300 123 4567». */
export function formatearWhatsapp(guardado: string): string {
  const { indicativo, numero } = separarWhatsapp(guardado);
  const trozos = indicativo === "57" ? [numero.slice(0, 3), numero.slice(3, 6), numero.slice(6)] : [numero];
  return `+${indicativo} ${trozos.filter(Boolean).join(" ")}`;
}
