/**
 * Informes del Básico (`GET /api/analytics/informe`): cifras, filtros, quién respondió, aislamiento entre cuentas, el
 * asesor ve solo lo suyo y el análisis nocturno de la IA para Seguimiento.
 */
import { Test } from '@nestjs/testing';
import { StandardSchemaValidationPipe, type INestApplication } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { AiInsightsService } from '../src/modules/ai/ai-insights.service.js';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service.js';

interface Sesion { token: string; accountId: string; userId: string }
const HORA = 3_600_000;
const hace = (horas: number) => new Date(Date.now() - horas * HORA);

describe('Informes del Básico (HTTP)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let duena: Sesion;
  let asesor: Sesion;
  let otraEmpresa: Sesion;
  let cuenta: string;
  let canal: string;

  const login = async (email: string): Promise<Sesion> => {
    const res = await request(app.getHttpServer()).post('/api/auth/login').send({ email, password: 'Redzy2026!' }).expect(200);
    return { token: res.body.accessToken as string, accountId: res.body.user.accounts[0].id as string, userId: res.body.user.id as string };
  };
  const pedir = (s: Sesion, filtros: Record<string, string> = {}, deCuenta = cuenta) =>
    request(app.getHttpServer()).get('/api/analytics/informe').query(filtros).set('authorization', `Bearer ${s.token}`).set('x-account-id', deCuenta);

  /** Un cliente con su chat y sus mensajes: [dirección, horas atrás, texto]. */
  const chat = async (nombre: string, mensajes: ['INBOUND' | 'OUTBOUND', number, string][], extra: { assigneeId?: string; esperando?: boolean } = {}) => {
    const person = await prisma.person.create({ data: { accountId: cuenta, name: nombre, createdAt: hace(mensajes[0][1]) } });
    const entrantes = mensajes.filter((m) => m[0] === 'INBOUND');
    const ultimo = mensajes[mensajes.length - 1];
    const conv = await prisma.conversation.create({
      data: {
        accountId: cuenta,
        personId: person.id,
        channelId: canal,
        status: 'OPEN',
        assigneeId: extra.assigneeId ?? null,
        lastInboundAt: hace(entrantes[entrantes.length - 1][1]),
        awaitingSince: extra.esperando === false ? null : hace(ultimo[1]),
        createdAt: hace(mensajes[0][1]),
      },
    });
    for (const [direction, horas, body] of mensajes)
      await prisma.message.create({
        data: { accountId: cuenta, conversationId: conv.id, direction, senderType: direction === 'INBOUND' ? 'CONTACT' : 'USER', senderUserId: direction === 'INBOUND' ? null : duena.userId, body, status: 'SENT', createdAt: hace(horas) },
      });
    return { person, conv };
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication({ rawBody: true });
    app.setGlobalPrefix('api');
    app.use(cookieParser());
    app.useGlobalPipes(new StandardSchemaValidationPipe());
    await app.init();
    prisma = moduleRef.get(PrismaService);
    duena = await login('daniel@redzilla.co');
    asesor = await login('asesor1@redzilla.co');
    otraEmpresa = await login('dueno@sonrisa.co');

    const nueva = await prisma.account.create({ data: { agencyId: (await prisma.account.findUniqueOrThrow({ where: { id: duena.accountId } })).agencyId, plan: 'Básico', name: 'Informes', slug: `informes-${Date.now()}`, timezone: 'Asia/Tokyo' } });
    cuenta = nueva.id;
    await prisma.membership.createMany({
      data: [
        { accountId: cuenta, userId: duena.userId, role: 'OWNER' },
        { accountId: cuenta, userId: asesor.userId, role: 'ADVISOR' },
      ],
    });
    canal = (await prisma.channelConnection.create({ data: { accountId: cuenta, type: 'WHATSAPP', name: 'Pruebas', externalId: `inf-${Date.now()}` } })).id;
    const compra = await prisma.tag.create({ data: { accountId: cuenta, name: 'Quiere comprar', systemKey: 'QUIERE_COMPRAR' } });

    // Zora: escribió hace 22 h (le quedan 2 h). Carla: hace 1 h, sin responder. Beto: hace 30 h (ventana cerrada).
    const zora = await chat('Zora', [['INBOUND', 22, '¿Cuánto vale?']]);
    await chat('Carla', [['INBOUND', 1, '¿Tienen domicilio?']], { assigneeId: asesor.userId });
    await chat('Beto', [['INBOUND', 30, 'Hola']], { assigneeId: duena.userId });
    // Ana: ya la atendieron, 30 minutos después de escribir.
    await chat('Ana', [['INBOUND', 5, 'Buenas'], ['OUTBOUND', 4.5, 'Hola Ana']], { esperando: false });
    await prisma.personTag.create({ data: { accountId: cuenta, personId: zora.person.id, tagId: compra.id } });
  });

  afterAll(async () => {
    await prisma.message.deleteMany({ where: { accountId: cuenta } });
    await prisma.conversation.deleteMany({ where: { accountId: cuenta } });
    await prisma.account.delete({ where: { id: cuenta } });
    await app.close();
  });
  it('cuenta lo que pasó y dice quién respondió', async () => {
    const { body } = await pedir(duena).expect(200);
    expect(body.general.conversaciones.valor).toBe(4);
    expect(body.general.nuevos.valor).toBe(4);
    expect(body.general.minutos.valor).toBe(30);
    expect(body.general.sinVentana).toBe(1);
    expect(body.general.quien).toEqual({ ia: 0, paso: 0, equipo: 1, sin: 3 });
    expect(body.equipo.personas[0]).toMatchObject({ userId: duena.userId, contestadas: 1, parte: 100 });
    expect(body.respuestas.total).toBe(4);
    expect(body.respuestas.sinRespuesta).toBe(3);
  });

  it('los filtros cambian todas las pestañas', async () => {
    const { body } = await pedir(duena, { asesor: asesor.userId }).expect(200);
    expect(body.general.conversaciones.valor).toBe(1);
    expect(body.mensajes.recibidos).toBe(1);
    expect(body.clientes.escribieron).toBe(1);
    const sinPais = await pedir(duena, { pais: 'Colombia' }).expect(200);
    expect(sinPais.body.general.conversaciones.valor).toBe(0);
    await pedir(duena, { pais: 'Sin país', origen: 'DIRECTO', cliente: 'NUEVO', estado: 'OPEN' }).expect(200).expect((r) => expect(r.body.general.conversaciones.valor).toBe(4));
    await pedir(duena, { estado: 'CUALQUIERA' }).expect(400);
    await pedir(duena, { desde: '2020-01-01' }).expect(400);
  });

  it('el asesor ve solo lo suyo, pida lo que pida', async () => {
    const { body } = await pedir(asesor, { asesor: duena.userId }).expect(200);
    expect(body.general.conversaciones.valor).toBe(1);
    expect(body.equipo.personas.map((p: { userId: string }) => p.userId)).toEqual([asesor.userId]);
    expect(body.ia).toBeNull();
  });

  it('otra cuenta no puede pedirlo', async () => {
    await pedir(otraEmpresa).expect(403);
  });

  it('la IA lee los chats que cambiaron, no repite y Seguimiento los muestra', async () => {
    await prisma.account.update({ where: { id: cuenta }, data: { internalTeam: true } });
    const ia = app.get(AiInsightsService);
    expect(await ia.analizar(cuenta)).toBe(4);
    expect(await ia.analizar(cuenta)).toBe(0);
    const { body } = await pedir(duena).expect(200);
    expect(body.seguimiento.analizados).toBe(4);
    expect(body.seguimiento.lista.map((x: { nombre: string }) => x.nombre)).toEqual(['Zora']);
    expect(body.seguimiento.problemas).toEqual(expect.arrayContaining([{ clave: 'PRECIO', n: 1 }]));
    const suyo = await pedir(asesor).expect(200);
    expect(suyo.body.seguimiento.analizados).toBe(1);
  });

  it('da las opciones de los filtros', async () => {
    const { body } = await request(app.getHttpServer()).get('/api/analytics/informe/opciones').set('authorization', `Bearer ${duena.token}`).set('x-account-id', cuenta).expect(200);
    expect(body.asesores).toHaveLength(2);
    expect(body.canales).toHaveLength(1);
  });
});
