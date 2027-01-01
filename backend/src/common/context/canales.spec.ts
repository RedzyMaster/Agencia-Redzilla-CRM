import { canalesDe, veElCanal } from './canales.js';

describe('Canales por miembro', () => {
  it('sin lista ve todos', () => {
    expect(canalesDe({ role: 'ADVISOR', channelIds: [] })).toBeUndefined();
    expect(veElCanal({ role: 'MANAGER' }, 'ch-9')).toBe(true);
  });

  it('con lista, solo esos, sea gerente, asesor u observador', () => {
    for (const role of ['MANAGER', 'ADVISOR', 'VIEWER']) {
      expect(veElCanal({ role, channelIds: ['a'] }, 'a')).toBe(true);
      expect(veElCanal({ role, channelIds: ['a'] }, 'b')).toBe(false);
    }
  });

  it('propietario y administrador ven todos aunque haya una lista guardada', () => {
    for (const role of ['OWNER', 'ADMIN']) expect(veElCanal({ role, channelIds: ['a'] }, 'b')).toBe(true);
  });
});
