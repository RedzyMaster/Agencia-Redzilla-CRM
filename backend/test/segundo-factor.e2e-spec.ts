/**
 * X7 · Segundo factor de los operadores contra la base de pruebas: sin código no hay sesión, la primera vez se activa,
 * un código no sirve dos veces, hay recuperación y todo queda auditado.
 */
import { Test } from '@nestjs/testing';
import { StandardSchemaValidationPipe, type INestApplication } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service.js';
import { codigoDe, pasoEn } from '../src/modules/auth/totp.js';

const CLAVE = 'Redzy2026!';
const OPERADOR = 'operador@redzy.app';
const OTRO = 'operador2.x7@redzy.app';

describe('Segundo factor para operadores (X7)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let otroId: string;
  let operadorId: string;

  const http = () => request(app.getHttpServer());
  const entrar = (email: string) => http().post('/api/admin-auth/login').send({ email, password: CLAVE });
  const codigoActual = (secreto: string, desfase = 0) => codigoDe(secreto, pasoEn(Date.now()) + desfase);
  const limpiar = async (email: string) => {
    const u = await prisma.user.update({ where: { email }, data: { totpSecreto: null, totpActivadoAt: null, totpUltimoPaso: null, totpIntentos: 0, totpBloqueadoHasta: null } });
    await prisma.codigoDeRecuperacion.deleteMany({ where: { userId: u.id } });
    await prisma.refreshToken.deleteMany({ where: { userId: u.id } });
    return u.id;
  };
  /** Activa desde cero y devuelve lo que la persona guardaría. */
  const activar = async (email: string) => {
    await limpiar(email);
    const inicio = await entrar(email).expect(200);
    const res = await http().post('/api/admin-auth/activar').send({ desafio: inicio.body.desafio, codigo: codigoActual(inicio.body.secreto, -1) }).expect(200);
    return { secreto: inicio.body.secreto as string, codigos: res.body.codigosDeRecuperacion as string[], token: res.body.accessToken as string };
  };
  const conCodigo = async (email: string, codigo: string) => {
    const inicio = await entrar(email).expect(200);
    return http().post('/api/admin-auth/codigo').send({ desafio: inicio.body.desafio, codigo });
  };
  const anotaciones = (accion: string, desde: Date) => prisma.auditLog.findMany({ where: { action: accion, createdAt: { gte: desde } } });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.use(cookieParser());
    app.useGlobalPipes(new StandardSchemaValidationPipe());
    await app.init();
    prisma = moduleRef.get(PrismaService);
    const op = await prisma.user.findUniqueOrThrow({ where: { email: OPERADOR } });
    operadorId = op.id;
    const otro = await prisma.user.upsert({
      where: { email: OTRO },
      create: { email: OTRO, name: 'Segundo Operador', passwordHash: op.passwordHash, isPlatformAdmin: true },
      update: { passwordHash: op.passwordHash, isPlatformAdmin: true },
    });
    otroId = otro.id;
  }, 90_000);

  afterAll(async () => {
    await limpiar(OPERADOR);
    await prisma.user.delete({ where: { id: otroId } });
    await app.close();
  });

  it('la contraseña sola no abre sesión: ni token ni cookie', async () => {
    await limpiar(OPERADOR);
    const res = await entrar(OPERADOR).expect(200);
    expect(res.body.paso).toBe('activar');
    expect(res.body.accessToken).toBeUndefined();
    expect(res.headers['set-cookie']).toBeUndefined();
    expect(res.body.secreto).toMatch(/^[A-Z2-7]{32}$/);
  });

  it('el comprobante del paso de contraseña no sirve como sesión', async () => {
    await limpiar(OPERADOR);
    const { body } = await entrar(OPERADOR).expect(200);
    for (const ruta of ['/api/admin-auth/me', '/api/auth/me', '/api/admin/accounts']) {
      await http().get(ruta).set('authorization', `Bearer ${body.desafio}`).expect(401);
    }
  });

  it('activar pide un código correcto, guarda la clave cifrada y entrega 10 códigos una sola vez', async () => {
    await limpiar(OPERADOR);
    const desde = new Date();
    const inicio = await entrar(OPERADOR).expect(200);
    await http().post('/api/admin-auth/activar').send({ desafio: inicio.body.desafio, codigo: '000000' }).expect(401);
    const res = await http().post('/api/admin-auth/activar').send({ desafio: inicio.body.desafio, codigo: codigoActual(inicio.body.secreto) }).expect(200);
    expect(res.body.accessToken).toBeTruthy();
    expect(String(res.headers['set-cookie'])).toContain('redzy_art=');
    expect(res.body.codigosDeRecuperacion).toHaveLength(10);
    const u = await prisma.user.findUniqueOrThrow({ where: { id: operadorId } });
    expect(u.totpSecreto).not.toContain(inicio.body.secreto);
    expect(u.totpSecreto?.startsWith('v1:')).toBe(true);
    const guardados = await prisma.codigoDeRecuperacion.findMany({ where: { userId: operadorId } });
    for (const c of res.body.codigosDeRecuperacion as string[]) expect(guardados.map((g) => g.codeHash).join()).not.toContain(c.replace('-', ''));
    expect(await anotaciones('operador.2fa_activado', desde)).toHaveLength(1);
    // El mismo comprobante no vuelve a activar.
    await http().post('/api/admin-auth/activar').send({ desafio: inicio.body.desafio, codigo: codigoActual(inicio.body.secreto, 1) }).expect(401);
  });

  it('una sesión de administrador abierta solo con contraseña no revive al activar', async () => {
    await limpiar(OPERADOR);
    await prisma.refreshToken.create({ data: { userId: operadorId, tokenHash: 'x7-sesion-vieja', audience: 'admin', expiresAt: new Date(Date.now() + 86_400_000) } });
    const inicio = await entrar(OPERADOR).expect(200);
    await http().post('/api/admin-auth/activar').send({ desafio: inicio.body.desafio, codigo: codigoActual(inicio.body.secreto) }).expect(200);
    expect(await prisma.refreshToken.count({ where: { tokenHash: 'x7-sesion-vieja' } })).toBe(0);
  });

  it('ya activado: entra con su código, el mismo código no sirve dos veces y queda auditado', async () => {
    const { secreto } = await activar(OPERADOR);
    const desde = new Date();
    const inicio = await entrar(OPERADOR).expect(200);
    expect(inicio.body).toEqual({ paso: 'codigo', desafio: expect.any(String) });
    const codigo = codigoActual(secreto);
    const ok = await conCodigo(OPERADOR, codigo);
    expect(ok.status).toBe(200);
    expect(ok.body.accessToken).toBeTruthy();
    expect((await conCodigo(OPERADOR, codigo)).status).toBe(401);
    expect(await anotaciones('operador.2fa_ingreso', desde)).toHaveLength(1);
  });

  it('a la quinta equivocación se bloquea, aunque después llegue el código bueno', async () => {
    const { secreto } = await activar(OPERADOR);
    for (let i = 0; i < 5; i++) expect((await conCodigo(OPERADOR, '000000')).status).toBe(401);
    const res = await conCodigo(OPERADOR, codigoActual(secreto));
    expect(res.status).toBe(401);
    expect(res.body.message).toContain('Demasiados intentos');
  });

  it('un código de recuperación deja entrar una sola vez y queda auditado', async () => {
    const { codigos } = await activar(OPERADOR);
    const desde = new Date();
    const res = await conCodigo(OPERADOR, codigos[0].toLowerCase());
    expect(res.status).toBe(200);
    expect(res.body.codigosRestantes).toBe(9);
    expect((await conCodigo(OPERADOR, codigos[0])).status).toBe(401);
    expect(await anotaciones('operador.2fa_recuperacion', desde)).toHaveLength(1);
  });

  it('quien perdió el teléfono cambia al nuevo con un código de recuperación', async () => {
    const { codigos, token } = await activar(OPERADOR);
    const desde = new Date();
    await http().post('/api/admin-auth/cambiar-telefono').set('authorization', `Bearer ${token}`).send({ codigo: '000000' }).expect(401);
    const res = await http().post('/api/admin-auth/cambiar-telefono').set('authorization', `Bearer ${token}`).send({ codigo: codigos[1] }).expect(200);
    expect(res.body.paso).toBe('activar');
    // La sesión de antes queda cerrada y los códigos viejos ya no valen.
    await http().get('/api/admin-auth/me').set('authorization', `Bearer ${token}`).expect(401);
    expect(await prisma.codigoDeRecuperacion.count({ where: { userId: operadorId } })).toBe(0);
    await http().post('/api/admin-auth/activar').send({ desafio: res.body.desafio, codigo: codigoActual(res.body.secreto) }).expect(200);
    expect(await anotaciones('operador.2fa_reiniciado', desde)).toHaveLength(1);
  });

  it('otro operador reinicia con motivo; a la persona se le cierran las sesiones y vuelve a activar', async () => {
    const perdido = await activar(OPERADOR);
    const otro = await activar(OTRO);
    const desde = new Date();
    const como = (token: string, id: string) => http().post(`/api/admin/operadores/${id}/reiniciar-segundo-factor`).set('authorization', `Bearer ${token}`);
    await como(otro.token, operadorId).send({}).expect(400);
    await como(otro.token, otroId).send({ motivo: 'Me lo reinicio yo' }).expect(403);
    const lista = await http().get('/api/admin/operadores').set('authorization', `Bearer ${otro.token}`).expect(200);
    expect(lista.body.find((o: { id: string }) => o.id === operadorId)).toMatchObject({ segundoFactor: true, soyYo: false });
    expect(JSON.stringify(lista.body)).not.toContain('v1:');
    await como(otro.token, operadorId).send({ motivo: 'Perdió el teléfono' }).expect(200);
    await http().get('/api/admin-auth/me').set('authorization', `Bearer ${perdido.token}`).expect(401);
    expect((await entrar(OPERADOR).expect(200)).body.paso).toBe('activar');
    const [fila] = await anotaciones('operador.2fa_reiniciado', desde);
    expect(fila).toMatchObject({ actorId: otroId, entityId: operadorId });
    expect(fila.diff).toMatchObject({ motivo: 'Perdió el teléfono' });
  });

  it('un cliente, o un operador con sesión de la app de clientes, no reinicia ni lista operadores', async () => {
    await activar(OPERADOR);
    for (const email of [OTRO, 'daniel@redzilla.co']) {
      const { body } = await http().post('/api/auth/login').send({ email, password: CLAVE }).expect(200);
      await http().get('/api/admin/operadores').set('authorization', `Bearer ${body.accessToken}`).expect(403);
      await http().post(`/api/admin/operadores/${operadorId}/reiniciar-segundo-factor`).set('authorization', `Bearer ${body.accessToken}`).send({ motivo: 'Quiero entrar' }).expect(403);
    }
  });

  it('una llave de administrador sin segundo factor activado no se renueva', async () => {
    await activar(OPERADOR);
    const agente = request.agent(app.getHttpServer());
    const { codigos } = await activar(OPERADOR);
    const login = await entrar(OPERADOR).expect(200);
    await agente.post('/api/admin-auth/codigo').send({ desafio: login.body.desafio, codigo: codigos[0] }).expect(200);
    await agente.post('/api/admin-auth/refresh').expect(200);
    await prisma.user.update({ where: { id: operadorId }, data: { totpActivadoAt: null } });
    await agente.post('/api/admin-auth/refresh').expect(401);
  });
});
