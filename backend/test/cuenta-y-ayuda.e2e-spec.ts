/**
 * Perfil, de punta a punta contra la base de pruebas: «Cerrar las demás sesiones» deja viva solo la de este navegador (y la que se
 * cierra no arrastra a la que se queda) y el nombre propio solo cambia la fila de quien lo pide.
 */
import { Test } from '@nestjs/testing';
import { StandardSchemaValidationPipe, type INestApplication } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { SESIONES_CERRADAS } from '../src/infrastructure/realtime/realtime.service.js';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service.js';

interface Session { token: string; cookie: string; userId: string }

describe('Perfil: otras sesiones y nombre propio', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let nombreOriginal: string;
  let userId: string;
  let emitter: EventEmitter2;

  const http = () => request(app.getHttpServer());
  const cookieDe = (headers: Record<string, unknown>) => (headers['set-cookie'] as string[])[0].split(';')[0];
  async function login(email: string): Promise<Session> {
    const res = await http().post('/api/auth/login').send({ email, password: 'Redzy2026!' }).expect(200);
    return { token: res.body.accessToken as string, cookie: cookieDe(res.headers), userId: res.body.user.id as string };
  }
  const renovar = (cookie: string) => http().post('/api/auth/refresh').set('cookie', cookie);
  const cerrarOtras = (s: Session, cookie = s.cookie) => http().post('/api/auth/sesiones/cerrar-otras').set('authorization', `Bearer ${s.token}`).set('cookie', cookie);

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication({ rawBody: true });
    app.setGlobalPrefix('api');
    app.use(cookieParser());
    app.useGlobalPipes(new StandardSchemaValidationPipe());
    await app.init();
    prisma = moduleRef.get(PrismaService);
    emitter = moduleRef.get(EventEmitter2);
    const user = await prisma.user.findUniqueOrThrow({ where: { email: 'daniel@redzilla.co' } });
    userId = user.id;
    nombreOriginal = user.name;
  });

  afterAll(async () => {
    await prisma.user.update({ where: { id: userId }, data: { name: nombreOriginal } });
    await app.close();
  });

  it('cierra las demás y conserva la de este navegador, incluso si la cerrada intenta renovarse', async () => {
    const otra = await login('daniel@redzilla.co');
    const ajena = await login('dueno@sonrisa.co');
    const esta = await login('daniel@redzilla.co');

    const res = await cerrarOtras(esta).expect(200);
    expect(res.body.cerradas).toBeGreaterThanOrEqual(1);

    await renovar(otra.cookie).expect(401);
    await renovar(esta.cookie).expect(200);
    await renovar(ajena.cookie).expect(200);
  });

  it('cierra también una sesión recién renovada y quita los avisos de los otros aparatos, no los de este', async () => {
    const otra = await login('daniel@redzilla.co');
    const primera = cookieDe((await renovar(otra.cookie).expect(200)).headers);
    const esta = await login('daniel@redzilla.co');
    const cuenta = await prisma.membership.findFirstOrThrow({ where: { userId } });
    const aviso = (endpoint: string) => prisma.pushSubscription.create({ data: { userId, accountId: cuenta.accountId, endpoint, keysEncrypted: 'x' } });
    await aviso('https://push.example/este');
    await aviso('https://push.example/ajeno');
    const otraPersona = await prisma.membership.findFirstOrThrow({ where: { user: { email: 'dueno@sonrisa.co' } } });
    await prisma.pushSubscription.create({ data: { userId: otraPersona.userId, accountId: otraPersona.accountId, endpoint: 'https://push.example/de-otra-persona', keysEncrypted: 'x' } });
    // El corte del tiempo real tiene quien lo escuche, y la ruta lo pide.
    expect(emitter.listeners(SESIONES_CERRADAS).length).toBeGreaterThan(0);
    const cortes: unknown[] = [];
    emitter.on(SESIONES_CERRADAS, (e: unknown) => cortes.push(e));

    await cerrarOtras(esta).send({ avisos: 'https://push.example/este', conexion: 'mi-conexion' }).expect(200);
    expect(cortes).toEqual([{ userId, salvo: 'mi-conexion' }]);
    expect(await prisma.pushSubscription.count({ where: { endpoint: 'https://push.example/de-otra-persona' } })).toBe(1);

    // La llave que se acababa de rotar tampoco sirve, ni la nueva.
    await renovar(otra.cookie).expect(401);
    await renovar(primera).expect(401);
    const quedan = await prisma.pushSubscription.findMany({ where: { userId, endpoint: { startsWith: 'https://push.example/' } } });
    expect(quedan.map((q) => q.endpoint)).toEqual(['https://push.example/este']);
    await prisma.pushSubscription.deleteMany({ where: { endpoint: { startsWith: 'https://push.example/' } } });
  });

  it('sin la llave de este navegador, o con la de otra persona, no cierra nada', async () => {
    const otra = await login('daniel@redzilla.co');
    const ajena = await login('dueno@sonrisa.co');
    const esta = await login('daniel@redzilla.co');

    await http().post('/api/auth/sesiones/cerrar-otras').set('authorization', `Bearer ${esta.token}`).expect(401);
    await cerrarOtras(esta, ajena.cookie).expect(401);
    const cerrada = await login('daniel@redzilla.co');
    await http().post('/api/auth/logout').set('cookie', cerrada.cookie).expect(204);
    await cerrarOtras(esta, cerrada.cookie).expect(401);
    await http().post('/api/auth/sesiones/cerrar-otras').set('cookie', esta.cookie).expect(401);

    await renovar(otra.cookie).expect(200);
  });

  it('cambia solo el nombre propio y rechaza uno de una letra', async () => {
    const yo = await login('daniel@redzilla.co');
    const cambiar = (name: string) => http().patch('/api/perfil/nombre').set('authorization', `Bearer ${yo.token}`).send({ name });
    await cambiar(' a ').expect(400);
    await cambiar('  Daniel de Prueba  ').expect(200).expect({ name: 'Daniel de Prueba' });
    expect((await prisma.user.findUniqueOrThrow({ where: { id: userId } })).name).toBe('Daniel de Prueba');
    expect(await prisma.user.count({ where: { name: 'Daniel de Prueba' } })).toBe(1);
  });
});
