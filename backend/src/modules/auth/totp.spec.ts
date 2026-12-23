import { describe, expect, it } from 'vitest';
import { codigoDe, generarSecreto, pasoDelCodigo, pasoEn, urlParaLaAplicacion } from './totp.js';

// RFC 6238, apéndice B (SHA-1, secreto «12345678901234567890»), recortado a 6 cifras.
const RFC = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';

describe('códigos de un solo uso por tiempo (X7)', () => {
  it('coincide con los vectores del estándar', () => {
    for (const [segundos, codigo] of [[59, '287082'], [1111111109, '081804'], [1234567890, '005924'], [2000000000, '279037']] as const) {
      expect(codigoDe(RFC, pasoEn(segundos * 1000))).toBe(codigo);
    }
  });

  it('acepta el intervalo actual y los vecinos (relojes corridos), y ninguno más', () => {
    const ahora = 1234567890_000;
    const paso = pasoEn(ahora);
    for (const d of [-1, 0, 1]) expect(pasoDelCodigo(RFC, codigoDe(RFC, paso + d), ahora)).toBe(paso + d);
    for (const d of [-2, 2]) expect(pasoDelCodigo(RFC, codigoDe(RFC, paso + d), ahora)).toBeNull();
  });

  it('rechaza lo que no son 6 cifras', () => {
    for (const malo of ['', '12345', '1234567', 'abcdef']) expect(pasoDelCodigo(RFC, malo, Date.now())).toBeNull();
  });

  it('cada secreto es distinto, de 160 bits en base32', () => {
    const a = generarSecreto();
    expect(a).toMatch(/^[A-Z2-7]{32}$/);
    expect(generarSecreto()).not.toBe(a);
  });

  it('la dirección para la aplicación lleva el secreto, el correo y el emisor', () => {
    const url = new URL(urlParaLaAplicacion(RFC, 'op@redzy.app'));
    expect(url.protocol).toBe('otpauth:');
    expect(decodeURIComponent(url.pathname)).toBe('/Redzy Admin:op@redzy.app');
    expect(url.searchParams.get('secret')).toBe(RFC);
    expect(url.searchParams.get('issuer')).toBe('Redzy Admin');
  });
});
