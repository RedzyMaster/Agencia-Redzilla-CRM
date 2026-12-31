import { crc32, deflateRawSync } from 'node:zlib';

/** Un zip de verdad, como el que guardan Word y Excel. */
export function zip(partes: Record<string, string | Buffer>, comprimir = true, yaComprimidas: Record<string, Buffer> = {}): Uint8Array {
  const locales: Buffer[] = [];
  const indice: Buffer[] = [];
  let desde = 0;
  const todas = [...Object.entries(partes), ...Object.entries(yaComprimidas)];
  for (const [nombre, texto] of todas) {
    const hecha = nombre in yaComprimidas;
    const crudo = Buffer.from(hecha ? '' : texto);
    const datos = hecha ? Buffer.from(texto) : comprimir ? deflateRawSync(crudo) : crudo;
    const n = Buffer.from(nombre);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(comprimir ? 8 : 0, 8);
    local.writeUInt32LE(crc32(crudo), 14);
    local.writeUInt32LE(datos.length, 18);
    local.writeUInt32LE(crudo.length, 22);
    local.writeUInt16LE(n.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(comprimir ? 8 : 0, 10);
    central.writeUInt32LE(crc32(crudo), 16);
    central.writeUInt32LE(datos.length, 20);
    central.writeUInt32LE(crudo.length, 24);
    central.writeUInt16LE(n.length, 28);
    central.writeUInt32LE(desde, 42);
    locales.push(local, n, datos);
    indice.push(central, n);
    desde += 30 + n.length + datos.length;
  }
  const cola = Buffer.alloc(22);
  cola.writeUInt32LE(0x06054b50, 0);
  cola.writeUInt16LE(todas.length, 8);
  cola.writeUInt16LE(todas.length, 10);
  cola.writeUInt32LE(Buffer.concat(indice).length, 12);
  cola.writeUInt32LE(desde, 16);
  return new Uint8Array(Buffer.concat([...locales, ...indice, cola]));
}

/** Con partes entregadas ya comprimidas (para armar las raras). */
export const zipCrudo = (partes: Record<string, string | Buffer>, yaComprimidas: Record<string, Buffer>) => zip(partes, true, yaComprimidas);
