import { ServiceUnavailableException } from '@nestjs/common';
import type { Mailer } from '@nestjs/mail';
import { MailService } from './mail.service.js';

const config = vi.hoisted(() => ({ NODE_ENV: 'production', SMTP_USER: '', SMTP_PASSWORD: '' }));
vi.mock('../../config/env.js', () => ({ env: () => config }));

describe('MailService', () => {
  const send = vi.fn<(m: { html: string; text: string }) => Promise<void>>().mockResolvedValue();
  const service = new MailService({ send } as unknown as Mailer);

  beforeEach(() => Object.assign(config, { NODE_ENV: 'production', SMTP_USER: '', SMTP_PASSWORD: '' }));

  it('en producción sin credenciales no está disponible y lo dice', () => {
    expect(service.enabled).toBe(false);
    expect(() => service.assertEnabled()).toThrow(ServiceUnavailableException);
  });

  it('con usuario y contraseña, o fuera de producción, sí', () => {
    Object.assign(config, { SMTP_USER: 'a@empresa.test', SMTP_PASSWORD: 'x' });
    expect(service.enabled).toBe(true);
    Object.assign(config, { NODE_ENV: 'development', SMTP_USER: '', SMTP_PASSWORD: '' });
    expect(service.enabled).toBe(true);
  });

  it('en producción, usuario sin contraseña o contraseña sin usuario no bastan', () => {
    Object.assign(config, { NODE_ENV: 'production', SMTP_USER: 'a@empresa.test', SMTP_PASSWORD: '' });
    expect(service.enabled).toBe(false);
    Object.assign(config, { SMTP_USER: '', SMTP_PASSWORD: 'x' });
    expect(service.enabled).toBe(false);
  });

  it('lo que escribe una persona entra al correo como texto, nunca como HTML', () => {
    service.send({ to: 'a@empresa.test', subject: 'Hola', parrafos: ['Cuenta de «<a href=x>Trampa</a>»'], enlaces: [{ texto: 'Entrar', url: 'https://redzy.test/login' }] });
    const correo = send.mock.lastCall![0];
    expect(correo.html).not.toContain('<a href=x>');
    expect(correo.html).toContain('&lt;a href=x&gt;');
    expect(correo.html).toContain('href="https://redzy.test/login"');
    expect(correo.text).toContain('Entrar: https://redzy.test/login');
  });

  it('un fallo del proveedor no se propaga a quien pide el correo', async () => {
    send.mockRejectedValueOnce(new Error('sin red'));
    expect(() => service.send({ to: 'a@empresa.test', subject: 'Hola', parrafos: [] })).not.toThrow();
    await new Promise((r) => setTimeout(r, 0));
  });

  it('`enviar` espera al proveedor y, si falla, avisa a quien lo pidió (para el recibo)', async () => {
    send.mockRejectedValueOnce(new Error('sin red'));
    await expect(service.enviar({ to: 'a@empresa.test', subject: 'Recibo', parrafos: [] })).rejects.toThrow('sin red');
  });

  it('el detalle (valor, fecha, referencia) se apila en bloques y también va en el texto plano', async () => {
    await service.enviar({ to: 'a@empresa.test', subject: 'Recibo', parrafos: ['Gracias'], detalle: [{ etiqueta: 'Valor pagado', valor: '$ 80.000 COP' }, { etiqueta: 'Referencia', valor: '<b>x</b>' }] });
    const correo = send.mock.lastCall![0];
    expect(correo.html).toContain('Valor pagado');
    expect(correo.html).toContain('$ 80.000 COP');
    expect(correo.html).not.toContain('<b>x</b>');
    expect(correo.html).not.toContain('<table');
    expect(correo.text).toContain('Valor pagado: $ 80.000 COP');
  });

  it('el correo se adapta al celular: ancho máximo, sin ancho fijo, botón táctil de al menos 44 px', async () => {
    await service.enviar({ to: 'a@empresa.test', subject: 'Hola', parrafos: ['Hola'], enlaces: [{ texto: 'Ver', url: 'https://redzy.test' }, { texto: 'Otro', url: 'https://redzy.test/otro' }] });
    const { html } = send.mock.lastCall![0];
    expect(html).toContain('max-width:480px');
    expect(html).not.toMatch(/[^-]width:\d+px/);
    // Todo enlace (el botón y los de abajo) alcanza el toque de 44 px.
    const enlaces = html.match(/<a [^>]*>/g) ?? [];
    expect(enlaces).toHaveLength(2);
    for (const a of enlaces) expect(a).toContain('min-height:44px');
    // Los textos largos bajan de línea en vez de salirse.
    expect(html).toContain('overflow-wrap:anywhere');
    expect(html).toContain('name="viewport"');
  });

  it('contraste AA (4,5:1) en cada par de colores de texto del correo', async () => {
    await service.enviar({ to: 'a@empresa.test', subject: 'Recibo', parrafos: ['Hola'], detalle: [{ etiqueta: 'Valor', valor: '1' }], enlaces: [{ texto: 'Ver', url: 'https://redzy.test' }, { texto: 'Otro', url: 'https://redzy.test/otro' }] });
    const { html } = send.mock.lastCall![0];
    const completo = (hex: string) => hex.replace(/^#(.)(.)(.)$/, '#$1$1$2$2$3$3');
    const luz = (hex: string) => {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
    };
    const contraste = (a: string, b: string) => (Math.max(luz(a), luz(b)) + 0.05) / (Math.min(luz(a), luz(b)) + 0.05);
    const color = (re: RegExp) => completo(re.exec(html)?.[1] ?? '');
    const pares: [string, string, string][] = [
      ['texto del cuerpo', color(/color:(#[0-9a-f]{3,6});font-size:16px/), '#ffffff'],
      ['nombre «Redzy»', color(/font-size:22px;font-weight:800;color:(#[0-9a-f]{3,6})/), '#ffffff'],
      ['etiqueta del detalle', color(/font-size:13px;color:(#[0-9a-f]{3,6})/), color(/padding:4px 16px;background:(#[0-9a-f]{3,6})/)],
      ['texto del botón', color(/background:#[0-9a-f]{3,6};color:(#[0-9a-f]{3,6});text-decoration/), color(/<a [^>]*style="background:(#[0-9a-f]{3,6})/)],
      ['enlace secundario', color(/<a [^>]*style="color:(#[0-9a-f]{3,6});display:inline-block/), '#ffffff'],
    ];
    for (const [nombre, texto, fondo] of pares) {
      expect(texto, nombre).toMatch(/^#[0-9a-f]{6}$/);
      expect(fondo, nombre).toMatch(/^#[0-9a-f]{6}$/);
      expect(contraste(texto, fondo), nombre).toBeGreaterThanOrEqual(4.5);
    }
  });
});
