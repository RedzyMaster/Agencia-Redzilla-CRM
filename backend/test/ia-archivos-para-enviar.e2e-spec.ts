/**
 * Lo que el agente puede enviar: la lista (archivos y ubicaciones), el envío en Activo, la propuesta que espera a una
 * persona en Con revisión y el chat de prueba. Contra la base real; el modelo se simula y el canal es el de desarrollo.
 */
import { Test } from '@nestjs/testing';
import { StandardSchemaValidationPipe, type INestApplication } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service.js';
import { AgentService } from '../src/modules/ai/agent.service.js';
import { AiGatewayService } from '../src/modules/ai/ai-gateway.service.js';
import { MediaStorageService } from '../src/modules/inbox/media-storage.service.js';

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);

describe('Archivos que el agente envía (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  type Sesion = { token: string; accountId: string };
  let duena: Sesion, gerente: Sesion, asesor: Sesion, ajena: Sesion;
  let canalId = '';
  let conversationId = '';
  let agente = '';
  let foto = '';
  let lugar = '';
  let copia: Record<string, unknown> | null = null;
  let pide: string[] = [];
  /** Lo que la IA dice que el cliente volvió a pedir. */
  let otraVez: { code: string; quote: string }[] = [];
  let pedidos: { system: string; messages: { content: string }[] }[] = [];
  const telefono = `57312${String(Date.now()).slice(-7)}`;

  const login = async (email: string): Promise<Sesion> => {
    const res = await request(app.getHttpServer()).post('/api/auth/login').send({ email, password: 'Redzy2026!' }).expect(200);
    return { token: res.body.accessToken as string, accountId: res.body.user.accounts[0].id as string };
  };
  const pedir = (u: Sesion, metodo: 'get' | 'post' | 'put' | 'patch' | 'delete', ruta: string) =>
    request(app.getHttpServer())[metodo](`/api${ruta}`).set({ authorization: `Bearer ${u.token}`, 'x-account-id': u.accountId });
  const subir = (u: Sesion, nombre: string, tipo: string, data: Buffer) =>
    pedir(u, 'post', `/ai/agents/${agente}/files?use=SEND`).set('content-type', tipo).set('x-file-name', encodeURIComponent(nombre)).send(data);
  const delCliente = async (body: string) => {
    await prisma.conversation.update({ where: { id: conversationId }, data: { status: 'BOT', aiEnabled: true, aiState: 'ATTENDING', assigneeId: null } });
    await prisma.message.create({ data: { accountId: duena.accountId, conversationId, direction: 'INBOUND', senderType: 'CONTACT', type: 'TEXT', body, status: 'RECEIVED' } });
  };
  const turno = () => app.get(AgentService).runTurn(duena.accountId, conversationId, 'reply');
  const enviados = () => prisma.message.findMany({ where: { conversationId, direction: 'OUTBOUND', type: { not: 'NOTE' } }, orderBy: { createdAt: 'asc' }, include: { attachment: true } });
  const conArchivo = async () => (await enviados()).filter((m) => (m.payload as { agentFile?: string } | null)?.agentFile);
  const estado = (state: string) => pedir(duena, 'put', `/ai/agents/${agente}`).send({ state }).expect(200);
  const hasta = async (ok: () => Promise<boolean>) => {
    for (let i = 0; i < 50 && !(await ok()); i++) await new Promise((r) => setTimeout(r, 100));
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.use(cookieParser());
    app.useGlobalPipes(new StandardSchemaValidationPipe());
    await app.init();
    prisma = moduleRef.get(PrismaService);
    duena = await login('daniel@redzilla.co');
    gerente = await login('gerente@redzilla.co');
    asesor = await login('asesor1@redzilla.co');
    ajena = await login('dueno@sonrisa.co');
    const { accountId } = duena;
    await prisma.aiAgent.deleteMany({ where: { accountId } });
    copia = await prisma.aiAgentConfig.findUnique({ where: { accountId } });
    const ajustes = { enabled: false, autoReply: true, trainingMode: false, name: 'Ventas', instructions: 'Vende planes', tone: null, knowledgeBase: 'Plan A 100', monthlyBudgetUsd: null };
    await prisma.aiAgentConfig.upsert({ where: { accountId }, create: { accountId, ...ajustes }, update: ajustes });
    canalId = (await prisma.channelConnection.findFirstOrThrow({ where: { accountId, type: 'WHATSAPP' }, orderBy: { createdAt: 'asc' } })).id;
    vi.spyOn(app.get(AiGatewayService), 'run').mockImplementation((async (_ctx: unknown, pedido: { system: string; messages: { content: string }[] }) => {
      pedidos.push(pedido);
      return { data: { reply: 'Claro, mira', handoff: false, handoffReason: null, summary: '', score: 0, qualification: [], tags: [], files: pide, again: otraVez }, text: 'Claro, mira', model: 'mock' };
    }) as never);
    await pedir(duena, 'post', '/dev/simulate/inbound').send({ channelId: canalId, phone: telefono, text: 'Hola' }).expect(202);
    for (let i = 0; i < 80 && !conversationId; i++) {
      await new Promise((r) => setTimeout(r, 100));
      conversationId = (await prisma.message.findFirst({ where: { accountId, conversation: { person: { identifiers: { some: { value: { contains: telefono } } } } } }, select: { conversationId: true } }))?.conversationId ?? '';
    }
    expect(conversationId).not.toBe('');
    agente = ((await pedir(duena, 'get', '/ai/agents').expect(200)).body as { id: string }[])[0].id;
  });

  beforeEach(() => {
    pide = [];
    otraVez = [];
    pedidos = [];
  });

  afterAll(async () => {
    vi.restoreAllMocks();
    const { accountId } = duena;
    const chat = await prisma.conversation.findUnique({ where: { id: conversationId }, select: { personId: true } });
    if (chat) {
      await prisma.aiSuggestion.deleteMany({ where: { conversationId } });
      await prisma.conversationInsight.deleteMany({ where: { conversationId } });
      await prisma.message.deleteMany({ where: { conversationId } });
      await prisma.conversation.delete({ where: { id: conversationId } });
      await prisma.person.delete({ where: { id: chat.personId } });
    }
    await prisma.aiAgent.deleteMany({ where: { accountId } });
    if (copia) await prisma.aiAgentConfig.update({ where: { accountId }, data: copia as never });
    await app.close();
  });

  it('se guardan una foto y una ubicación con su «cuándo»; no cuentan como «qué debe saber»', async () => {
    const subida = await subir(duena, 'catalogo.png', 'image/png', PNG).expect(201);
    expect(subida.body).toMatchObject({ use: 'SEND', kind: 'IMAGE', status: 'READY', whenToSend: null });
    expect(subida.body).not.toHaveProperty('storageRef');
    foto = subida.body.id as string;
    await subir(duena, 'nota.txt', 'text/plain', Buffer.from('hola')).expect(400);
    const punto = await pedir(duena, 'post', `/ai/agents/${agente}/files/location`).send({ name: 'El local', lat: 4.65, lng: -74.05, whenToSend: 'cuando pregunten dónde queda' }).expect(201);
    lugar = punto.body.id as string;
    await pedir(duena, 'post', `/ai/agents/${agente}/files/location`).send({ name: 'Lejos', lat: 200, lng: 0 }).expect(400);
    expect(((await pedir(duena, 'get', `/ai/agents/${agente}`).expect(200)).body as { readFiles: number }).readFiles).toBe(0);
  });

  it('solo lo que tiene «cuándo» se le ofrece a la IA', async () => {
    await pedir(duena, 'post', `/ai/agents/${agente}/preview`).send({ message: 'hola' }).expect(200);
    expect(pedidos[0].system).toContain('- A1 · El local (ubicación). Cuándo: cuando pregunten dónde queda');
    expect(pedidos[0].system).not.toContain('catalogo.png');
    await pedir(duena, 'patch', `/ai/agents/${agente}/files/${foto}`).send({ whenToSend: 'cuando pidan el catálogo' }).expect(200);
  });

  it('el nombre no se repite en el agente; se puede cambiar y sale al cliente con su extensión', async () => {
    const repetido = await subir(duena, 'CATALOGO.png', 'image/png', PNG).expect(400);
    expect(repetido.body.message).toContain('Ya hay algo para enviar con ese nombre');
    await pedir(duena, 'post', `/ai/agents/${agente}/files/location`).send({ name: 'el local', lat: 1, lng: 1 }).expect(400);
    await pedir(duena, 'patch', `/ai/agents/${agente}/files/${foto}`).send({ name: 'El local' }).expect(400);
    // Cambiarle las mayúsculas a su propio nombre no es repetirlo.
    await pedir(duena, 'patch', `/ai/agents/${agente}/files/${foto}`).send({ name: 'El Local de Cali' }).expect(200);
    expect((await pedir(duena, 'patch', `/ai/agents/${agente}/files/${foto}`).send({ name: 'Lista de precios' }).expect(200)).body.name).toBe('Lista de precios');
    await pedir(duena, 'post', `/ai/agents/${agente}/preview`).send({ message: 'hola' }).expect(200);
    expect(pedidos[0].system).toContain('A1 · Lista de precios (');
    await pedir(duena, 'patch', `/ai/agents/${agente}/files/${foto}`).send({ name: 'catalogo.png' }).expect(200);
  });

  it('otra empresa no toca nada; la gerencia y el asesor no cambian', async () => {
    const ruta = `/ai/agents/${agente}/files`;
    const punto = { name: 'x', lat: 1, lng: 1 };
    await pedir(ajena, 'post', `${ruta}/location`).send(punto).expect(404);
    await pedir(ajena, 'patch', `${ruta}/${foto}`).send({ whenToSend: 'ya' }).expect(404);
    await subir(ajena, 'x.png', 'image/png', PNG).expect(404);
    for (const u of [gerente, asesor]) {
      await pedir(u, 'post', `${ruta}/location`).send(punto).expect(403);
      await pedir(u, 'patch', `${ruta}/${foto}`).send({ whenToSend: 'ya' }).expect(403);
    }
  });

  it('el chat de prueba muestra lo que enviaría y no sale nada', async () => {
    const antes = (await enviados()).length;
    pide = ['A1', 'A2', 'A9'];
    const res = await pedir(duena, 'post', `/ai/agents/${agente}/preview`).send({ message: 'dónde quedan' }).expect(200);
    expect(res.body.files).toEqual([{ name: 'catalogo.png', kind: 'IMAGE' }, { name: 'El local', kind: 'LOCATION' }]);
    expect((await enviados()).length).toBe(antes);
  });

  it('en Activo envía el texto y después lo pedido; un código que no existe se ignora', async () => {
    await pedir(duena, 'put', `/ai/agents/${agente}/channels`).send({ channelIds: [canalId] }).expect(200);
    await estado('ACTIVE');
    await delCliente('¿Me pasas el catálogo y la dirección?');
    pide = ['A1', 'A2', 'A9'];
    await turno();
    const salieron = await enviados();
    expect(salieron.map((m) => m.type)).toEqual(['TEXT', 'IMAGE', 'LOCATION']);
    expect(salieron.every((m) => m.senderType === 'AI' && m.status === 'SENT')).toBe(true);
    expect(salieron[1].attachment).toMatchObject({ fileName: 'catalogo.png' });
    expect(salieron[2].payload).toMatchObject({ lat: 4.65, lng: -74.05, agentFile: 'El local' });
    // En el siguiente turno la IA sabe que ya lo mandó.
    await delCliente('gracias');
    pide = [];
    await turno();
    expect(JSON.stringify(pedidos.at(-1)!.messages)).toContain('[Enviaste: catalogo.png]');
  });

  it('un nombre sin extensión le llega al cliente con la de su tipo', async () => {
    await pedir(duena, 'patch', `/ai/agents/${agente}/files/${foto}`).send({ name: 'Lista de precios' }).expect(200);
    await delCliente('los precios');
    pide = ['A1'];
    await turno();
    expect((await conArchivo()).at(-1)!.attachment).toMatchObject({ fileName: 'Lista de precios.png' });
    await pedir(duena, 'patch', `/ai/agents/${agente}/files/${foto}`).send({ name: 'catalogo.png' }).expect(200);
  });

  it('guiones bajos y porcentajes no se toman como comodines, y los signos de ruta no se aceptan', async () => {
    const lugarNuevo = (name: string) => pedir(duena, 'post', `/ai/agents/${agente}/files/location`).send({ name, lat: 1, lng: 1 });
    const creados: string[] = [];
    for (const name of ['Sede 1', 'Sede_1', '100%', 'Fin \\']) creados.push((await lugarNuevo(name).expect(201)).body.id as string);
    await lugarNuevo('sede_1').expect(400);
    await pedir(duena, 'patch', `/ai/agents/${agente}/files/${foto}`).send({ name: 'Precios 1/2' }).expect(400);
    await subir(duena, 'Precios: hoy.png', 'image/png', PNG).expect(400);
    for (const id of creados) await pedir(duena, 'delete', `/ai/agents/${agente}/files/${id}`).expect(200);
  });

  it('otro agente puede usar el mismo nombre', async () => {
    const otro = (await pedir(duena, 'post', '/ai/agents').send({ name: 'Otro' }).expect(201)).body.id as string;
    await pedir(duena, 'post', `/ai/agents/${otro}/files/location`).send({ name: 'El local', lat: 1, lng: 1 }).expect(201);
    await pedir(duena, 'delete', `/ai/agents/${otro}`).expect(200);
  });

  it('si un archivo no sale, el chat pasa a una persona con el motivo', async () => {
    const antes = (await conArchivo()).length;
    const lectura = vi.spyOn(app.get(MediaStorageService, { strict: false }), 'read').mockRejectedValueOnce(new Error('disco'));
    await delCliente('el catálogo otra vez');
    pide = ['A1'];
    await turno();
    lectura.mockRestore();
    expect((await conArchivo()).length).toBe(antes);
    const chat = await prisma.conversation.findUniqueOrThrow({ where: { id: conversationId } });
    expect(chat.aiState).not.toBe('ATTENDING');
  });

  it('Con revisión: queda en la propuesta, se puede quitar uno y sale al aprobarla', async () => {
    await estado('REVIEW');
    const antes = (await conArchivo()).length;
    await delCliente('catálogo y dirección');
    pide = ['A1', 'A2'];
    await turno();
    expect((await conArchivo()).length).toBe(antes);
    const propuesta = (await pedir(duena, 'get', `/ai/conversations/${conversationId}/suggestion`).expect(200)).body as { text: string; files: { id: string }[] };
    expect(propuesta.files.map((f) => f.id)).toEqual([foto, lugar]);
    await pedir(ajena, 'delete', `/ai/conversations/${conversationId}/suggestion/files/${lugar}`).expect(404);
    await pedir(duena, 'delete', `/ai/conversations/${conversationId}/suggestion/files/${lugar}`).expect(204);
    await pedir(duena, 'post', `/conversations/${conversationId}/messages`).send({ type: 'TEXT', body: propuesta.text }).expect(201);
    await hasta(async () => (await conArchivo()).length > antes);
    const nuevos = (await conArchivo()).slice(antes);
    expect(nuevos.map((m) => [m.type, m.senderType])).toEqual([['IMAGE', 'USER']]);
  });

  it('Con revisión: si la persona escribe otra cosa, los archivos no salen', async () => {
    const antes = (await conArchivo()).length;
    await delCliente('el catálogo');
    pide = ['A1'];
    await turno();
    await pedir(duena, 'post', `/conversations/${conversationId}/messages`).send({ type: 'TEXT', body: 'Hoy no tenemos, te llamo mañana para contarte todo' }).expect(201);
    await hasta(async () => (await prisma.aiSuggestion.count({ where: { conversationId, status: 'PENDING' } })) === 0);
    await new Promise((r) => setTimeout(r, 500));
    expect((await conArchivo()).length).toBe(antes);
  });

  it.each([
    ['escribe algo parecido sin usar la propuesta', false, 'Claro, mira, todavía no te lo puedo pasar', 0],
    ['usa la propuesta y la edita', true, 'Claro, mira esto', 1],
  ])('Con revisión: si la persona %s', async (_caso, usa, body, salen) => {
    const antes = (await conArchivo()).length;
    await delCliente('el catálogo');
    pide = ['A1'];
    await turno();
    const { id } = (await pedir(duena, 'get', `/ai/conversations/${conversationId}/suggestion`).expect(200)).body as { id: string };
    await pedir(duena, 'post', `/conversations/${conversationId}/messages`).send({ type: 'TEXT', body, ...(usa ? { suggestionId: id } : {}) }).expect(201);
    await hasta(async () => (await prisma.aiSuggestion.count({ where: { conversationId, status: 'PENDING' } })) === 0);
    if (salen) await hasta(async () => (await conArchivo()).length > antes);
    else await new Promise((r) => setTimeout(r, 500));
    expect((await conArchivo()).length - antes).toBe(salen);
  });

  it('quitarlo de la lista no borra lo que ya se envió', async () => {
    const enviado = (await conArchivo()).find((m) => m.type === 'IMAGE')!;
    await pedir(duena, 'delete', `/ai/agents/${agente}/files/${foto}`).expect(200);
    await expect(app.get(MediaStorageService, { strict: false }).read(duena.accountId, enviado.attachment!.storageRef!)).resolves.toBeTruthy();
  });

  it('lo ya enviado no se repite si el cliente no lo vuelve a pedir', async () => {
    await estado('ACTIVE');
    const nueva = await subir(duena, 'Catalogo de tareas.pdf', 'application/pdf', Buffer.from('%PDF-1.4 tareas')).expect(201);
    await pedir(duena, 'patch', `/ai/agents/${agente}/files/${nueva.body.id}`).send({ whenToSend: 'cuando pidan el catalogo de tareas' }).expect(200);
    await prisma.message.deleteMany({ where: { conversationId } });
    await delCliente('me mandas el cat de tareas');
    const codigo = `A${await prisma.aiAgentFile.count({ where: { agentId: agente, use: 'SEND', status: 'READY', whenToSend: { not: null } } })}`;
    pide = [codigo];
    await turno();
    expect(await conArchivo()).toHaveLength(1);
    expect(pedidos.at(-1)!.system).toContain('`again`');

    // Lo que pasó de verdad: preguntó otra cosa y el modelo lo volvió a elegir.
    await delCliente('cual es el plan mas barato?');
    await turno();
    expect(await conArchivo()).toHaveLength(1);
    // Ni con la frase de antes del envío, ni con una inventada.
    for (const quote of ['me mandas el cat de tareas', 'mándalo otra vez']) {
      await delCliente('y cuanto demora?');
      otraVez = [{ code: codigo, quote }];
      await turno();
      expect(await conArchivo()).toHaveLength(1);
    }

    await delCliente('no me llegó, me lo reenvías porfa');
    otraVez = [{ code: codigo, quote: 'me lo reenvías' }];
    await turno();
    expect(await conArchivo()).toHaveLength(2);
    // Si lo nombra, vale aunque el modelo no llene la frase.
    otraVez = [];
    await delCliente('pásame otra vez el catálogo');
    await turno();
    expect(await conArchivo()).toHaveLength(3);
  });

  it('Con revisión y al pedir una propuesta tampoco se cuela lo ya enviado', async () => {
    const codigo = `A${await prisma.aiAgentFile.count({ where: { agentId: agente, use: 'SEND', status: 'READY', whenToSend: { not: null } } })}`;
    await estado('REVIEW');
    await delCliente('cual es el plan mas barato?');
    pide = [codigo];
    await turno();
    const pendiente = async () => prisma.aiSuggestion.findFirstOrThrow({ where: { conversationId, status: 'PENDING' }, orderBy: { createdAt: 'desc' } });
    expect((await pendiente()).fileIds).toEqual([]);
    await pedir(duena, 'post', `/ai/conversations/${conversationId}/suggest`).expect(200);
    expect((await pendiente()).fileIds).toEqual([]);
    await estado('ACTIVE');
  });
});
