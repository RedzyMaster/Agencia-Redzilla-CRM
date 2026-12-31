import { describe, expect, it, vi } from 'vitest';
import { RealtimeService } from './realtime.service.js';

describe('Cerrar las demás sesiones en tiempo real', () => {
  const montar = () => {
    const disconnectSockets = vi.fn();
    const except = vi.fn(() => ({ disconnectSockets }));
    const en = vi.fn(() => ({ except, disconnectSockets }));
    const servicio = new RealtimeService();
    servicio.attach({ in: en } as never);
    return { servicio, en, except, disconnectSockets };
  };

  it('corta las conexiones de esa persona, menos la de la pestaña que lo pidió', () => {
    const { servicio, en, except, disconnectSockets } = montar();
    servicio.cortarOtrasConexiones({ userId: 'u1', salvo: 's1' });
    expect(en).toHaveBeenCalledWith('user:u1');
    expect(except).toHaveBeenCalledWith('s1');
    expect(disconnectSockets).toHaveBeenCalledWith(true);
  });

  it('sin conexión propia, las corta todas', () => {
    const { servicio, except, disconnectSockets } = montar();
    servicio.cortarOtrasConexiones({ userId: 'u1' });
    expect(except).not.toHaveBeenCalled();
    expect(disconnectSockets).toHaveBeenCalledWith(true);
  });
});
