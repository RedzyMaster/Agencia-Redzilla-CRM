/** El agente aprende de un sitio web: por HTTP y contra la base, con las descargas simuladas. */
import { Test } from '@nestjs/testing';
import { StandardSchemaValidationPipe, type INestApplication } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service.js';
import { AiGatewayService } from '../src/modules/ai/ai-gateway.service.js';
import { DescargaDePaginas, PaginaIlegible } from '../src/modules/ai/web-site.js';


describe('El agente aprende de un sitio web (HTTP)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let gateway: AiGatewayService;
  const paginas = new Map<string, string>();
  const descarga = {
    traer: async (url: URL) => {
      const html = paginas.get(url.toString());
      if (!html) throw new PaginaIlegible('Esa página no existe');
      return { url: url.toString(), html };
    },
  };
  type Sesion = { token: string; accountId: string };
  let duena: Sesion, otra: Sesion;

  const login = async (email: string): Promise<Sesion> => {
    const res = await request(app.getHttpServer()).post('/api/auth/login').send({ email, password: 'Redzy2026!' }).expect(200);
    return { token: res.body.accessToken as string, accountId: res.body.user.accounts[0].id as string };
  };
  const pedir = (u: Sesion, metodo: 'get' | 'post' | 'delete', ruta: string) =>
    request(app.getHttpServer())[metodo](`/api${ruta}`).set({ authorization: `Bearer ${u.token}`, 'x-account-id': u.accountId });
  const limpiar = () => prisma.aiAgent.deleteMany({ where: { accountId: duena.accountId } });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).overrideProvider(DescargaDePaginas).useValue(descarga).compile();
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

  const agente = async (u: Sesion) => ((await pedir(u, 'get', '/ai/agents').expect(200)).body as { id: string }[])[0].id;
  type Fila = { id: string; status: string; readError: string | null; web: { paginas: { url: string; estado: string }[] } };
  const leido = async (u: Sesion, id: string, sitioId: string): Promise<Fila> => {
    for (let i = 0; i < 100; i++) {
      const fila = ((await pedir(u, 'get', `/ai/agents/${id}/files`).expect(200)).body as Fila[]).find((f) => f.id === sitioId)!;
      if (fila.status !== 'READING') return fila;
      await new Promise((r) => setTimeout(r, 50));
    }
    throw new Error('no terminó de leer');
  };

  it('aprende el sitio, el agente lo sabe, releer con la página caída no lo borra y nadie más lo toca', async () => {
    const suyo = await agente(otra);
    const sitio = (u: Sesion, id: string, urls: string[]) => pedir(u, 'post', `/ai/agents/${id}/files/website`).send({ urls, todo: true });
    for (const mala of ['http://127.0.0.1', 'http://169.254.169.254/latest', 'http://[::ffff:127.0.0.1]', 'http://metadata.google.internal', 'ftp://a.co']) {
      await sitio(otra, suyo, [mala]).expect(400);
    }
    paginas.set('https://mitienda.co/', '<title>Mi tienda</title><p>Corte: $25.000</p><a href="/horario">h</a>');
    paginas.set('https://mitienda.co/horario', '<p>Lunes a sábado de 9 a 7</p>');
    const creado = await sitio(otra, suyo, ['mitienda.co']).expect(201);
    expect(creado.body).toMatchObject({ kind: 'WEB', name: 'mitienda.co', status: 'READING' });
    const fila = await leido(otra, suyo, creado.body.id as string);
    expect(fila).toMatchObject({ status: 'READY', readError: null });
    expect(fila.web.paginas.map((p) => p.estado)).toEqual(['READY', 'READY']);
    const run = vi.spyOn(gateway, 'run');
    await pedir(otra, 'post', `/ai/agents/${suyo}/preview`).send({ message: '¿Horario?' }).expect(200);
    expect(run.mock.calls[0][1].system).toContain('Lunes a sábado de 9 a 7');

    paginas.clear();
    await pedir(otra, 'post', `/ai/agents/${suyo}/files/${fila.id}/retry`).expect(200);
    const despues = await leido(otra, suyo, creado.body.id as string);
    expect(despues).toMatchObject({ status: 'READY', readError: expect.stringContaining('sigue con lo de antes') });
    expect((await prisma.aiAgentFile.findFirstOrThrow({ where: { id: fila.id, accountId: otra.accountId } })).readText).toContain('Lunes a sábado');

    // «Solo estas páginas»: la enlazada no entra, ni al guardar ni al volver a leer.
    paginas.set('https://mitienda.co/precios', '<p>Barba: 15.000</p><a href="/secreto">s</a>');
    paginas.set('https://mitienda.co/secreto', '<p>No aprender</p>');
    const solo = await pedir(otra, 'post', `/ai/agents/${suyo}/files/website`).send({ urls: ['mitienda.co/precios'], todo: false }).expect(201);
    for (let vuelta = 0; vuelta < 2; vuelta++) {
      expect((await leido(otra, suyo, solo.body.id as string)).web.paginas).toHaveLength(1);
      const { readText } = await prisma.aiAgentFile.findFirstOrThrow({ where: { id: solo.body.id as string, accountId: otra.accountId } });
      expect(readText).toContain('Barba');
      expect(readText).not.toContain('No aprender');
      if (!vuelta) await pedir(otra, 'post', `/ai/agents/${suyo}/files/${solo.body.id}/retry`).expect(200);
    }
    await pedir(otra, 'delete', `/ai/agents/${suyo}/files/${solo.body.id}`).expect(200);

    await sitio(duena, suyo, ['mitienda.co']).expect(404);
    await pedir(duena, 'post', `/ai/agents/${suyo}/files/${fila.id}/retry`).expect(404);
    await pedir(otra, 'delete', `/ai/agents/${suyo}/files/${fila.id}`).expect(200);
    expect(await prisma.aiAgentFile.count({ where: { accountId: otra.accountId, id: fila.id } })).toBe(0);
  });
});
