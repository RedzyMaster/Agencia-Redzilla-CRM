import { describe, expect, it } from 'vitest';
import { toChatHistory } from './agent.prompts.js';

/** La IA también lee lo que no es texto: la ubicación que manda el cliente y lo leído de sus archivos. */
const mensaje = (m: Record<string, unknown>) => ({ type: 'TEXT', direction: 'INBOUND', body: null, payload: null, ...m }) as never;

describe('Ubicaciones en el historial de la IA', () => {
  it('un punto sin nombre llega con sus coordenadas', () => {
    const [primero] = toChatHistory([mensaje({ type: 'LOCATION', payload: { lat: 1.2136, lng: -77.2811 } })], 'ctx');
    expect(primero.content).toContain('[El cliente envió una ubicación: 1.2136, -77.2811]');
  });

  it('un lugar con nombre y dirección los incluye junto a las coordenadas', () => {
    const [primero] = toChatHistory(
      [mensaje({ type: 'LOCATION', body: 'Parque · Calle 1', payload: { lat: 1.2, lng: -77.3, name: 'Parque', address: 'Calle 1' } })],
      'ctx',
    );
    expect(primero.content).toContain('[El cliente envió una ubicación: Parque, Calle 1 (1.2, -77.3)]');
  });

  it('una ubicación sin coordenadas utilizables no inventa nada', () => {
    expect(toChatHistory([mensaje({ type: 'LOCATION', payload: {} })], 'ctx')).toEqual([]);
  });
});
