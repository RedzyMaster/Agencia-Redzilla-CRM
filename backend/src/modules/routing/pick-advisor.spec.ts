import { pickAdvisor, type AdvisorCandidate } from './pick-advisor.js';

const a = (userId: string, presence: AdvisorCandidate['presence'] = 'ONLINE', attentionScore = 90): AdvisorCandidate => ({ userId, presence, attentionScore });

describe('pickAdvisor (reparto por turno, carga y puntaje)', () => {
  it('solo asigna a asesores conectados', () => {
    expect(pickAdvisor([a('u1', 'OFFLINE'), a('u2', 'BUSY')], { load: new Map() })).toBeNull();
    expect(pickAdvisor([a('u1', 'OFFLINE'), a('u2')], { load: new Map() })).toBe('u2');
  });

  it('prefiere al de menor carga', () => {
    const load = new Map([
      ['u1', 5],
      ['u2', 1],
    ]);
    expect(pickAdvisor([a('u1'), a('u2')], { load })).toBe('u2');
  });

  it('rota por turno entre iguales', () => {
    const team = [a('u1'), a('u2'), a('u3')];
    expect(pickAdvisor(team, { load: new Map(), lastAssignedUserId: 'u1' })).toBe('u2');
    expect(pickAdvisor(team, { load: new Map(), lastAssignedUserId: 'u3' })).toBe('u1');
  });

  it('quien tiene puntaje bajo el umbral recibe menos leads', () => {
    expect(pickAdvisor([a('u1', 'ONLINE', 40), a('u2', 'ONLINE', 80)], { load: new Map([['u2', 3]]) })).toBe('u2');
  });

  it('excluye a quien dejó vencer el SLA', () => {
    expect(pickAdvisor([a('u1'), a('u2')], { load: new Map(), exclude: ['u1'] })).toBe('u2');
    expect(pickAdvisor([a('u1')], { load: new Map(), exclude: ['u1'] })).toBeNull();
  });
});

describe('pickAdvisor con las reglas de la cuenta', () => {
  const equipo = [a('u1'), a('u2'), a('u3')];
  const load = new Map([['u2', 5]]);

  it('por turnos ignora la carga y el puntaje', () => {
    expect(pickAdvisor([a('u1'), a('u2', 'ONLINE', 10)], { load, lastAssignedUserId: 'u1', modo: 'turnos' })).toBe('u2');
  });

  it('con tope salta a quien llegó', () => {
    expect(pickAdvisor(equipo, { load, lastAssignedUserId: 'u1', modo: 'turnos', tope: 5 })).toBe('u3');
    expect(pickAdvisor([a('u2')], { load, tope: 5 })).toBeNull();
    expect(pickAdvisor([a('u2')], { load, tope: 6 })).toBe('u2');
  });

  it('sin exigir conexión recibe el desconectado, pero nunca el ocupado', () => {
    expect(pickAdvisor([a('u1', 'BUSY'), a('u2', 'OFFLINE')], { load: new Map(), soloConectados: false })).toBe('u2');
  });
});
