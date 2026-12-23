/**
 * P4 · El WhatsApp del dueño y los avisos de soporte, de punta a punta contra la base de pruebas: pedirlo sin sesión se rechaza,
 * guardarlo solo toca a quien lo pide (otra persona de otra cuenta no entra: regla 7), un número inválido se rechaza,
 * la lista de avisos «sin número» es solo del equipo de la plataforma y el mismo aviso no se repite. Sin enviar nada real.
 */
import { Test } from '@nestjs/testing';
import { StandardSchemaValidationPipe, type INestApplication } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service.js';
import { AvisosSoporteService } from '../src/modules/avisos-soporte/avisos-soporte.service.js';

describe('WhatsApp del dueño y avisos de soporte (P4)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let avisos: AvisosSoporteService;
  const dueno = 'daniel@redzilla.co';
  const otro = 'dueno@sonrisa.co';
  const operador = 'operador@redzy.app';
  const original: Record<string, string | null> = {};

  const login = async (email: string) => (await request(app.getHttpServer()).post('/api/auth/login').send({ email, password: 'Redzy2026!' }).expect(200)).body.accessToken as string;
  const whatsapp = async (email: string) => (await prisma.user.findUniqueOrThrow({ where: { email } })).whatsapp;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication({ rawBody: true });
    app.setGlobalPrefix('api');
    app.use(cookieParser());
    app.useGlobalPipes(new StandardSchemaValidationPipe());
    await app.init();
    prisma = moduleRef.get(PrismaService);
    avisos = moduleRef.get(AvisosSoporteService);
    for (const email of [dueno, otro]) original[email] = await whatsapp(email);
  });

  beforeEach(async () => {
    await prisma.user.updateMany({ where: { email: { in: [dueno, otro] } }, data: { whatsapp: null } });
    await prisma.avisoSoporte.deleteMany({ where: { tipo: { startsWith: 'prueba-p4' } } });
  });

  afterAll(async () => {
    for (const email of [dueno, otro]) await prisma.user.update({ where: { email }, data: { whatsapp: original[email] ?? null } });
    await prisma.avisoSoporte.deleteMany({ where: { tipo: { startsWith: 'prueba-p4' } } });
    await app.close();
  });

  it('sin sesión se rechaza', async () => {
    await request(app.getHttpServer()).patch('/api/perfil/whatsapp').send({ whatsapp: '+573001234567' }).expect(401);
  });

  it('guarda el número normalizado solo en la fila de quien lo pide, y /auth/me lo informa', async () => {
    const token = await login(dueno);
    await request(app.getHttpServer()).patch('/api/perfil/whatsapp').set('authorization', `Bearer ${token}`).send({ whatsapp: '+57 300 123 4567' }).expect(200, { whatsapp: '+573001234567' });
    expect(await whatsapp(dueno)).toBe('+573001234567');
    expect(await whatsapp(otro)).toBeNull();
    const me = await request(app.getHttpServer()).get('/api/auth/me').set('authorization', `Bearer ${token}`).expect(200);
    expect(me.body.whatsapp).toBe('+573001234567');
  });

  it('un número sin indicativo o inválido se rechaza y no cambia nada', async () => {
    const token = await login(dueno);
    for (const malo of ['3001234567', '123', '+57 600 123 4567', 'hola']) {
      await request(app.getHttpServer()).patch('/api/perfil/whatsapp').set('authorization', `Bearer ${token}`).send({ whatsapp: malo }).expect(400);
    }
    expect(await whatsapp(dueno)).toBeNull();
  });

  it('se puede quitar con null', async () => {
    const token = await login(dueno);
    await request(app.getHttpServer()).patch('/api/perfil/whatsapp').set('authorization', `Bearer ${token}`).send({ whatsapp: '+573001234567' }).expect(200);
    await request(app.getHttpServer()).patch('/api/perfil/whatsapp').set('authorization', `Bearer ${token}`).send({ whatsapp: null }).expect(200, { whatsapp: null });
    expect(await whatsapp(dueno)).toBeNull();
  });

  it('la lista de avisos sin número es solo del equipo de la plataforma', async () => {
    await request(app.getHttpServer()).get('/api/admin/avisos-soporte/sin-numero').expect(401);
    await request(app.getHttpServer()).get('/api/admin/avisos-soporte/sin-numero').set('authorization', `Bearer ${await login(dueno)}`).expect(403);
    await request(app.getHttpServer()).get('/api/admin/avisos-soporte/sin-numero').set('authorization', `Bearer ${await login(otro)}`).expect(403);
    await request(app.getHttpServer()).get('/api/admin/avisos-soporte/sin-numero').set('authorization', `Bearer ${await login(operador)}`).expect(200);
  });

  it('sin WhatsApp del dueño el aviso queda «sin número», lo ve el equipo, y pedirlo otra vez no crea otro', async () => {
    const cuenta = (await prisma.membership.findFirstOrThrow({ where: { role: 'OWNER', user: { email: dueno } } })).accountId;
    const pedido = { accountId: cuenta, tipo: 'prueba-p4-cobro', periodo: '2027-01', plantilla: 'cobro_abierto' };
    await expect(avisos.avisar(pedido)).resolves.toEqual({ estado: 'SIN_NUMERO' });
    await expect(avisos.avisar(pedido)).resolves.toEqual({ estado: 'SIN_NUMERO' });
    expect(await prisma.avisoSoporte.count({ where: { accountId: cuenta, tipo: 'prueba-p4-cobro', periodo: '2027-01' } })).toBe(1);
    const lista = await request(app.getHttpServer()).get('/api/admin/avisos-soporte/sin-numero').set('authorization', `Bearer ${await login(operador)}`).expect(200);
    expect(lista.body.items).toEqual(expect.arrayContaining([expect.objectContaining({ accountId: cuenta, tipo: 'prueba-p4-cobro', periodo: '2027-01' })]));
  });

  it('con número y el número de soporte sin configurar, no se envía nada real: queda FALLIDO con el motivo', async () => {
    const cuenta = (await prisma.membership.findFirstOrThrow({ where: { role: 'OWNER', user: { email: dueno } } })).accountId;
    await prisma.user.update({ where: { email: dueno }, data: { whatsapp: '+573001234567' } });
    await expect(avisos.avisar({ accountId: cuenta, tipo: 'prueba-p4-gracia', periodo: '2027-01', plantilla: 'gracia' })).resolves.toEqual({ estado: 'FALLIDO' });
    const fila = await prisma.avisoSoporte.findFirstOrThrow({ where: { accountId: cuenta, tipo: 'prueba-p4-gracia' } });
    expect(fila.estado).toBe('FALLIDO');
    expect(fila.error).toMatch(/sin configurar/i);
    expect(fila.error).not.toContain('573001234567');
  });
});
