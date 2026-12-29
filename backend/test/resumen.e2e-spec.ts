/**
 * A1 · Resumen del Básico (`GET /api/analytics/resumen`), contra la base de pruebas: qué chats esperan y en qué orden,
 * cifras, horas en la zona de la cuenta y equipo. Otra cuenta no lo ve (regla 7) y el asesor solo ve lo suyo.
 * Usa una cuenta propia recién creada para que los datos de la demostración no muevan las cifras.
 */
import { Test } from '@nestjs/testing';
import { StandardSchemaValidationPipe, type INestApplication } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service.js';

interface Sesion { token: string; accountId: string; userId: string }
const HORA = 3_600_000;
const hace = (horas: number) => new Date(Date.now() - horas * HORA);

describe('Resumen del Básico (HTTP)', () => {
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
  const pedir = (s: Sesion, deCuenta = cuenta) =>
    request(app.getHttpServer()).get('/api/analytics/resumen').set('authorization', `Bearer ${s.token}`).set('x-account-id', deCuenta);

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
        data: { accountId: cuenta, conversationId: conv.id, direction, senderType: direction === 'INBOUND' ? 'CONTACT' : 'USER', body, status: 'SENT', createdAt: hace(horas) },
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

    const nueva = await prisma.account.create({ data: { agencyId: (await prisma.account.findUniqueOrThrow({ where: { id: duena.accountId } })).agencyId, plan: 'Básico', name: 'A1 Resumen', slug: `a1-resumen-${Date.now()}`, timezone: 'Asia/Tokyo' } });
    cuenta = nueva.id;
    await prisma.membership.createMany({
      data: [
        { accountId: cuenta, userId: duena.userId, role: 'OWNER' },
        { accountId: cuenta, userId: asesor.userId, role: 'ADVISOR' },
      ],
    });
    canal = (await prisma.channelConnection.create({ data: { accountId: cuenta, type: 'WHATSAPP', name: 'Pruebas', externalId: `a1-${Date.now()}` } })).id;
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

  it('pone primero a quien está por perder las 24 h y cuenta aparte la ventana cerrada', async () => {
    const { porResponder } = (await pedir(duena).expect(200)).body;
    expect(porResponder.chats.map((c: { name: string }) => c.name)).toEqual(['Zora', 'Carla']);
    expect(porResponder.chats[0].preview).toBe('¿Cuánto vale?');
    expect(new Date(porResponder.chats[0].closesAt).getTime() - Date.now()).toBeLessThan(2 * HORA + 1000);
    expect(porResponder).toMatchObject({ waiting: 3, closingSoon: 1, closed: 1 });
  });

  it('muestra quién quiere comprar, con su chat', async () => {
    const { compradores } = (await pedir(duena).expect(200)).body;
    expect(compradores).toHaveLength(1);
    expect(compradores[0]).toMatchObject({ name: 'Zora', tag: 'Quiere comprar' });
    expect(compradores[0].conversationId).toEqual(expect.any(String));
  });

  it('las cuatro cifras de 7 días', async () => {
    const { cifras } = (await pedir(duena).expect(200)).body;
    expect(cifras.escribieron.value).toBe(4);
    expect(cifras.esperando).toBe(3);
    expect(cifras.contactosNuevos.value).toBe(4);
    // Solo Ana tuvo respuesta: 30 minutos.
    expect(cifras.respuesta.minutes).toBe(30);
  });

  it('las horas van en la zona de la cuenta, no en la del servidor', async () => {
    const { horas } = (await pedir(duena).expect(200)).body;
    const esperado = Array.from({ length: 7 }, () => [0, 0, 0, 0]);
    for (const h of [22, 1, 30, 5]) {
      const local = new Date(hace(h).getTime() + 9 * HORA); // Tokio: UTC+9 todo el año
      const hora = local.getUTCHours();
      const franja = hora >= 6 && hora < 11 ? 0 : hora >= 11 && hora < 14 ? 1 : hora >= 14 && hora < 19 ? 2 : 3;
      esperado[(local.getUTCDay() + 6) % 7][franja]++;
    }
    expect(horas).toEqual(esperado);
  });

  it('el equipo incluye a la dueña y los chats sin asignar', async () => {
    const { equipo } = (await pedir(duena).expect(200)).body;
    const porPersona = Object.fromEntries(equipo.personas.map((p: { userId: string; waiting: number }) => [p.userId, p.waiting]));
    expect(porPersona).toEqual({ [duena.userId]: 1, [asesor.userId]: 1 });
    expect(equipo.sinAsignar).toBe(1);
  });

  it('el asesor solo ve lo suyo y no recibe el equipo', async () => {
    const r = (await pedir(asesor).expect(200)).body;
    expect(r.porResponder.chats.map((c: { name: string }) => c.name)).toEqual(['Carla']);
    expect(r.porResponder).toMatchObject({ waiting: 1, closingSoon: 0, closed: 0 });
    expect(r.compradores).toEqual([]);
    expect(r.cifras.escribieron.value).toBe(1);
    expect(r.cifras.respuesta.minutes).toBeNull();
    expect(r.equipo).toBeNull();
  });

  it('lo que alguien archivó no le cuenta, como en la bandeja; a los demás sí', async () => {
    const beto = await prisma.conversation.findFirstOrThrow({ where: { accountId: cuenta, person: { name: 'Beto' } } });
    await prisma.conversationUserState.create({ data: { accountId: cuenta, userId: duena.userId, conversationId: beto.id, archivedAt: new Date() } });
    expect((await pedir(duena).expect(200)).body.porResponder).toMatchObject({ waiting: 2, closed: 0 });
    await prisma.conversationUserState.deleteMany({ where: { conversationId: beto.id } });
  });

  it('lo asignado a alguien que ya no está en el equipo cuenta como sin asignar', async () => {
    await prisma.membership.updateMany({ where: { accountId: cuenta, userId: asesor.userId }, data: { isActive: false } });
    const { equipo } = (await pedir(duena).expect(200)).body;
    expect(equipo.sinAsignar).toBe(2);
    await prisma.membership.updateMany({ where: { accountId: cuenta, userId: asesor.userId }, data: { isActive: true } });
  });

  it('otra cuenta no puede pedirlo ni ve estos chats en el suyo', async () => {
    await pedir(otraEmpresa).expect(403);
    const suyo = (await pedir(otraEmpresa, otraEmpresa.accountId).expect(200)).body;
    expect(JSON.stringify(suyo)).not.toContain('Zora');
  });
});
