/** La foto propia: al aceptar la invitación y en el Perfil. */
import { sinCodigoDeInvitacion } from './sin-codigo.js';
import { Test } from '@nestjs/testing';
import { StandardSchemaValidationPipe, type INestApplication } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service.js';

const FOTO = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2Q==';
const CLAVE = 'Redzy2026!nueva';

describe('La foto de cada persona', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let token: string;
  let accountId: string;
  let planAnterior: string;
  const marca = Date.now();
  const plan = `Prueba foto ${marca}`;
  const correo = (n: string) => `foto-${n}-${marca}@example.co`;
  const http = () => request(app.getHttpServer());
  const como = (m: 'get' | 'post' | 'patch', ruta: string, sesion = token) => http()[m](`/api${ruta}`).set('authorization', `Bearer ${sesion}`).set('x-account-id', accountId);
  const invitar = async (email: string) => ((await como('post', '/members/invite').send({ email, role: 'ADVISOR' }).expect(201)).body.inviteUrl as string).split('/').pop()!;
  const aceptar = (t: string, extra: Record<string, unknown> = {}) => http().post('/api/auth/invitations/accept').send({ codigo: '000000', token: t, name: 'Persona Con Foto', password: CLAVE, ...extra });
  const fotoDe = async (email: string) => (await prisma.user.findUniqueOrThrow({ where: { email } })).avatarUrl;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication({ rawBody: true });
    app.setGlobalPrefix('api');
    app.use(cookieParser());
    app.useGlobalPipes(new StandardSchemaValidationPipe());
    await app.init();
    sinCodigoDeInvitacion(app);
    prisma = moduleRef.get(PrismaService);
    token = (await http().post('/api/auth/login').send({ email: 'daniel@redzilla.co', password: 'Redzy2026!' }).expect(200)).body.accessToken;
    accountId = (await prisma.membership.findFirstOrThrow({ where: { user: { email: 'daniel@redzilla.co' }, role: 'OWNER' } })).accountId;
    await prisma.planLimit.create({ data: { plan, maxUsers: 100, maxChannels: 10, maxActiveContacts: 100000 } });
    planAnterior = (await prisma.account.findUniqueOrThrow({ where: { id: accountId } })).plan;
    await prisma.account.update({ where: { id: accountId }, data: { plan } });
  });

  afterAll(async () => {
    const usuarios = { email: { startsWith: 'foto-', contains: String(marca) } };
    await prisma.invitation.deleteMany({ where: usuarios });
    await prisma.membership.deleteMany({ where: { user: usuarios } });
    await prisma.refreshToken.deleteMany({ where: { user: usuarios } });
    await prisma.user.deleteMany({ where: usuarios });
    await prisma.account.update({ where: { id: accountId }, data: { plan: planAnterior } });
    await prisma.planLimit.delete({ where: { plan } });
    await app.close();
  });

  it('queda la foto elegida al aceptar, y volver a aceptar no la cambia', async () => {
    const email = correo('nueva');
    await aceptar(await invitar(email), { photo: FOTO }).expect((r) => expect(r.status).toBeLessThan(300));
    expect(await fotoDe(email)).toBe(FOTO);
    const otra = FOTO.replace('2Q==', '3Q==');
    await aceptar(await invitar(email), { photo: otra }).expect((r) => expect(r.status).toBeLessThan(300));
    expect(await fotoDe(email)).toBe(FOTO);
  });

  it('rechaza enlaces, otros tipos y fotos enormes, sin crear a nadie', async () => {
    const email = correo('mala');
    const t = await invitar(email);
    for (const photo of ['https://ejemplo.co/yo.jpg', 'data:image/svg+xml;base64,PHN2Zz4=', 'data:image/jpeg;base64,aGVsbG8=', `data:image/jpeg;base64,/9j/${'A'.repeat(60_000)}`]) {
      await aceptar(t, { photo }).expect(400);
    }
    expect(await prisma.user.count({ where: { email } })).toBe(0);
  });

  it('cada quien cambia y quita la suya desde Perfil', async () => {
    const email = correo('perfil');
    const res = await aceptar(await invitar(email)).expect((r) => expect(r.status).toBeLessThan(300));
    const suya = res.body.accessToken as string;
    await como('patch', '/perfil/foto', suya).send({ photo: FOTO }).expect(200);
    expect(await fotoDe(email)).toBe(FOTO);
    expect(await fotoDe('daniel@redzilla.co')).not.toBe(FOTO);
    // Llega a la lista y a la ficha del equipo.
    const lista = (await como('get', '/members').expect(200)).body.members as { id: string; email: string; avatarUrl: string | null }[];
    const suyo = lista.find((m) => m.email === email)!;
    expect(suyo.avatarUrl).toBe(FOTO);
    const rango = `from=${new Date(Date.now() - 86_400_000).toISOString()}&to=${new Date().toISOString()}`;
    expect((await como('get', `/members/${suyo.id}/profile?${rango}`).expect(200)).body.member.avatarUrl).toBe(FOTO);
    await como('patch', '/perfil/foto', suya).send({ photo: 'https://ejemplo.co/yo.jpg' }).expect(400);
    await como('patch', '/perfil/foto', suya).send({ photo: null }).expect(200);
    expect(await fotoDe(email)).toBeNull();
    await http().patch('/api/perfil/foto').send({ photo: FOTO }).expect(401);
  });
});
