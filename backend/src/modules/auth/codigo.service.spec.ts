import { conexionDe } from './codigo.service.js';

describe('conexionDe', () => {
  it('con IPv4 es la dirección entera', () => {
    expect(conexionDe('10.1.2.3')).toBe('10.1.2.3');
    expect(conexionDe('::ffff:10.1.2.3')).toBe('::ffff:10.1.2.3');
  });

  it('con IPv6 es la red /64, se escriba como se escriba', () => {
    const red = conexionDe('2001:db8:0:1:aaaa:bbbb:cccc:dddd');
    expect(conexionDe('2001:0db8:0000:0001::1')).toBe(red);
    expect(conexionDe('2001:db8:0:1::')).toBe(red);
    expect(conexionDe('2001:db8:0:2::1')).not.toBe(red);
    expect(conexionDe('2001:db8::1')).toBe(conexionDe('2001:db8:0:0:9::'));
  });
});
