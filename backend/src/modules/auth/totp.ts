import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

/**
 * X7 · Códigos de un solo uso por tiempo (RFC 6238: SHA-1, 6 cifras, 30 segundos), lo que entienden las aplicaciones
 * de códigos (Google Authenticator, Microsoft Authenticator, 1Password…).
 */
const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const PASO_SEGUNDOS = 30;
const CIFRAS = 6;
export const EMISOR = 'Redzy Admin';

export function generarSecreto(): string {
  let bits = '';
  for (const byte of randomBytes(20)) bits += byte.toString(2).padStart(8, '0');
  return bits.match(/.{5}/g)!.map((b) => BASE32[parseInt(b, 2)]).join('');
}

function aBytes(secreto: string): Buffer {
  let bits = '';
  for (const c of secreto) bits += BASE32.indexOf(c).toString(2).padStart(5, '0');
  return Buffer.from((bits.match(/.{8}/g) ?? []).map((b) => parseInt(b, 2)));
}

/** Número del intervalo de 30 segundos en que cae un momento. */
export const pasoEn = (ms: number) => Math.floor(ms / 1000 / PASO_SEGUNDOS);

export function codigoDe(secreto: string, paso: number): string {
  const contador = Buffer.alloc(8);
  contador.writeBigUInt64BE(BigInt(paso));
  const mac = createHmac('sha1', aBytes(secreto)).update(contador).digest();
  const desde = mac[mac.length - 1] & 0x0f;
  return String((mac.readUInt32BE(desde) & 0x7fffffff) % 10 ** CIFRAS).padStart(CIFRAS, '0');
}

/** El intervalo al que pertenece el código (el actual o uno vecino, por relojes corridos), o `null` si no vale. */
export function pasoDelCodigo(secreto: string, codigo: string, ahora: number): number | null {
  if (!/^\d{6}$/.test(codigo)) return null;
  const actual = pasoEn(ahora);
  let hallado: number | null = null;
  for (const paso of [actual - 1, actual, actual + 1]) {
    if (timingSafeEqual(Buffer.from(codigoDe(secreto, paso)), Buffer.from(codigo))) hallado = paso;
  }
  return hallado;
}

export function urlParaLaAplicacion(secreto: string, correo: string): string {
  const etiqueta = `${encodeURIComponent(EMISOR)}:${encodeURIComponent(correo)}`;
  return `otpauth://totp/${etiqueta}?secret=${secreto}&issuer=${encodeURIComponent(EMISOR)}&algorithm=SHA1&digits=${CIFRAS}&period=${PASO_SEGUNDOS}`;
}
