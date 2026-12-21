import { describe, expect, it } from 'vitest';
import { enmascararWhatsapp, normalizarWhatsapp, whatsappDuenoSchema } from './whatsapp-dueno.js';

describe('normalizarWhatsapp', () => {
  it('deja el número con indicativo en formato internacional, sin espacios ni guiones', () => {
    expect(normalizarWhatsapp('+57 300 123 4567')).toBe('+573001234567');
    expect(normalizarWhatsapp('+57-300-123-4567')).toBe('+573001234567');
    expect(normalizarWhatsapp('+1 (415) 555 2671')).toBe('+14155552671');
  });

  it('rechaza lo que no trae indicativo o no son solo dígitos', () => {
    expect(normalizarWhatsapp('3001234567')).toBeNull();
    expect(normalizarWhatsapp('+57abc1234567')).toBeNull();
    expect(normalizarWhatsapp('')).toBeNull();
    expect(normalizarWhatsapp('++573001234567')).toBeNull();
  });

  it('rechaza números demasiado cortos o largos', () => {
    expect(normalizarWhatsapp('+57300')).toBeNull();
    expect(normalizarWhatsapp('+5730012345678901')).toBeNull();
  });

  it('un celular de Colombia tiene 10 dígitos y empieza por 3', () => {
    expect(normalizarWhatsapp('+57 600 123 4567')).toBeNull();
    expect(normalizarWhatsapp('+57 300 123 456')).toBeNull();
    expect(normalizarWhatsapp('+57 300 123 45678')).toBeNull();
  });
});

describe('whatsappDuenoSchema', () => {
  it('acepta un número válido y lo guarda normalizado', () => {
    expect(whatsappDuenoSchema.parse({ whatsapp: ' +57 300 123 4567 ' })).toEqual({ whatsapp: '+573001234567' });
  });

  it('acepta null para quitarlo', () => {
    expect(whatsappDuenoSchema.parse({ whatsapp: null })).toEqual({ whatsapp: null });
  });

  it('rechaza un número inválido con un mensaje en español', () => {
    const r = whatsappDuenoSchema.safeParse({ whatsapp: '123' });
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues[0]?.message).toMatch(/indicativo/i);
  });
});

describe('enmascararWhatsapp', () => {
  it('muestra solo el indicativo y los últimos 4 dígitos (para registros sin datos personales)', () => {
    expect(enmascararWhatsapp('+573001234567')).toBe('+57******4567');
    expect(enmascararWhatsapp(null)).toBe('');
  });
});
