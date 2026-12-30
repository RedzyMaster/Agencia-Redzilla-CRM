/**
 * Varios agentes de IA contra la base de demostración: cargos, aislamiento entre empresas (regla 7), un canal en un solo
 * agente y que la pantalla de siempre siga funcionando. Ningún modelo se llama.
 */
import { Test } from '@nestjs/testing';
import { StandardSchemaValidationPipe, type INestApplication } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service.js';
import { agenteDelChat } from '../src/modules/agents/agent-resolve.js';

describe('Varios agentes de IA', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  type Sesion = { token: string; accountId: string };
  let duena: Sesion, gerente: Sesion, asesor: Sesion, otra: Sesion;
  let canales: string[] = [];

  const login = async (email: string): Promise<Sesion> => {
    const res = await request(app.getHttpServer()).post('/api/auth/login').send({ email, password: 'Redzy2026!' }).expect(200);
    return { token: res.body.accessToken as string, accountId: res.body.user.accounts[0].id as string };
  };
  const pedir = (u: Sesion, metodo: 'get' | 'post' | 'put' | 'delete', ruta: string) =>
    request(app.getHttpServer())[metodo](`/api${ruta}`).set({ authorization: `Bearer ${u.token}`, 'x-account-id': u.accountId });
  const limpiar = (accountId: string) => prisma.aiAgent.deleteMany({ where: { accountId } });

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
    otra = await login('dueno@sonrisa.co');
    canales = (await prisma.channelConnection.findMany({ where: { accountId: duena.accountId }, orderBy: { createdAt: 'asc' }, select: { id: true } })).map((c) => c.id);
    await limpiar(duena.accountId);
  });

  afterAll(async () => {
    await limpiar(duena.accountId);
    await app.close();
  });

  it('la primera vez, los ajustes de siempre aparecen como un agente con todos los canales', async () => {
    await pedir(duena, 'put', '/ai/config').send({ name: 'Ventas', instructions: 'Vende planes' }).expect(200);
    const { body } = await pedir(duena, 'get', '/ai/agents').expect(200);
    expect(body).toHaveLength(1);
    expect(body[0]).toMatchObject({ name: 'Ventas', instructions: 'Vende planes' });
    expect([...body[0].channelIds].sort()).toEqual([...canales].sort());
  });

  it('un agente nuevo nace apagado, sin canales; un canal queda en uno solo', async () => {
    const soporte = (await pedir(duena, 'post', '/ai/agents').send({ name: 'Soporte' }).expect(201)).body;
    expect(soporte).toMatchObject({ name: 'Soporte', state: 'OFF', channelIds: [] });
    await pedir(duena, 'put', `/ai/agents/${soporte.id}/channels`).send({ channelIds: [canales[0]] }).expect(200);
    const lista = (await pedir(duena, 'get', '/ai/agents').expect(200)).body as { id: string; channelIds: string[] }[];
    expect(lista.filter((a) => a.channelIds.includes(canales[0])).map((a) => a.id)).toEqual([soporte.id]);
  });

  it('cada canal responde con su agente y la pantalla de siempre sigue editando el primero', async () => {
    const chat = (channelId: string) => agenteDelChat(prisma, duena.accountId, { channelId, personId: 'nadie' }, async () => 'sin agentes');
    expect(await chat(canales[0])).toMatchObject({ name: 'Soporte' });
    expect(await chat(canales[1])).toMatchObject({ name: 'Ventas' });
    await pedir(duena, 'put', '/ai/config').send({ instructions: 'Vende planes anuales' }).expect(200);
    expect(await chat(canales[1])).toMatchObject({ instructions: 'Vende planes anuales' });
    expect(await chat(canales[0])).toMatchObject({ instructions: '' });
  });

  it('estado y números de prueba: en pruebas solo atiende a los registrados', async () => {
    const [, soporte] = (await pedir(duena, 'get', '/ai/agents').expect(200)).body as { id: string }[];
    const res = await pedir(duena, 'put', `/ai/agents/${soporte.id}`).send({ state: 'TEST', testPhones: ['+57 300 111 2233'] }).expect(200);
    expect(res.body).toMatchObject({ state: 'TEST', testPhones: ['573001112233'] });
    await pedir(duena, 'put', `/ai/agents/${soporte.id}`).send({ state: 'ASSIST' }).expect(400);
  });

  it('el entrenamiento pone a revisar a los agentes y al apagarlo vuelven a como estaban', async () => {
    const [ventas, soporte] = (await pedir(duena, 'get', '/ai/agents').expect(200)).body as { id: string; state: string }[];
    await pedir(duena, 'put', `/ai/agents/${ventas.id}`).send({ state: 'ACTIVE' }).expect(200);
    const estados = async () => ((await pedir(duena, 'get', '/ai/agents').expect(200)).body as { state: string }[]).map((a) => a.state);
    await pedir(duena, 'put', '/ai/training-mode').send({ enabled: true }).expect(200);
    expect(await estados()).toEqual(['REVIEW', 'TEST']);
    await pedir(duena, 'put', '/ai/training-mode').send({ enabled: false }).expect(200);
    expect(await estados()).toEqual(['ACTIVE', 'TEST']);
    expect(soporte.id).toBeTruthy();
  });

  it('duplica apagado y sin canales, y no deja pasar de cinco', async () => {
    const [ventas] = (await pedir(duena, 'get', '/ai/agents').expect(200)).body as { id: string }[];
    const copia = (await pedir(duena, 'post', `/ai/agents/${ventas.id}/duplicate`).expect(201)).body;
    expect(copia).toMatchObject({ name: 'Ventas (copia)', state: 'OFF', channelIds: [], instructions: 'Vende planes anuales' });
    await pedir(duena, 'post', '/ai/agents').send({ name: 'Cuatro' }).expect(201);
    await pedir(duena, 'post', '/ai/agents').send({ name: 'Cinco' }).expect(201);
    await pedir(duena, 'post', '/ai/agents').send({ name: 'Seis' }).expect(400);
  });

  it('borrar deja sus canales sin agente; el único que queda no se borra', async () => {
    const lista = (await pedir(duena, 'get', '/ai/agents').expect(200)).body as { id: string; name: string }[];
    for (const a of lista.slice(1)) await pedir(duena, 'delete', `/ai/agents/${a.id}`).expect(200);
    const chat = await agenteDelChat(prisma, duena.accountId, { channelId: canales[0], personId: 'nadie' }, async () => 'sin agentes');
    expect(chat).toBeNull();
    await pedir(duena, 'delete', `/ai/agents/${lista[0].id}`).expect(400);
  });

  it('la gerencia ve y no cambia; un asesor no ve', async () => {
    const [{ id }] = (await pedir(gerente, 'get', '/ai/agents').expect(200)).body as { id: string }[];
    await pedir(gerente, 'get', `/ai/agents/${id}`).expect(200);
    await pedir(gerente, 'post', '/ai/agents').send({ name: 'X' }).expect(403);
    await pedir(gerente, 'put', `/ai/agents/${id}`).send({ name: 'X' }).expect(403);
    await pedir(gerente, 'put', `/ai/agents/${id}/channels`).send({ channelIds: [] }).expect(403);
    await pedir(gerente, 'post', `/ai/agents/${id}/duplicate`).expect(403);
    await pedir(gerente, 'delete', `/ai/agents/${id}`).expect(403);
    await pedir(asesor, 'get', '/ai/agents').expect(403);
  });

  it('otra empresa no encuentra un agente ajeno ni le puede poner sus canales', async () => {
    const [{ id }] = (await pedir(duena, 'get', '/ai/agents').expect(200)).body as { id: string }[];
    await pedir(otra, 'get', `/ai/agents/${id}`).expect(404);
    await pedir(otra, 'put', `/ai/agents/${id}`).send({ name: 'Ajeno' }).expect(404);
    await pedir(otra, 'put', `/ai/agents/${id}/channels`).send({ channelIds: [] }).expect(404);
    await pedir(otra, 'post', `/ai/agents/${id}/duplicate`).expect(404);
    await pedir(otra, 'delete', `/ai/agents/${id}`).expect(404);
    expect(((await pedir(otra, 'get', '/ai/agents').expect(200)).body as { id: string }[]).map((a) => a.id)).not.toContain(id);
    const ajeno = (await prisma.channelConnection.findFirstOrThrow({ where: { accountId: otra.accountId } })).id;
    await pedir(duena, 'put', `/ai/agents/${id}/channels`).send({ channelIds: [ajeno] }).expect(404);
    await limpiar(otra.accountId);
  });
});
