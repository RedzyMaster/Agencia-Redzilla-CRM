/**
 * Lo que el agente sabe por archivos: subir, leer, reintentar y quitar, por HTTP y contra la base. Cada empresa ve solo lo
 * suyo, solo dueño y administrador lo cambian, y el disco no se borra mientras otro agente lo use.
 */
import { Test } from '@nestjs/testing';
import { StandardSchemaValidationPipe, type INestApplication } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service.js';
import { AiGatewayService } from '../src/modules/ai/ai-gateway.service.js';
import { WORD } from '../src/modules/ai/office-text.js';
import { zip } from './zip-de-prueba.js';


describe('El agente aprende de Word y Excel (HTTP)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let gateway: AiGatewayService;
  type Sesion = { token: string; accountId: string };
  let duena: Sesion, otra: Sesion;

  const login = async (email: string): Promise<Sesion> => {
    const res = await request(app.getHttpServer()).post('/api/auth/login').send({ email, password: 'Redzy2026!' }).expect(200);
    return { token: res.body.accessToken as string, accountId: res.body.user.accounts[0].id as string };
  };
  const pedir = (u: Sesion, metodo: 'get' | 'post' | 'delete', ruta: string) =>
    request(app.getHttpServer())[metodo](`/api${ruta}`).set({ authorization: `Bearer ${u.token}`, 'x-account-id': u.accountId });
  const subir = (u: Sesion, id: string, nombre: string, tipo: string, data: Buffer) =>
    pedir(u, 'post', `/ai/agents/${id}/files`).set('content-type', tipo).set('x-file-name', encodeURIComponent(nombre)).send(data);
  const limpiar = () => prisma.aiAgent.deleteMany({ where: { accountId: duena.accountId } });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.use(cookieParser());
    app.useGlobalPipes(new StandardSchemaValidationPipe());
    await app.init();
    prisma = moduleRef.get(PrismaService);
    gateway = moduleRef.get(AiGatewayService);
    duena = await login('daniel@redzilla.co');
    otra = await login('dueno@sonrisa.co');
    await limpiar();
  });

  afterEach(() => vi.restoreAllMocks());

  afterAll(async () => {
    await limpiar();
    await app.close();
  });

  it('un Word se lee sin gastar IA y uno dañado dice qué hacer', async () => {
    const suyo = ((await pedir(otra, 'get', '/ai/agents').expect(200)).body as { id: string }[])[0].id;
    const leer = vi.spyOn(gateway, 'readFile');
    const word = Buffer.from(zip({ 'word/document.xml': '<w:document><w:body><w:p><w:r><w:t>Corte: $25.000</w:t></w:r></w:p></w:body></w:document>' }));
    expect((await subir(otra, suyo, 'precios.docx', WORD, word).expect(201)).body).toMatchObject({ kind: 'DOCUMENT', status: 'READY' });
    const run = vi.spyOn(gateway, 'run');
    await pedir(otra, 'post', `/ai/agents/${suyo}/preview`).send({ message: '¿Cuánto vale el corte?' }).expect(200);
    expect(run.mock.calls[0][1].system).toContain('Corte: $25.000');
    const roto = await subir(otra, suyo, 'roto.docx', WORD, Buffer.from('PK roto')).expect(201);
    expect(roto.body).toMatchObject({ status: 'FAILED', readError: expect.stringContaining('sin contraseña') });
    expect(leer).not.toHaveBeenCalled();
    await prisma.aiAgentFile.deleteMany({ where: { accountId: otra.accountId, agentId: suyo } });
  });
});
