/** Una celda de CSV. Lo que Excel tomaría como fórmula sale como texto (inyección de fórmulas). */
export function csvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[";\n\r,]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** Con BOM para que Excel lea las tildes, y «;», que es el separador que espera Excel en Colombia. */
export const toCsv = (rows: string[][]) => `\uFEFF${rows.map((r) => r.map(csvCell).join(';')).join('\r\n')}\r\n`;
