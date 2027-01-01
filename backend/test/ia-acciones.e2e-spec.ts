/** Lo que el agente hace en el CRM: embudo, recordatorio y datos del cliente. El modelo se simula. */
import { Test } from '@nestjs/testing';
import { StandardSchemaValidationPipe, type INestApplication } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service.js';
import { AgentService } from '../src/modules/ai/agent.service.js';
import { AiGatewayService } from '../src/modules/ai/ai-gateway.service.js';
import { ContactsFilesService } from '../src/modules/contacts/contacts-files.service.js';
import { IdentityService } from '../src/modules/identity/identity.service.js';

describe('Acciones del agente', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  type Sesion = { token: string; accountId: string };
  let duena: Sesion, observador: Sesion, ajena: Sesion;
  let canalId = '';
  let agente = '';
  let copia: Record<string, unknown> | null = null;
  let acciones: Record<string, unknown> | null = null;
  type Pedido = { system: string; messages: { content: string }[]; schema: { parse: (v: unknown) => { actions?: { city?: string } } } };
  let pedidos: Pedido[] = [];
  /** Lo que cambia del turno simulado (puntaje, entrega a una persona). */
  let turnoExtra: object = {};
  let consecutivo = 0;
  const personas: string[] = [];
  const base = String(Date.now()).slice(-6);

  const login = async (email: string): Promise<Sesion> => {
    const res = await request(app.getHttpServer()).post('/api/auth/login').send({ email, password: 'Redzy2026!' }).expect(200);
    return { token: res.body.accessToken as string, accountId: res.body.user.accounts[0].id as string };
  };
  const pedir = (u: Sesion, metodo: 'get' | 'post' | 'put' | 'delete', ruta: string) =>
    request(app.getHttpServer())[metodo](`/api${ruta}`).set({ authorization: `Bearer ${u.token}`, 'x-account-id': u.accountId });
  const poner = (cambios: object) => pedir(duena, 'put', `/ai/agents/${agente}`).send(cambios).expect(200);

  /** Un cliente nuevo que escribe `texto`; la IA aún no responde (el agente está apagado en ese momento). */
  async function chatNuevo(texto: string) {
    await prisma.aiAgent.update({ where: { id: agente }, data: { enabled: false } });
    const telefono = `57315${base}${consecutivo++}`;
    await pedir(duena, 'post', '/dev/simulate/inbound').send({ channelId: canalId, phone: telefono, text: texto }).expect(202);
    for (let i = 0; i < 80; i++) {
      await new Promise((r) => setTimeout(r, 100));
      const m = await prisma.message.findFirst({
        where: { accountId: duena.accountId, conversation: { person: { identifiers: { some: { value: { contains: telefono } } } } } },
        select: { conversationId: true, conversation: { select: { personId: true } } },
      });
      if (!m) continue;
      const personId = m.conversation.personId;
      // La oportunidad nace con un evento aparte.
      if (!(await prisma.opportunity.count({ where: { personId } }))) continue;
      personas.push(personId);
      await prisma.person.update({ where: { id: personId }, data: { name: null, city: null } });
      await prisma.aiAgent.update({ where: { id: agente }, data: { enabled: true } });
      return { conversationId: m.conversationId, personId };
    }
    throw new Error('El mensaje de prueba no llegó');
  }
  const turno = (conversationId: string) => app.get(AgentService).runTurn(duena.accountId, conversationId, 'reply');
  const notas = (conversationId: string) => prisma.message.findMany({ where: { conversationId, type: 'NOTE', senderType: 'AI' }, orderBy: { createdAt: 'asc' } });
  const tareas = (conversationId: string) => prisma.task.findMany({ where: { conversationId, suggestedByAi: true, status: 'OPEN' } });
  const oportunidad = (personId: string) => prisma.opportunity.findFirstOrThrow({ where: { personId }, include: { stage: true } });
  const ficha = (personId: string) => prisma.person.findUniqueOrThrow({ where: { id: personId }, include: { identifiers: { where: { type: 'EMAIL', retiredAt: null } } } });
  const deshacer = (u: Sesion, conversationId: string, messageId: string) => pedir(u, 'post', `/ai/conversations/${conversationId}/actions/${messageId}/undo`);

  /** Lo que el modelo pide en el siguiente turno: otra etapa abierta, un recordatorio y los tres datos. */
  async function pideTodo(personId: string) {
    const opp = await oportunidad(personId);
    const destino = await prisma.stage.findFirstOrThrow({ where: { pipelineId: opp.pipelineId, kind: 'OPEN', id: { not: opp.stageId } }, orderBy: { position: 'asc' } });
    const manana = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10);
    const correo = `ana${base}${consecutivo}@correo.co`;
    acciones = { stage: destino.name, reminder: { title: 'Llamar a Ana', date: `${manana}T10:00` }, name: 'Ana Ruiz', email: correo, city: 'Cali' };
    return { antes: opp.stageId, destino, correo, texto: `Soy Ana Ruiz, de Cali, mi correo es ${correo}. Llámenme pasado mañana` };
  }

  /** Chat listo para el turno: el texto del cliente trae los datos que el modelo va a pedir anotar. */
  async function escenario() {
    const c = await chatNuevo('Hola');
    const p = await pideTodo(c.personId);
    await prisma.message.updateMany({ where: { conversationId: c.conversationId, direction: 'INBOUND' }, data: { body: p.texto } });
    return { ...c, ...p };
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.use(cookieParser());
    app.useGlobalPipes(new StandardSchemaValidationPipe());
    await app.init();
    prisma = moduleRef.get(PrismaService);
    duena = await login('daniel@redzilla.co');
    observador = await login('observador@redzilla.co');
    ajena = await login('dueno@sonrisa.co');
    const { accountId } = duena;
    await prisma.aiAgent.deleteMany({ where: { accountId } });
    copia = await prisma.aiAgentConfig.findUnique({ where: { accountId } });
    const ajustes = { enabled: false, autoReply: true, trainingMode: false, name: 'Ventas', instructions: 'Vende planes', knowledgeBase: 'Plan A 100', monthlyBudgetUsd: null };
    await prisma.aiAgentConfig.upsert({ where: { accountId }, create: { accountId, ...ajustes }, update: ajustes });
    canalId = (await prisma.channelConnection.findFirstOrThrow({ where: { accountId, type: 'WHATSAPP' }, orderBy: { createdAt: 'asc' } })).id;
    vi.spyOn(app.get(AiGatewayService), 'run').mockImplementation((async (_ctx: unknown, pedido: Pedido) => {
      pedidos.push(pedido);
      return { data: { reply: 'Claro', handoff: false, handoffReason: null, summary: '', score: 0, qualification: [], tags: [], nextAction: null, ...(acciones ? { actions: acciones } : {}), ...turnoExtra }, text: 'Claro', model: 'mock' };
    }) as never);
    agente = ((await pedir(duena, 'get', '/ai/agents').expect(200)).body as { id: string }[])[0].id;
    await poner({ state: 'ACTIVE', replyDelaySeconds: 120 });
  });

  afterAll(async () => {
    vi.restoreAllMocks();
    const { accountId } = duena;
    const chats = (await prisma.conversation.findMany({ where: { accountId, personId: { in: personas } }, select: { id: true } })).map((c) => c.id);
    await prisma.task.deleteMany({ where: { accountId, conversationId: { in: chats } } });
    await prisma.aiSuggestion.deleteMany({ where: { conversationId: { in: chats } } });
    await prisma.opportunity.deleteMany({ where: { personId: { in: personas } } });
    await prisma.message.deleteMany({ where: { conversationId: { in: chats } } });
    await prisma.conversation.deleteMany({ where: { id: { in: chats } } });
    await prisma.person.deleteMany({ where: { id: { in: personas } } });
    await prisma.aiAgent.deleteMany({ where: { accountId } });
    if (copia) await prisma.aiAgentConfig.update({ where: { accountId }, data: copia as never });
    await app.close();
  });

  it('las acciones vienen apagadas y entonces no se hace nada, aunque el modelo las pida', async () => {
    expect((await pedir(duena, 'get', `/ai/agents/${agente}`).expect(200)).body.actions).toEqual([]);
    const c = await escenario();
    pedidos = [];
    await turno(c.conversationId);
    expect(pedidos[0].system).not.toContain('Acciones en el CRM');
    expect((await oportunidad(c.personId)).stageId).toBe(c.antes);
    expect(await tareas(c.conversationId)).toEqual([]);
    expect(await notas(c.conversationId)).toEqual([]);
    expect(await ficha(c.personId)).toMatchObject({ name: null, city: null, identifiers: [] });
  });

  it('rechaza una acción que no existe y no deja que otra cuenta cambie el agente', async () => {
    await pedir(duena, 'put', `/ai/agents/${agente}`).send({ actions: ['COBRAR'] }).expect(400);
    await pedir(ajena, 'put', `/ai/agents/${agente}`).send({ actions: ['STAGE'] }).expect(404);
  });

  it('en Activo las hace solas, las anota en el chat y se pueden deshacer', async () => {
    await poner({ actions: ['STAGE', 'REMINDER', 'DATA'] });
    const c = await escenario();
    pedidos = [];
    await turno(c.conversationId);
    expect(pedidos[0].system).toContain('Acciones en el CRM');
    expect(pedidos[0].system).not.toMatch(/Etapas:.*(Ganad|Perdid)/);
    // Con un modelo real, lo que el esquema no nombre se pierde; y sin la fecha no puede poner un recordatorio.
    const turnoCompleto = { reply: '', handoff: false, handoffReason: null, summary: '', score: 0, qualification: [], tags: [], nextAction: null, actions: { city: 'Cali' } };
    expect(pedidos[0].schema.parse(turnoCompleto).actions?.city).toBe('Cali');
    expect(pedidos[0].messages.map((m) => m.content).join()).toContain('Fecha y hora del negocio');
    expect((await oportunidad(c.personId)).stageId).toBe(c.destino.id);
    expect(await tareas(c.conversationId)).toMatchObject([{ title: 'Llamar a Ana', isReminder: true, personId: c.personId }]);
    expect(await ficha(c.personId)).toMatchObject({ name: 'Ana Ruiz', city: 'Cali', identifiers: [{ value: c.correo }] });
    const hechas = await notas(c.conversationId);
    expect(hechas).toHaveLength(5);
    expect(hechas[0].body).toContain('Movió en el embudo');

    await deshacer(observador, c.conversationId, hechas[0].id).expect(403);
    await deshacer(ajena, c.conversationId, hechas[0].id).expect(404);
    for (const n of hechas) await deshacer(duena, c.conversationId, n.id).expect(200);
    await deshacer(duena, c.conversationId, hechas[0].id).expect(409);
    expect((await oportunidad(c.personId)).stageId).toBe(c.antes);
    expect(await tareas(c.conversationId)).toEqual([]);
    expect(await ficha(c.personId)).toMatchObject({ name: null, city: null, identifiers: [] });
    // Queda quién deshizo, y el movimiento de vuelta es de esa persona y no de la IA.
    const { id: userId } = await prisma.user.findFirstOrThrow({ where: { email: 'daniel@redzilla.co' }, select: { id: true } });
    expect((await notas(c.conversationId))[0].payload).toMatchObject({ undone: true, undoneBy: userId });
    const movida = await oportunidad(c.personId);
    const registros = await prisma.auditLog.findMany({ where: { entityId: movida.id, action: 'opportunity.moved' } });
    expect(registros.map((r) => r.actorId)).toContain(userId);
  });

  it('no pisa lo que ya estaba en la ficha ni anota lo que el cliente no escribió', async () => {
    const c = await escenario();
    await prisma.person.update({ where: { id: c.personId }, data: { name: 'Anita', city: null } });
    acciones = { name: 'Ana Ruiz', city: 'Medellín' };
    await turno(c.conversationId);
    expect(await ficha(c.personId)).toMatchObject({ name: 'Anita', city: null });
    expect(await notas(c.conversationId)).toEqual([]);
  });

  it('no mueve a ganado ni a perdido, ni acepta una fecha pasada', async () => {
    const c = await escenario();
    const cerrada = await prisma.stage.findFirstOrThrow({ where: { pipeline: { opportunities: { some: { personId: c.personId } } }, kind: 'WON' } });
    acciones = { stage: cerrada.name, reminder: { title: 'Tarde', date: '2020-01-01T10:00' } };
    await turno(c.conversationId);
    expect((await oportunidad(c.personId)).stageId).toBe(c.antes);
    expect(await tareas(c.conversationId)).toEqual([]);
  });

  it('no deshace lo que alguien cambió después', async () => {
    const c = await escenario();
    acciones = { city: 'Cali' };
    await turno(c.conversationId);
    const [nota] = await notas(c.conversationId);
    await prisma.person.update({ where: { id: c.personId }, data: { city: 'Bogotá' } });
    const res = await deshacer(duena, c.conversationId, nota.id).expect(409);
    expect(res.body.message).toContain('alguien lo cambió');
    expect((await ficha(c.personId)).city).toBe('Bogotá');
    expect((await prisma.message.findUniqueOrThrow({ where: { id: nota.id } })).payload).toMatchObject({ undone: false });
  });

  it('con revisión van en la propuesta: descartada no hace nada, enviada las hace', async () => {
    await poner({ state: 'REVIEW' });
    const c = await escenario();
    await turno(c.conversationId);
    const ver = async () => (await pedir(duena, 'get', `/ai/conversations/${c.conversationId}/suggestion`).expect(200)).body as { id: string; text: string; actions: string[] };
    expect((await ver()).actions).toHaveLength(5);
    expect((await oportunidad(c.personId)).stageId).toBe(c.antes);
    await pedir(duena, 'delete', `/ai/conversations/${c.conversationId}/suggestion`).expect(204);
    expect(await notas(c.conversationId)).toEqual([]);

    await turno(c.conversationId);
    const s = await ver();
    await pedir(duena, 'post', `/conversations/${c.conversationId}/messages`).send({ type: 'TEXT', body: s.text, suggestionId: s.id }).expect(201);
    for (let i = 0; i < 80 && (await notas(c.conversationId)).length < 5; i++) await new Promise((r) => setTimeout(r, 100));
    expect((await oportunidad(c.personId)).stageId).toBe(c.destino.id);
    expect(await tareas(c.conversationId)).toHaveLength(1);
    expect((await ficha(c.personId)).name).toBe('Ana Ruiz');
  });

  it('con una sola acción encendida, las otras no se hacen', async () => {
    await poner({ state: 'ACTIVE', actions: ['STAGE'] });
    const c = await escenario();
    await turno(c.conversationId);
    expect((await oportunidad(c.personId)).stageId).toBe(c.destino.id);
    expect(await tareas(c.conversationId)).toEqual([]);
    expect(await ficha(c.personId)).toMatchObject({ name: null, city: null, identifiers: [] });
    expect(await notas(c.conversationId)).toHaveLength(1);
    await poner({ actions: ['STAGE', 'REMINDER', 'DATA'] });
  });

  it('en revisión, responder otra cosa sin usar la propuesta no hace sus acciones', async () => {
    await poner({ state: 'REVIEW' });
    const c = await escenario();
    await turno(c.conversationId);
    await pedir(duena, 'post', `/conversations/${c.conversationId}/messages`).send({ type: 'TEXT', body: 'Te escribo más tarde, gracias' }).expect(201);
    await new Promise((r) => setTimeout(r, 1500));
    expect(await notas(c.conversationId)).toEqual([]);
    expect((await oportunidad(c.personId)).stageId).toBe(c.antes);
    expect(await tareas(c.conversationId)).toEqual([]);
    expect((await ficha(c.personId)).city).toBeNull();
    await poner({ state: 'ACTIVE' });
  });

  it('no devuelve la etapa que una persona cambió después', async () => {
    const c = await escenario();
    acciones = { stage: c.destino.name };
    await turno(c.conversationId);
    const [nota] = await notas(c.conversationId);
    const tercera = await prisma.stage.findFirstOrThrow({ where: { pipelineId: c.destino.pipelineId, kind: 'OPEN', id: { notIn: [c.antes, c.destino.id] } } });
    await prisma.opportunity.updateMany({ where: { personId: c.personId }, data: { stageId: tercera.id } });
    await deshacer(duena, c.conversationId, nota.id).expect(409);
    expect((await oportunidad(c.personId)).stageId).toBe(tercera.id);
  });

  it('no pisa un correo que ya tenía ni toma el de otro contacto', async () => {
    const dueno = await escenario();
    acciones = { email: dueno.correo };
    await turno(dueno.conversationId);
    // Ya tiene correo: otro que escriba no lo cambia.
    await prisma.message.create({ data: { accountId: duena.accountId, conversationId: dueno.conversationId, direction: 'INBOUND', senderType: 'CONTACT', body: 'mejor otro@correo.co', status: 'DELIVERED' } });
    acciones = { email: 'otro@correo.co' };
    await turno(dueno.conversationId);
    expect((await ficha(dueno.personId)).identifiers).toMatchObject([{ value: dueno.correo }]);
    expect(await notas(dueno.conversationId)).toHaveLength(1);
    // El de otro contacto tampoco se toma.
    const otro = await chatNuevo(`Mi correo es ${dueno.correo}`);
    acciones = { email: dueno.correo };
    await turno(otro.conversationId);
    expect((await ficha(otro.personId)).identifiers).toEqual([]);
    expect(await notas(otro.conversationId)).toEqual([]);
    expect((await ficha(dueno.personId)).identifiers).toHaveLength(1);
  });

  it('un correo escrito por un cliente no sirve para quedarse con los mensajes de otro, y al deshacer se borra', async () => {
    const c = await escenario();
    acciones = { email: c.correo };
    await turno(c.conversationId);
    // Luego alguien registra a la verdadera persona de ese correo, con su teléfono.
    const otra = await app.get(IdentityService).resolvePerson(duena.accountId, [{ type: 'PHONE', value: `57316${base}99` }, { type: 'EMAIL', value: c.correo }]);
    personas.push(otra.personId);
    expect(otra).toMatchObject({ created: true });
    expect(await prisma.personIdentifier.count({ where: { personId: c.personId, type: 'PHONE', value: { contains: `57316${base}99` } } })).toBe(0);
    const [nota] = await notas(c.conversationId);
    await deshacer(duena, c.conversationId, nota.id).expect(200);
    expect(await prisma.personIdentifier.count({ where: { accountId: duena.accountId, type: 'EMAIL', value: c.correo } })).toBe(0);
  });

  it('un dato tiene que estar escrito entero, no dentro de otra palabra', async () => {
    const c = await escenario();
    await prisma.message.updateMany({ where: { conversationId: c.conversationId, direction: 'INBOUND' }, data: { body: 'Quiero calidad' } });
    acciones = { city: 'Cali' };
    await turno(c.conversationId);
    expect((await ficha(c.personId)).city).toBeNull();
  });

  it('no descarta un recordatorio que alguien cambió', async () => {
    const c = await escenario();
    await turno(c.conversationId);
    const [nota] = (await notas(c.conversationId)).filter((n) => n.body?.includes('recordatorio'));
    await prisma.task.updateMany({ where: { conversationId: c.conversationId }, data: { title: 'Llamar a Ana el viernes' } });
    await deshacer(duena, c.conversationId, nota.id).expect(409);
    expect(await tareas(c.conversationId)).toHaveLength(1);
  });

  it('no descarta un recordatorio que alguien reprogramó', async () => {
    const c = await escenario();
    await turno(c.conversationId);
    const [nota] = (await notas(c.conversationId)).filter((n) => n.body?.includes('recordatorio'));
    await prisma.task.updateMany({ where: { conversationId: c.conversationId }, data: { dueAt: new Date(Date.now() + 9 * 86_400_000) } });
    await deshacer(duena, c.conversationId, nota.id).expect(409);
    expect(await tareas(c.conversationId)).toHaveLength(1);
  });

  it('la nota de una acción no hace que un mensaje sin contestar parezca leído', async () => {
    const c = await escenario();
    await turno(c.conversationId);
    // La respuesta no salió; las notas de las acciones quedan.
    await prisma.message.updateMany({ where: { conversationId: c.conversationId, senderType: 'AI', type: { not: 'NOTE' } }, data: { status: 'FAILED' } });
    expect((await pedir(duena, 'get', `/conversations/${c.conversationId}`).expect(200)).body.unreadCount).toBeGreaterThan(0);
  });

  it('si la calificación del mismo turno ya movió al cliente, el movimiento pedido no lo devuelve atrás', async () => {
    const c = await escenario();
    const { pipelineId } = c.destino;
    await prisma.stage.findFirstOrThrow({ where: { pipelineId, isQualified: true, id: { not: c.antes } } });
    const tercera = await prisma.stage.findFirstOrThrow({ where: { pipelineId, kind: 'OPEN', isQualified: false, id: { not: c.antes } } });
    acciones = { stage: tercera.name };
    turnoExtra = { score: 95, handoff: true, handoffReason: 'Quiere comprar' };
    await turno(c.conversationId);
    turnoExtra = {};
    const final = await oportunidad(c.personId);
    expect(final.stage.isQualified).toBe(true);
    expect((await notas(c.conversationId)).filter((n) => (n.payload as { kind?: string } | null)?.kind === 'ai-action')).toEqual([]);
  });

  it('el correo dicho en un chat: la importación no lo usa, si una persona lo confirma se queda, si lo quita queda libre y lo que ella quitó no vuelve', async () => {
    const identidad = app.get(IdentityService);
    const c = await escenario();
    acciones = { email: c.correo };
    await turno(c.conversationId);
    const [nota] = await notas(c.conversationId);
    const mios = () => prisma.personIdentifier.findMany({ where: { personId: c.personId, type: 'EMAIL' } });

    // Importar ese correo con otro teléfono no le suma el teléfono a este contacto.
    const telefono = `57317${base}11`;
    const duenos = await app.get(ContactsFilesService)['linkPhonesByEmail'](duena.accountId, 'CO', [{ row: 1, phone: telefono, email: c.correo }]);
    expect(duenos.get(c.correo)).toBe(c.personId);
    expect(await prisma.personIdentifier.count({ where: { personId: c.personId, type: 'PHONE', value: { contains: telefono } } })).toBe(0);
    // Y junto a un teléfono nuevo deja la sugerencia de unión para que decida una persona.
    const otra = await identidad.resolvePerson(duena.accountId, [{ type: 'PHONE', value: `57317${base}22` }, { type: 'EMAIL', value: c.correo }]);
    personas.push(otra.personId);
    expect(await prisma.identitySuggestion.count({ where: { OR: [{ personId: c.personId, candidateId: otra.personId }, { personId: otra.personId, candidateId: c.personId }] } })).toBe(1);

    // Quien lo quita lo deja libre.
    await pedir(duena, 'put', `/contacts/${c.personId}/email`).send({ email: '' }).expect(200);
    expect(await mios()).toEqual([]);

    // Puesto y quitado por una persona: la IA no lo vuelve a poner.
    await pedir(duena, 'put', `/contacts/${c.personId}/email`).send({ email: c.correo }).expect(200);
    await pedir(duena, 'put', `/contacts/${c.personId}/email`).send({ email: '' }).expect(200);
    expect(await identidad.llenarSiVacio(duena.accountId, c.personId, 'email', c.correo)).toBe(false);
    await deshacer(duena, c.conversationId, nota.id).expect(409);
  });

  it('un correo que una persona confirmó no lo borra «Deshacer»', async () => {
    const c = await escenario();
    acciones = { email: c.correo };
    await turno(c.conversationId);
    const [nota] = await notas(c.conversationId);
    await pedir(duena, 'put', `/contacts/${c.personId}/email`).send({ email: c.correo }).expect(200);
    await deshacer(duena, c.conversationId, nota.id).expect(409);
    expect((await ficha(c.personId)).identifiers).toMatchObject([{ value: c.correo, method: 'MANUAL' }]);
  });

  it('no vuelve a anotar un dato que alguien quitó, y sí uno distinto', async () => {
    const c = await escenario();
    acciones = { email: c.correo, city: 'Cali' };
    await turno(c.conversationId);
    const deCiudad = (await notas(c.conversationId)).find((n) => n.body?.includes('ciudad'))!;
    await deshacer(duena, c.conversationId, deCiudad.id).expect(200);
    await pedir(duena, 'put', `/contacts/${c.personId}/email`).send({ email: '' }).expect(200);

    // El cliente sigue escribiendo; lo de antes sigue en la conversación.
    await prisma.message.create({ data: { accountId: duena.accountId, conversationId: c.conversationId, direction: 'INBOUND', senderType: 'CONTACT', body: `Quedo atenta. Mejor escríbanme a otra${base}@correo.co`, status: 'DELIVERED' } });
    await turno(c.conversationId);
    expect(await ficha(c.personId)).toMatchObject({ city: null, identifiers: [] });
    expect(await notas(c.conversationId)).toHaveLength(2);

    await prisma.message.create({ data: { accountId: duena.accountId, conversationId: c.conversationId, direction: 'INBOUND', senderType: 'CONTACT', body: 'Ese sí es mi correo', status: 'DELIVERED' } });
    acciones = { email: `otra${base}@correo.co` };
    await turno(c.conversationId);
    expect((await ficha(c.personId)).identifiers).toMatchObject([{ value: `otra${base}@correo.co` }]);
  });

  it('no crea un segundo recordatorio mientras haya uno pendiente', async () => {
    const c = await escenario();
    await turno(c.conversationId);
    await prisma.message.create({ data: { accountId: duena.accountId, conversationId: c.conversationId, direction: 'INBOUND', senderType: 'CONTACT', body: 'Sí, llámenme', status: 'DELIVERED' } });
    await turno(c.conversationId);
    expect(await tareas(c.conversationId)).toHaveLength(1);
  });

  it('un asesor no deshace nada en el chat de otro', async () => {
    const c = await escenario();
    acciones = { city: 'Cali' };
    await turno(c.conversationId);
    const [nota] = await notas(c.conversationId);
    const asesor1 = await login('asesor1@redzilla.co');
    const asesor2 = await login('asesor2@redzilla.co');
    const { id } = await prisma.user.findFirstOrThrow({ where: { email: 'asesor1@redzilla.co' }, select: { id: true } });
    await prisma.conversation.update({ where: { id: c.conversationId }, data: { assigneeId: id } });
    await deshacer(asesor2, c.conversationId, nota.id).expect(404);
    expect((await ficha(c.personId)).city).toBe('Cali');
    await deshacer(asesor1, c.conversationId, nota.id).expect(200);
  });

  it('el chat de prueba dice qué haría sin hacer nada', async () => {
    const c = await escenario();
    const antes = await prisma.task.count({ where: { accountId: duena.accountId } });
    const res = await pedir(duena, 'post', `/ai/agents/${agente}/preview`).send({ message: c.texto }).expect(200);
    expect(res.body.actions.join('\n')).toContain('Crear un recordatorio');
    expect(res.body.actions.join('\n')).toContain('Anotar la ciudad: Cali');
    expect(await prisma.task.count({ where: { accountId: duena.accountId } })).toBe(antes);
    expect((await oportunidad(c.personId)).stageId).toBe(c.antes);
  });

  describe('asignar a un asesor y apagarse', () => {
    const chatDe = (id: string) => prisma.conversation.findUniqueOrThrow({ where: { id } });
    const asesor = async () => (await prisma.membership.findFirstOrThrow({ where: { accountId: duena.accountId, user: { email: 'asesor1@redzilla.co' } }, include: { user: true } })).user;

    beforeAll(async () => {
      await poner({ actions: ['ASSIGN', 'OFF'] });
    });

    it('con un nombre que es de una sola persona le asigna el chat y deja de responder; se puede deshacer', async () => {
      const c = await chatNuevo('Quiero hablar con quien ve empresas');
      const quien = await asesor();
      const antes = await chatDe(c.conversationId);
      acciones = { assignTo: quien.name.split(' ')[0].toLowerCase() };
      await turno(c.conversationId);
      expect(await chatDe(c.conversationId)).toMatchObject({ assigneeId: quien.id, aiState: 'HANDED_OFF', status: 'OPEN' });
      expect(pedidos.at(-1)!.system).toContain(quien.name);
      const nota = (await notas(c.conversationId)).find((n) => (n.payload as { kind?: string } | null)?.kind === 'ai-action')!;
      expect(nota.body).toContain(`Asignó el chat a ${quien.name}`);
      await deshacer(duena, c.conversationId, nota.id).expect(200);
      expect(await chatDe(c.conversationId)).toMatchObject({ assigneeId: antes.assigneeId, aiState: 'ATTENDING', status: 'BOT' });
    });

    it('si le anuncia a alguien por su nombre y no pide la asignación, el chat queda con esa persona, con el motivo', async () => {
      const equipo = await prisma.membership.findMany({ where: { accountId: duena.accountId, user: { email: { in: ['asesor1@redzilla.co', 'asesor2@redzilla.co'] } } }, include: { user: true } });
      // Los dos, uno tras otro: el reparto no puede acertar a ambos por casualidad en este orden.
      for (const { user } of [...equipo, ...equipo]) {
        const c = await chatNuevo('Me cobraron dos veces');
        acciones = null;
        turnoExtra = { handoff: true, handoffReason: 'Cobro duplicado', reply: `Te voy a pasar con ${user.name}.` };
        try {
          await turno(c.conversationId);
        } finally {
          turnoExtra = {};
        }
        expect(await chatDe(c.conversationId)).toMatchObject({ assigneeId: user.id, aiState: 'HANDED_OFF' });
        const todas = await prisma.message.findMany({ where: { conversationId: c.conversationId, type: 'NOTE' } });
        expect(todas.map((n) => n.body).join('\n')).toContain('Cobro duplicado');
      }
    });

    it('con un nombre que no existe no asigna por nombre: pasa a una persona y lo dice', async () => {
      const c = await chatNuevo('Quiero hablar con Wilfredo');
      acciones = { assignTo: 'Wilfredo' };
      await turno(c.conversationId);
      expect(await chatDe(c.conversationId)).toMatchObject({ aiState: 'HANDED_OFF' });
      expect((await notas(c.conversationId)).map((n) => n.body).join('\n')).toContain('no hay una sola persona del equipo que se llame «Wilfredo»');
    });

    it('nunca asigna a un observador', async () => {
      const c = await chatNuevo('Pásame con el observador');
      const miron = await prisma.membership.findFirstOrThrow({ where: { accountId: duena.accountId, role: 'VIEWER' }, include: { user: true } });
      acciones = { assignTo: miron.user.name };
      await turno(c.conversationId);
      expect((await chatDe(c.conversationId)).assigneeId).not.toBe(miron.userId);
    });

    it('se apaga solo en ese chat, tras responder; se puede deshacer', async () => {
      const otro = await chatNuevo('Hola');
      const c = await chatNuevo('Ya pagué');
      acciones = { turnOff: true };
      await turno(c.conversationId);
      expect(await chatDe(c.conversationId)).toMatchObject({ aiEnabled: false, aiState: 'PAUSED' });
      expect(await chatDe(otro.conversationId)).toMatchObject({ aiEnabled: true, aiState: 'ATTENDING' });
      expect(await prisma.message.count({ where: { conversationId: c.conversationId, senderType: 'AI', type: 'TEXT' } })).toBe(1);
      const [nota] = await notas(c.conversationId);
      await deshacer(duena, c.conversationId, nota.id).expect(200);
      expect(await chatDe(c.conversationId)).toMatchObject({ aiEnabled: true, aiState: 'ATTENDING', status: 'BOT' });
    });

    it('no asigna a alguien desactivado', async () => {
      const c = await chatNuevo('Pásame con ella');
      const quien = await asesor();
      const donde = { accountId: duena.accountId, userId: quien.id };
      await prisma.membership.updateMany({ where: donde, data: { isActive: false } });
      acciones = { assignTo: quien.name };
      await turno(c.conversationId);
      await prisma.membership.updateMany({ where: donde, data: { isActive: true } });
      expect((await chatDe(c.conversationId)).assigneeId).not.toBe(quien.id);
    });

    it('«Deshacer» también quita lo que puso la entrega: espera, dueño y tarea pendiente', async () => {
      const c = await chatNuevo('Quiero hablar con alguien');
      await prisma.conversation.update({ where: { id: c.conversationId }, data: { assigneeId: null } });
      await prisma.person.update({ where: { id: c.personId }, data: { ownerId: null } });
      acciones = { assignTo: (await asesor()).name };
      await turno(c.conversationId);
      const [nota] = (await notas(c.conversationId)).filter((n) => (n.payload as { kind?: string } | null)?.kind === 'ai-action');
      await deshacer(duena, c.conversationId, nota.id).expect(200);
      expect(await chatDe(c.conversationId)).toMatchObject({ assigneeId: null, awaitingSince: null, status: 'BOT' });
      expect((await ficha(c.personId)).ownerId).toBeNull();
      expect(await prisma.task.count({ where: { conversationId: c.conversationId, isNextAction: true, status: 'OPEN' } })).toBe(0);
    });

    it('«Deshacer» no borra la espera si el cliente escribió después', async () => {
      const c = await chatNuevo('Quiero hablar con alguien');
      await prisma.conversation.update({ where: { id: c.conversationId }, data: { assigneeId: null } });
      const trato = await oportunidad(c.personId);
      const quien = await asesor();
      await prisma.person.update({ where: { id: c.personId }, data: { ownerId: null } });
      await prisma.opportunity.update({ where: { id: trato.id }, data: { ownerId: quien.id } });
      acciones = { assignTo: quien.name };
      await turno(c.conversationId);
      const [nota] = (await notas(c.conversationId)).filter((n) => (n.payload as { kind?: string } | null)?.kind === 'ai-action');
      const { person } = await prisma.conversation.findUniqueOrThrow({ where: { id: c.conversationId }, include: { person: { include: { identifiers: { where: { type: 'PHONE' } } } } } });
      await pedir(duena, 'post', '/dev/simulate/inbound').send({ channelId: canalId, phone: person.identifiers[0].value, text: '¿Sigues ahí?' }).expect(202);
      for (let i = 0; i < 80 && !(await prisma.message.count({ where: { conversationId: c.conversationId, body: '¿Sigues ahí?' } })); i++) await new Promise((r) => setTimeout(r, 100));
      await deshacer(duena, c.conversationId, nota.id).expect(200);
      expect((await chatDe(c.conversationId)).awaitingSince).not.toBeNull();
      expect((await oportunidad(c.personId)).ownerId).toBe(quien.id);
    });

    it('no se deshace si después contestó una persona', async () => {
      for (const pedida of [{ turnOff: true }, { assignTo: (await asesor()).name }]) {
        const c = await chatNuevo('Ya pagué');
        acciones = pedida;
        await turno(c.conversationId);
        const [nota] = (await notas(c.conversationId)).filter((n) => (n.payload as { kind?: string } | null)?.kind === 'ai-action');
        await pedir(duena, 'post', `/conversations/${c.conversationId}/messages`).send({ type: 'TEXT', body: 'Hola, soy del equipo' }).expect(201);
        await deshacer(duena, c.conversationId, nota.id).expect(409);
        expect((await chatDe(c.conversationId)).status).not.toBe('BOT');
      }
    });

    it('apagarse y pasar a una persona a la vez: se puede deshacer el apagado sin quitar la entrega', async () => {
      const c = await chatNuevo('Quiero comprar');
      acciones = { turnOff: true };
      turnoExtra = { handoff: true, handoffReason: 'Quiere comprar' };
      await turno(c.conversationId);
      turnoExtra = {};
      const [nota] = (await notas(c.conversationId)).filter((n) => (n.payload as { kind?: string } | null)?.kind === 'ai-action');
      await deshacer(duena, c.conversationId, nota.id).expect(200);
      expect(await chatDe(c.conversationId)).toMatchObject({ aiEnabled: true, aiState: 'HANDED_OFF', status: 'OPEN' });
    });

    it('«Con revisión»: la entrega a una persona no espera a que envíen la propuesta', async () => {
      await poner({ state: 'REVIEW' });
      const c = await chatNuevo('Quiero hablar con alguien');
      acciones = { assignTo: (await asesor()).name };
      turnoExtra = { handoff: true, handoffReason: 'Lo pidió' };
      await turno(c.conversationId);
      turnoExtra = {};
      await poner({ state: 'ACTIVE' });
      expect(await chatDe(c.conversationId)).toMatchObject({ aiState: 'HANDED_OFF' });
    });

    it('con las opciones apagadas no hace nada de esto', async () => {
      await poner({ actions: [] });
      const c = await chatNuevo('Ya pagué');
      acciones = { turnOff: true, assignTo: (await asesor()).name };
      await turno(c.conversationId);
      expect(await chatDe(c.conversationId)).toMatchObject({ aiEnabled: true, aiState: 'ATTENDING' });
    });
  });
});
