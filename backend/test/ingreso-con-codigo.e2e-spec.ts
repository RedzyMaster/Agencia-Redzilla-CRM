/** Ingreso con código al correo, sin contraseña. Contra la base de pruebas; los correos quedan en memoria. */
import { Test } from '@nestjs/testing';
import { StandardSchemaValidationPipe } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { InMemoryMailTransport, MailTransport } from '@nestjs/mail';
import argon2 from 'argon2';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service.js';
import { CodigoService } from '../src/modules/auth/codigo.service.js';
import { env } from '../src/config/env.js';
import { VERSION_TERMINOS } from '../src/modules/legal/version.js';

const marca = `codigo-${Date.now().toString(36)}`;

describe('Ingreso con código al correo', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  const buzon = new InMemoryMailTransport();
  let ip = 0;

  const post = (ruta: string, cuerpo: object) => request(app.getHttpServer()).post(`/api${ruta}`).set('x-forwarded-for', `10.9.${Math.floor(ip / 250)}.${(ip++ % 250) + 1}`).send(cuerpo);
  const correosA = (email: string) => buzon.filter({ to: email });
  const otro = (codigo: string) => (codigo === '000000' ? '111111' : '000000');
  /** La llave que entregó el último pedido de cada correo: el código solo sirve junto con ella. */
  const llaves = new Map<string, string>();
  const llaveDe = (email: string) => llaves.get(email.toLowerCase()) ?? 'sin-pedir-nada';
  const entrar = (email: string, codigo: string, solicitud = llaveDe(email)) => post('/auth/codigo/entrar', { email, codigo, solicitud });
  /** Pide desde una conexión fija, como haría siempre el mismo aparato. */
  const desde = (conexion: string, email: string) => request(app.getHttpServer()).post('/api/auth/codigo').set('x-forwarded-for', conexion).send({ email });
  const esperar = () => new Promise((r) => setTimeout(r, 300));
  /** Crea una persona con su cuenta, sin contraseña (como quien se registró con Google). */
  async function persona(nombre: string, extra: { isPlatformAdmin?: boolean } = {}) {
    const email = `${marca}-${nombre}@codigo.test`;
    const agency = await prisma.agency.findFirstOrThrow();
    const account = await prisma.account.create({ data: { agencyId: agency.id, name: marca, slug: `${marca}-${nombre}` } });
    const user = await prisma.user.create({ data: { email, name: nombre, passwordHash: null, isPlatformAdmin: extra.isPlatformAdmin ?? false, memberships: { create: { accountId: account.id, role: 'OWNER' } } } });
    return { email, id: user.id };
  }
  async function pedir(email: string, conexion?: string) {
    const antes = correosA(email).length;
    const res = await (conexion ? desde(conexion, email) : post('/auth/codigo', { email })).expect(202);
    llaves.set(email.toLowerCase(), res.body.solicitud);
    await vi.waitFor(() => expect(correosA(email).length).toBeGreaterThan(antes), { timeout: 5000 });
    return /Tu código: (\d{6})/.exec(correosA(email).at(-1)!.text ?? '')![1]!;
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).overrideProvider(MailTransport).useValue(buzon).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    app.set('trust proxy', 1);
    app.setGlobalPrefix('api');
    app.use(cookieParser());
    app.useGlobalPipes(new StandardSchemaValidationPipe());
    await app.init();
    prisma = moduleRef.get(PrismaService);
  });

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { email: { startsWith: marca } } });
    await prisma.account.deleteMany({ where: { name: marca } });
    await prisma.accessCode.deleteMany({ where: { email: { startsWith: marca } } });
    await app.close();
  });

  it('el correo trae el código fuera del asunto y entrar con él abre sesión una sola vez', async () => {
    const { email } = await persona('entra');
    const codigo = await pedir(email.toUpperCase().toLowerCase());
    expect(correosA(email).at(-1)!.subject).not.toContain(codigo);
    const res = await entrar(email.toUpperCase(), codigo).expect(200);
    expect(res.body.user.email).toBe(email);
    expect(res.headers['set-cookie']).toBeDefined();
    await entrar(email, codigo).expect(400);
  });

  it('un correo sin usuario recibe la misma respuesta y ningún mensaje', async () => {
    const email = `${marca}-nadie@codigo.test`;
    const res = await post('/auth/codigo', { email }).expect(202);
    expect(res.body).toEqual({ ok: true, solicitud: expect.any(String) });
    llaves.set(email, res.body.solicitud);
    await new Promise((r) => setTimeout(r, 300));
    expect(correosA(email)).toHaveLength(0);
    await entrar(email, '123456').expect(400);
  });

  it('a los 5 fallos el código se anula, aunque lleguen a la vez', async () => {
    const { email } = await persona('fallos');
    const codigo = await pedir(email);
    await Promise.all(Array.from({ length: 5 }, () => entrar(email, otro(codigo)).expect(400)));
    await entrar(email, codigo).expect(400);
  });

  it('tras 4 fallos el correcto todavía entra', async () => {
    const { email } = await persona('cuatro');
    const codigo = await pedir(email);
    for (let i = 0; i < 4; i++) await entrar(email, otro(codigo)).expect(400);
    await entrar(email, codigo).expect(200);
  });

  it('el mismo código dos veces a la vez solo abre una sesión', async () => {
    const { email } = await persona('a-la-vez');
    const codigo = await pedir(email);
    const dos = await Promise.all([entrar(email, codigo), entrar(email, codigo)]);
    expect(dos.map((r) => r.status).sort()).toEqual([200, 400]);
  });

  it('el código dura 10 minutos', async () => {
    const { email } = await persona('dura');
    await pedir(email);
    const { expiresAt, createdAt } = await prisma.accessCode.findFirstOrThrow({ where: { email } });
    expect(Math.round((expiresAt.getTime() - createdAt.getTime()) / 60_000)).toBe(10);
  });

  it('usado el código nuevo, el anterior tampoco sirve', async () => {
    const { email } = await persona('anterior');
    const primero = await pedir(email);
    const segundo = await pedir(email);
    await entrar(email, segundo).expect(200);
    await entrar(email, primero).expect(400);
  });

  it('no más de 60 códigos de ingreso al día por correo, y no le quitan los de invitación', async () => {
    const { email } = await persona('diario');
    const hace = new Date(Date.now() - 3_600_000);
    await prisma.accessCode.createMany({ data: Array.from({ length: 60 }, () => ({ clave: `ingreso:${email}:otra`, email, codeHash: 'x', expiresAt: hace, createdAt: hace })) });
    await post('/auth/codigo', { email }).expect(202);
    await new Promise((r) => setTimeout(r, 300));
    expect(correosA(email)).toHaveLength(0);
    expect(await app.get(CodigoService, { strict: false }).nuevo('invitacion:otra', email)).toMatch(/^\d{6}$/);
  });

  it('vence, y un código no sirve con la llave de otro pedido', async () => {
    const { email } = await persona('vence');
    const primero = await pedir(email);
    const segundo = await pedir(email);
    if (primero !== segundo) await entrar(email, primero).expect(400);
    await prisma.accessCode.updateMany({ where: { email }, data: { expiresAt: new Date(Date.now() - 1000) } });
    await entrar(email, segundo).expect(400);
  });

  it('el cuarto pedido en 15 minutos desde la misma conexión no envía nada', async () => {
    const { email } = await persona('insiste');
    for (let i = 0; i < 3; i++) await pedir(email, '10.50.0.1');
    await desde('10.50.0.1', email).expect(202);
    await esperar();
    expect(correosA(email)).toHaveLength(3);
  });

  it('quien pide códigos con el correo de otra persona no le anula el suyo, ni le gasta intentos ni su cupo', async () => {
    const { email } = await persona('victima');
    const mio = await pedir(email, '10.60.0.1');
    const miLlave = llaveDe(email);
    const ajeno = (await desde('10.60.0.2', email).expect(202)).body.solicitud;
    for (let i = 0; i < 6; i++) await entrar(email, otro(mio), ajeno).expect(400);
    for (let i = 0; i < 5; i++) await desde('10.60.0.2', email).expect(202);
    await esperar();
    // El propio más los tres de la otra conexión.
    expect(correosA(email)).toHaveLength(4);
    await pedir(email, '10.60.0.1');
    await entrar(email, mio, miLlave).expect(200);
  });

  it('entre todas las conexiones no pasan de 10 cada 15 minutos', async () => {
    const { email } = await persona('muchas');
    for (let i = 0; i < 12; i++) await desde(`10.70.0.${i + 1}`, email).expect(202);
    await esperar();
    expect(correosA(email)).toHaveLength(10);
  });

  it('reenviar con la misma llave anula el anterior; con la llave de otra conexión se da una nueva', async () => {
    const { email } = await persona('reenvia');
    const primero = await pedir(email, '10.80.0.1');
    const llave = llaveDe(email);
    const otra = (await desde('10.80.0.2', email).expect(202)).body.solicitud;
    const res = await request(app.getHttpServer()).post('/api/auth/codigo').set('x-forwarded-for', '10.80.0.1').send({ email, solicitud: llave }).expect(202);
    expect(res.body.solicitud).toBe(llave);
    const ajena = await request(app.getHttpServer()).post('/api/auth/codigo').set('x-forwarded-for', '10.80.0.1').send({ email, solicitud: otra }).expect(202);
    expect(ajena.body.solicitud).not.toBe(otra);
    await entrar(email, primero, llave).expect(400);
  });

  it('con IPv6 las direcciones de una misma red cuentan como una conexión', async () => {
    const { email } = await persona('ipv6');
    for (let i = 1; i <= 3; i++) await pedir(email, `2001:db8:0:1::${i}`);
    await desde('2001:db8:0:1::4', email).expect(202);
    await esperar();
    expect(correosA(email)).toHaveLength(3);
  });

  it('desde una conexión no pasan de 20 al día', async () => {
    const { email } = await persona('veinte');
    await pedir(email, '10.90.0.1');
    const prefijo = llaveDe(email).split('.')[0];
    const hace = new Date(Date.now() - 3_600_000);
    await prisma.accessCode.createMany({ data: Array.from({ length: 19 }, () => ({ clave: `ingreso:${email}:${prefijo}.x`, email, codeHash: 'x', expiresAt: hace, createdAt: hace })) });
    await desde('10.90.0.1', email).expect(202);
    await esperar();
    expect(correosA(email)).toHaveLength(1);
  });

  it('sin la llave del pedido no se entra', async () => {
    const { email } = await persona('sin-llave');
    const codigo = await pedir(email);
    await post('/auth/codigo/entrar', { email, codigo }).expect(400);
    await entrar(email, codigo, 'llave-inventada-0000').expect(400);
    await entrar(email, codigo).expect(200);
  });

  it('el equipo de la plataforma solo entra con código si las audiencias están exigidas, y nunca al panel', async () => {
    const { email, id } = await persona('operador', { isPlatformAdmin: true });
    const original = env().ADMIN_AUDIENCE_ENFORCED;
    try {
      Object.assign(env(), { ADMIN_AUDIENCE_ENFORCED: false });
      await post('/auth/codigo', { email }).expect(202);
      await new Promise((r) => setTimeout(r, 300));
      expect(correosA(email)).toHaveLength(0);
      // Ni acertando el número: el servidor tampoco lo acepta.
      const acertado = await app.get(CodigoService, { strict: false }).nuevo(`ingreso:${email}:llave-de-operador`, email);
      await entrar(email, acertado!, 'llave-de-operador').expect(400);
      Object.assign(env(), { ADMIN_AUDIENCE_ENFORCED: true });
      await entrar(email, await pedir(email)).expect(200);
      expect(await prisma.refreshToken.count({ where: { userId: id, audience: 'admin' } })).toBe(0);
    } finally {
      Object.assign(env(), { ADMIN_AUDIENCE_ENFORCED: original });
    }
  });

  it('sin correo en el servidor, la pantalla sabe que no hay código', async () => {
    const original = env().NODE_ENV;
    const credenciales = [env().SMTP_USER, env().SMTP_PASSWORD];
    expect((await request(app.getHttpServer()).get('/api/auth/codigo').expect(200)).body).toEqual({ disponible: true, clave: true });
    try {
      Object.assign(env(), { NODE_ENV: 'production', SMTP_USER: undefined, SMTP_PASSWORD: undefined });
      expect((await request(app.getHttpServer()).get('/api/auth/codigo').expect(200)).body).toEqual({ disponible: false, clave: true });
      await post('/auth/codigo', { email: `${marca}-x@codigo.test` }).expect(503);
    } finally {
      Object.assign(env(), { NODE_ENV: original, SMTP_USER: credenciales[0], SMTP_PASSWORD: credenciales[1] });
    }
  });

  describe('sin contraseña, como en producción', () => {
    const buena = 'Redzy2026!larga';
    let original: boolean;
    beforeAll(() => {
      original = env().PASSWORD_LOGIN;
      Object.assign(env(), { PASSWORD_LOGIN: false });
    });
    afterAll(() => Object.assign(env(), { PASSWORD_LOGIN: original }));

    async function conClaveGuardada(nombre: string, extra: { isPlatformAdmin?: boolean } = {}) {
      const p = await persona(nombre, extra);
      await prisma.user.update({ where: { id: p.id }, data: { passwordHash: await argon2.hash(buena, { type: argon2.argon2id }) } });
      return p;
    }
    const olvide = async (email: string) => {
      await post('/auth/password/forgot', { email }).expect(202);
      await esperar();
      return /clave\/nueva#([\w-]+)/.exec(correosA(email).at(-1)?.text ?? '')?.[1];
    };

    it('la contraseña buena ya no entra, tampoco la de un operador; la pantalla lo sabe', async () => {
      for (const p of [await conClaveGuardada('no-entra'), await conClaveGuardada('op-no-entra', { isPlatformAdmin: true })]) {
        const res = await post('/auth/login', { email: p.email, password: buena }).expect(401);
        expect(res.body.message).toContain('Ya no se entra con contraseña');
        expect(await prisma.refreshToken.count({ where: { userId: p.id } })).toBe(0);
      }
      expect((await request(app.getHttpServer()).get('/api/auth/codigo').expect(200)).body).toEqual({ disponible: true, clave: false });
    });

    it('a un cliente no se le envía enlace de contraseña ni le sirve uno anterior', async () => {
      const p = await conClaveGuardada('sin-enlace');
      expect(await olvide(p.email)).toBeUndefined();
      Object.assign(env(), { PASSWORD_LOGIN: true });
      const viejo = await olvide(p.email);
      expect(viejo).toBeDefined();
      Object.assign(env(), { PASSWORD_LOGIN: false });
      await post('/auth/password/reset', { token: viejo, password: 'OtraClave2026!' }).expect(400);
    });

    it('un operador la cambia para su panel, sin que eso le abra el CRM', async () => {
      const p = await conClaveGuardada('op-cambia', { isPlatformAdmin: true });
      const res = await post('/auth/password/reset', { token: await olvide(p.email), password: 'OtraClave2026!' }).expect(200);
      expect(res.body).toEqual({ accessToken: null });
      expect(res.headers['set-cookie']).toBeUndefined();
      await post('/admin-auth/login', { email: p.email, password: 'OtraClave2026!' }).expect(200);
    });

    it('sin correo en el servidor la contraseña vuelve sola', async () => {
      const p = await conClaveGuardada('sin-correo');
      const antes = [env().NODE_ENV, env().SMTP_USER, env().SMTP_PASSWORD] as const;
      try {
        Object.assign(env(), { NODE_ENV: 'production', SMTP_USER: undefined, SMTP_PASSWORD: undefined });
        expect((await request(app.getHttpServer()).get('/api/auth/codigo').expect(200)).body).toEqual({ disponible: false, clave: true });
        await post('/auth/login', { email: p.email, password: buena }).expect(200);
      } finally {
        Object.assign(env(), { NODE_ENV: antes[0], SMTP_USER: antes[1], SMTP_PASSWORD: antes[2] });
      }
    });

    it('registrar un correo que ya existe avisa sin enlace de contraseña, y no más de 3 veces', async () => {
      const p = await conClaveGuardada('ya-existe');
      for (let i = 0; i < 5; i++) await post('/auth/register', { businessName: 'Otra', email: p.email, termsVersion: VERSION_TERMINOS }).expect(202);
      await esperar();
      expect(correosA(p.email)).toHaveLength(3);
      for (const correo of correosA(p.email)) expect(correo.text).not.toContain('clave/nueva');
    });

    it('la sesión dice quién usa contraseña, y a un miembro no se le puede mandar el enlace', async () => {
      const cliente = await persona('dice-cliente');
      const operador = await persona('dice-operador', { isPlatformAdmin: true });
      const exigidas = env().ADMIN_AUDIENCE_ENFORCED;
      try {
        Object.assign(env(), { ADMIN_AUDIENCE_ENFORCED: true });
        const yo = async (email: string) => {
          const res = await entrar(email, await pedir(email)).expect(200);
          return { user: res.body.user, token: res.body.accessToken as string };
        };
        const uno = await yo(cliente.email);
        expect(uno.user.usaClave).toBe(false);
        expect((await yo(operador.email)).user.usaClave).toBe(true);
        const miembro = await prisma.membership.findFirstOrThrow({ where: { userId: cliente.id } });
        await post(`/members/${miembro.id}/password-reset`, {}).set('authorization', `Bearer ${uno.token}`).set('x-account-id', miembro.accountId).expect(400);
      } finally {
        Object.assign(env(), { ADMIN_AUDIENCE_ENFORCED: exigidas });
      }
    });

    it('crear una empresa con contraseña inicial se rechaza', async () => {
      const operador = await conClaveGuardada('crea', { isPlatformAdmin: true });
      Object.assign(env(), { PASSWORD_LOGIN: true });
      const token = (await post('/auth/login', { email: operador.email, password: buena }).expect(200)).body.accessToken as string;
      Object.assign(env(), { PASSWORD_LOGIN: false });
      const agency = await prisma.agency.findFirstOrThrow();
      const res = await post('/admin/accounts', { agencyId: agency.id, name: marca, slug: `${marca}-con-clave`, ownerEmail: `${marca}-dueno@codigo.test`, ownerName: 'Dueño', ownerPassword: buena })
        .set('authorization', `Bearer ${token}`)
        .expect(400);
      expect(res.body.message).toContain('Ya no se entra con contraseña');
    });

    it('con PASSWORD_LOGIN encendido vuelve a entrar', async () => {
      const p = await conClaveGuardada('vuelta');
      Object.assign(env(), { PASSWORD_LOGIN: true });
      await post('/auth/login', { email: p.email, password: buena }).expect(200);
      Object.assign(env(), { PASSWORD_LOGIN: false });
    });
  });
});
