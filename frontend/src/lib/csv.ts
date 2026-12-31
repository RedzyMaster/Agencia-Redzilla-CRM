/**
 * Un archivo para Excel: en español separa con punto y coma y necesita la marca UTF-8 para las tildes.
 * Lo que empiece por = + - @ (o por un tabulador o un salto) se abriría como fórmula: se le antepone un apóstrofo.
 */
export function aCsv(filas: unknown[][]) {
  const celda = (v: unknown) => {
    const t = String(v ?? "");
    return `"${(/^[=+\-@\t\r\n]/.test(t) ? `'${t}` : t).replaceAll('"', '""')}"`;
  };
  return `\uFEFF${filas.map((f) => f.map(celda).join(";")).join("\r\n")}`;
}
