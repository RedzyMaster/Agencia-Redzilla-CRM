/**
 * Informes del Básico (`GET /api/analytics/informe`): cifras, filtros, quién respondió, aislamiento entre cuentas, el
 * asesor ve solo lo suyo y el análisis nocturno de la IA para Seguimiento.
 */
import { vi } from 'vitest';
import { Test } from '@nestjs/testing';
import { StandardSchemaValidationPipe, type INestApplication } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { AiInsightsService } from '../src/modules/ai/ai-insights.service.js';
import { AiGatewayService } from '../src/modules/ai/ai-gateway.service.js';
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

  const opciones = (s: Sesion) => request(app.getHttpServer()).get('/api/analytics/informe/opciones').set('authorization', `Bearer ${s.token}`).set('x-account-id', cuenta).expect(200);
  const conversaciones = async (filtros: Record<string, string>) => (await pedir(duena, filtros).expect(200)).body.general.conversaciones.valor as number;
  const dia = (horas: number) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tokyo' }).format(hace(horas));

  it('cada filtro deja solo lo suyo', async () => {
    const otro = (await prisma.channelConnection.create({ data: { accountId: cuenta, type: 'WHATSAPP', name: 'Segundo', externalId: `inf2-${Date.now()}` } })).id;
    const dani = await chat('Dani', [['INBOUND', 2, 'Hola']]);
    await prisma.conversation.update({ where: { id: dani.conv.id }, data: { channelId: otro, status: 'RESOLVED' } });
    await prisma.personIdentifier.create({ data: { accountId: cuenta, personId: dani.person.id, type: 'PHONE', value: '18095550100' } });
    const compra = await prisma.tag.findFirstOrThrow({ where: { accountId: cuenta, systemKey: 'QUIERE_COMPRAR' } });

    expect(await conversaciones({})).toBe(5);
    expect(await conversaciones({ canal: otro })).toBe(1);
    expect(await conversaciones({ canal })).toBe(4);
    expect(await conversaciones({ estado: 'RESOLVED' })).toBe(1);
    expect(await conversaciones({ etiqueta: compra.id })).toBe(1);
    expect(await conversaciones({ asesor: 'sin' })).toBe(3);
    expect(await conversaciones({ pais: 'República Dominicana' })).toBe(1);
    expect(await conversaciones({ pais: 'Estados Unidos y Canadá' })).toBe(0);
    expect(await conversaciones({ pais: 'Sin país' })).toBe(4);
    expect(await conversaciones({ desde: dia(24 * 10), hasta: dia(24 * 5) })).toBe(0);
  });

  it('cuenta al asesor que contesta después de la IA, y quién contestó tras lo enviado', async () => {
    const eli = await chat('Eli', [['INBOUND', 3, 'Necesito ayuda']], { assigneeId: asesor.userId, esperando: false });
    const base = { accountId: cuenta, conversationId: eli.conv.id, status: 'SENT' as const, direction: 'OUTBOUND' as const };
    await prisma.message.create({ data: { ...base, senderType: 'AI', body: 'Te paso con un asesor', createdAt: hace(2.9) } });
    await prisma.message.create({ data: { ...base, senderType: 'USER', senderUserId: asesor.userId, body: 'Hola Eli', createdAt: hace(2.5) } });
    let { body } = await pedir(duena).expect(200);
    const fila = body.equipo.personas.find((p: { userId: string }) => p.userId === asesor.userId);
    expect(fila).toMatchObject({ contestadas: 1, minutos: 30 });
    // A Ana y a Eli se les escribió, pero ninguno volvió a escribir.
    expect(body.mensajes).toMatchObject({ chatsEscritos: 2, chatsQueContestaron: 0 });
    await prisma.message.create({ data: { accountId: cuenta, conversationId: eli.conv.id, status: 'SENT', direction: 'INBOUND', senderType: 'CONTACT', body: 'Gracias', createdAt: hace(2) } });
    ({ body } = await pedir(duena).expect(200));
    expect(body.mensajes.chatsQueContestaron).toBe(1);
  });

  it('no le carga al asesor un turno que no contestó ni un seguimiento de días después', async () => {
    const antes = (await pedir(duena).expect(200)).body.equipo.personas.find((p: { userId: string }) => p.userId === asesor.userId);
    const base = { accountId: cuenta, status: 'SENT' as const };
    // El cliente vuelve a escribir antes de que el asesor conteste: el primer turno fue de la IA.
    const fer = await chat('Fer', [['INBOUND', 90, 'Precio']], { assigneeId: asesor.userId, esperando: false });
    await prisma.message.create({ data: { ...base, conversationId: fer.conv.id, direction: 'OUTBOUND', senderType: 'AI', body: 'Vale 10', createdAt: hace(89.9) } });
    await prisma.message.create({ data: { ...base, conversationId: fer.conv.id, direction: 'INBOUND', senderType: 'CONTACT', body: 'Quiero uno', createdAt: hace(89) } });
    await prisma.message.create({ data: { ...base, conversationId: fer.conv.id, direction: 'OUTBOUND', senderType: 'USER', senderUserId: asesor.userId, body: 'Va', createdAt: hace(89 - 1 / 6) } });
    // La IA resolvió y el asesor escribe tres días después.
    const gil = await chat('Gil', [['INBOUND', 100, 'Horario']], { assigneeId: asesor.userId, esperando: false });
    await prisma.message.create({ data: { ...base, conversationId: gil.conv.id, direction: 'OUTBOUND', senderType: 'AI', body: '8 a 6', createdAt: hace(99.9) } });
    await prisma.message.create({ data: { ...base, conversationId: gil.conv.id, direction: 'OUTBOUND', senderType: 'USER', senderUserId: asesor.userId, body: '¿Todo bien?', createdAt: hace(28) } });
    const ahora = (await pedir(duena).expect(200)).body.equipo.personas.find((p: { userId: string }) => p.userId === asesor.userId);
    // Solo suma Fer, y con la espera de su segundo turno (10 min; la de Eli fue de 30).
    expect(ahora.contestadas).toBe(antes.contestadas + 1);
    expect(ahora.minutos).toBe(20);
  });

  it('la IA se detiene al llegar al tope en plena pasada y deja cupo para atender', async () => {
    const ia = app.get(AiInsightsService);
    await ia.analizar(cuenta);
    const tocar = () => prisma.conversation.updateMany({ where: { accountId: cuenta }, data: { lastMessageAt: new Date() } });
    await tocar();
    const usados = await prisma.aiUsage.count({ where: { accountId: cuenta, task: 'ANALYZE' } });
    await prisma.aiUsage.createMany({ data: Array.from({ length: 99 - usados }, () => ({ accountId: cuenta, task: 'ANALYZE' as const, provider: 'prueba', model: 'tope' })) });
    expect(await ia.analizar(cuenta)).toBe(1);
    await prisma.aiUsage.deleteMany({ where: { accountId: cuenta } });
    await tocar();
    const { dailyCap } = await app.get(AiGatewayService).dailyUse(cuenta);
    await prisma.aiUsage.createMany({ data: Array.from({ length: Math.ceil(dailyCap * 0.75) }, () => ({ accountId: cuenta, task: 'REPLY' as const, provider: 'prueba', model: 'tope', usesPlatformKey: true })) });
    expect(await ia.analizar(cuenta)).toBe(0);
    await prisma.aiUsage.deleteMany({ where: { accountId: cuenta } });
  });

  it('«Nuevos» se compara con los que eran nuevos en el periodo anterior', async () => {
    await chat('Vieja', [['INBOUND', 24 * 40, 'Hola']], { esperando: false });
    const { body } = await pedir(duena, { cliente: 'NUEVO' }).expect(200);
    expect(body.general.conversaciones.antes).toBe(1);
  });

  it('nada de otra cuenta aparece en difusiones ni en las opciones', async () => {
    const ajena = duena.accountId;
    const suCanal = await prisma.channelConnection.create({ data: { accountId: ajena, type: 'WHATSAPP', name: 'Canal ajeno', externalId: `aj-${Date.now()}` } });
    const difusion = await prisma.broadcast.create({
      data: { accountId: ajena, name: 'Difusión ajena', channelId: suCanal.id, templateName: 'x', templateLanguage: 'es', audience: {}, status: 'FINISHED', startedAt: hace(1), createdById: duena.userId },
    });
    const etiqueta = await prisma.tag.create({ data: { accountId: ajena, name: `Ajena ${Date.now()}` } });
    const { body } = await pedir(duena).expect(200);
    expect(body.mensajes.difusiones).toEqual([]);
    const o = (await opciones(duena)).body;
    expect(o.etiquetas.map((t: { id: string }) => t.id)).not.toContain(etiqueta.id);
    expect(o.canales.map((c: { id: string }) => c.id)).not.toContain(suCanal.id);
    expect(o.paises).toEqual(['República Dominicana']);
    // Ese país es de un cliente que no es del asesor.
    expect((await opciones(asesor)).body.paises).toEqual([]);
    await prisma.broadcast.delete({ where: { id: difusion.id } });
    await prisma.tag.delete({ where: { id: etiqueta.id } });
    await prisma.channelConnection.delete({ where: { id: suCanal.id } });
  });

  it('la IA respeta el tope del día y el interruptor, y vuelve a leer lo que cambió', async () => {
    const ia = app.get(AiInsightsService);
    await ia.analizar(cuenta);
    const zora = await prisma.conversation.findFirstOrThrow({ where: { accountId: cuenta, person: { name: 'Zora' } } });
    await prisma.conversation.update({ where: { id: zora.id }, data: { lastMessageAt: new Date() } });
    const usados = await prisma.aiUsage.count({ where: { accountId: cuenta, task: 'ANALYZE' } });
    await prisma.aiUsage.createMany({ data: Array.from({ length: 100 - usados }, () => ({ accountId: cuenta, task: 'ANALYZE' as const, provider: 'prueba', model: 'tope' })) });
    expect(await ia.analizar(cuenta)).toBe(0);
    await prisma.aiUsage.deleteMany({ where: { accountId: cuenta, model: 'tope' } });
    await prisma.aiAgentConfig.upsert({ where: { accountId: cuenta }, create: { accountId: cuenta, enabled: false }, update: { enabled: false } });
    expect(await ia.analizar(cuenta)).toBe(0);
    await prisma.aiAgentConfig.update({ where: { accountId: cuenta }, data: { enabled: true } });
    expect(await ia.analizar(cuenta)).toBe(1);
  });

  it('cada noche lee las cuentas Básico y de prueba, no las demás', async () => {
    const ia = app.get(AiInsightsService);
    const espia = vi.spyOn(ia, 'analizar').mockResolvedValue(0);
    await prisma.account.update({ where: { id: cuenta }, data: { plan: 'Demo' } });
    await ia.cadaNoche();
    const leidas = espia.mock.calls.map((c) => c[0]);
    espia.mockRestore();
    await prisma.account.update({ where: { id: cuenta }, data: { plan: 'Básico' } });
    expect(leidas).toContain(cuenta);
    expect(leidas).not.toContain(duena.accountId);
  });

  it('vaciar un chat se lleva lo que la IA anotó de él', async () => {
    const zora = await prisma.conversation.findFirstOrThrow({ where: { accountId: cuenta, person: { name: 'Zora' } } });
    expect(await prisma.conversationInsight.count({ where: { conversationId: zora.id } })).toBe(1);
    await request(app.getHttpServer()).post(`/api/conversations/${zora.id}/clear`).set('authorization', `Bearer ${duena.token}`).set('x-account-id', cuenta).expect(201);
    expect(await prisma.conversationInsight.count({ where: { conversationId: zora.id } })).toBe(0);
  });

  it('anota el estado de conexión solo cuando cambia', async () => {
    const poner = (presence: string) => request(app.getHttpServer()).patch('/api/members/me/presence').set('authorization', `Bearer ${duena.token}`).set('x-account-id', cuenta).send({ presence }).expect(200);
    await poner('BUSY');
    await poner('BUSY');
    await poner('ONLINE');
    expect(await prisma.presenceLog.count({ where: { accountId: cuenta, userId: duena.userId } })).toBe(2);
  });
});
