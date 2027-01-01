import { sinRepetidos } from './envios-repetidos.js';

/** Qué deja repetir: solo lo que el cliente vuelve a pedir después de haberlo recibido. */
describe('No repetir envíos', () => {
  const catalogo = { code: 'A1', name: 'Catalogo de tareas.pdf', kind: 'DOCUMENT' };
  const local = { code: 'A2', name: 'El local', kind: 'LOCATION' };
  const enviado = (name: string) => ({ type: 'DOCUMENT', direction: 'OUTBOUND', body: null, status: 'SENT', payload: { agentFile: name } });
  const cliente = (body: string) => ({ type: 'TEXT', direction: 'INBOUND', body });
  const sale = (archivo: typeof catalogo, texto: string) => sinRepetidos([archivo], [enviado(archivo.name), cliente(texto)], null).length === 1;

  it.each(['reenvíalo porfa', 'no me llegó', 'mándalo otra vez', 'envíamelo de nuevo', 'pásame el catálogo', 'el catálogo otra vez'])('repite con «%s»', (texto) => {
    expect(sale(catalogo, texto)).toBe(true);
  });

  it.each(['cual es el plan mas barato?', 'ya vi el catálogo, gracias', 'cuánto demoran las tareas?', 'hola de nuevo'])('no repite con «%s»', (texto) => {
    expect(sale(catalogo, texto)).toBe(false);
  });

  it('el lugar se repite si vuelve a preguntar dónde, no por cualquier «dónde»', () => {
    expect(sale(local, '¿me repites la dirección?')).toBe(true);
    expect(sale(local, 'dónde queda?')).toBe(true);
    expect(sale(local, 'desde dónde puedo pagar?')).toBe(false);
  });

  it('lo que nunca se envió, o no salió, pasa igual que antes', () => {
    expect(sinRepetidos([catalogo], [cliente('hola')], null)).toHaveLength(1);
    expect(sinRepetidos([catalogo], [{ ...enviado(catalogo.name), status: 'FAILED' }, cliente('hola')], null)).toHaveLength(1);
  });
});
