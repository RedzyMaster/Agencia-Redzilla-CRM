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
import { MediaStorageService } from '../src/modules/inbox/media-storage.service.js';

const PDF = Buffer.from('%PDF-1.4\n1 0 obj << /Type /Page >> endobj\n%%EOF');

describe('Archivos del agente (HTTP)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let gateway: AiGatewayService;
  let disco: MediaStorageService;
  type Sesion = { token: string; accountId: string };
  let duena: Sesion, gerente: Sesion, asesor: Sesion, observador: Sesion, otra: Sesion;
  let agente = '';

  const login = async (email: string): Promise<Sesion> => {
    const res = await request(app.getHttpServer()).post('/api/auth/login').send({ email, password: 'Redzy2026!' }).expect(200);
    return { token: res.body.accessToken as string, accountId: res.body.user.accounts[0].id as string };
  };
  const pedir = (u: Sesion, metodo: 'get' | 'post' | 'delete', ruta: string) =>
    request(app.getHttpServer())[metodo](`/api${ruta}`).set({ authorization: `Bearer ${u.token}`, 'x-account-id': u.accountId });
  const subir = (u: Sesion, id: string, nombre: string, tipo: string, data: Buffer) =>
    pedir(u, 'post', `/ai/agents/${id}/files`).set('content-type', tipo).set('x-file-name', encodeURIComponent(nombre)).send(data);
  const archivos = async (id: string) => (await pedir(duena, 'get', `/ai/agents/${id}/files`).expect(200)).body as { id: string; name: string; status: string }[];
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
    disco = moduleRef.get(MediaStorageService, { strict: false });
    duena = await login('daniel@redzilla.co');
    gerente = await login('gerente@redzilla.co');
    asesor = await login('asesor1@redzilla.co');
    observador = await login('observador@redzilla.co');
    otra = await login('dueno@sonrisa.co');
    await limpiar();
    agente = ((await pedir(duena, 'get', '/ai/agents').expect(200)).body as { id: string }[])[0].id;
  });

  afterEach(() => vi.restoreAllMocks());

  afterAll(async () => {
    await limpiar();
    await app.close();
  });

  it('un texto se lee tal cual, cuenta para el agente y se le dice a la IA al probarlo', async () => {
    const { body } = await subir(duena, agente, 'horarios.txt', 'text/plain', Buffer.from('Abrimos de lunes a sábado')).expect(201);
    expect(body).toMatchObject({ name: 'horarios.txt', kind: 'TEXT', status: 'READY' });
    expect(body).not.toHaveProperty('storageRef');
    expect(((await pedir(duena, 'get', `/ai/agents/${agente}`).expect(200)).body as { readFiles: number }).readFiles).toBe(1);
    const run = vi.spyOn(gateway, 'run');
    await pedir(duena, 'post', `/ai/agents/${agente}/preview`).send({ message: '¿Cuándo abren?' }).expect(200);
    expect(run.mock.calls[0][1].system).toContain('Abrimos de lunes a sábado');
  });

  it('un PDF que no se pudo leer dice por qué, se reintenta, y al quitarlo se va del disco', async () => {
    const lector = vi.spyOn(gateway, 'readFile').mockRejectedValueOnce(new Error('sin cupo'));
    const { body } = await subir(duena, agente, 'precios.pdf', 'application/pdf', PDF).expect(201);
    expect(body).toMatchObject({ status: 'FAILED', readError: 'El lector no está disponible ahora' });
    // El que falló no cuenta como «qué debe saber»: solo el texto leído de antes.
    expect(((await pedir(duena, 'get', `/ai/agents/${agente}`).expect(200)).body as { readFiles: number }).readFiles).toBe(1);
    lector.mockResolvedValue('Corte: 30.000');
    const otraVez = await pedir(duena, 'post', `/ai/agents/${agente}/files/${body.id}/retry`).expect(200);
    expect(otraVez.body).toMatchObject({ status: 'READY', readError: null });
    expect(lector.mock.calls.at(-1)![1]).toMatchObject({ kind: 'document', completo: true });
    const fila = await prisma.aiAgentFile.findUniqueOrThrow({ where: { id: body.id as string } });
    await pedir(duena, 'delete', `/ai/agents/${agente}/files/${body.id}`).expect(200);
    await expect(disco.read(duena.accountId, fila.storageRef)).rejects.toThrow();
  });

  it('no admite lo que no sabe leer ni lo que miente sobre su tipo', async () => {
    await subir(duena, agente, 'a.zip', 'application/zip', Buffer.from('PK')).expect(400);
    await subir(duena, agente, 'a.pdf', 'application/pdf', Buffer.from('no soy un pdf')).expect(400);
  });

  it('otra empresa no ve, sube, reintenta ni quita; la gerencia solo ve; asesor y observador nada', async () => {
    const [archivo] = await archivos(agente);
    await pedir(otra, 'get', `/ai/agents/${agente}/files`).expect(404);
    await subir(otra, agente, 'x.txt', 'text/plain', Buffer.from('hola')).expect(404);
    await pedir(otra, 'post', `/ai/agents/${agente}/files/${archivo.id}/retry`).expect(404);
    await pedir(otra, 'delete', `/ai/agents/${agente}/files/${archivo.id}`).expect(404);
    await pedir(gerente, 'get', `/ai/agents/${agente}/files`).expect(200);
    await subir(gerente, agente, 'x.txt', 'text/plain', Buffer.from('hola')).expect(403);
    await pedir(gerente, 'delete', `/ai/agents/${agente}/files/${archivo.id}`).expect(403);
    await pedir(gerente, 'post', `/ai/agents/${agente}/files/${archivo.id}/retry`).expect(403);
    for (const u of [asesor, observador]) {
      await pedir(u, 'get', `/ai/agents/${agente}/files`).expect(403);
      await subir(u, agente, 'x.txt', 'text/plain', Buffer.from('hola')).expect(403);
      await pedir(u, 'post', `/ai/agents/${agente}/files/${archivo.id}/retry`).expect(403);
      await pedir(u, 'delete', `/ai/agents/${agente}/files/${archivo.id}`).expect(403);
    }
    expect(await archivos(agente)).toHaveLength(1);
  });

  it('la copia sabe lo mismo y borrar una no le quita el archivo a la otra', async () => {
    const copia = (await pedir(duena, 'post', `/ai/agents/${agente}/duplicate`).expect(201)).body as { id: string; readFiles: number };
    expect(copia.readFiles).toBe(1);
    const fila = await prisma.aiAgentFile.findFirstOrThrow({ where: { agentId: copia.id } });
    await pedir(duena, 'delete', `/ai/agents/${copia.id}`).expect(200);
    await expect(disco.read(duena.accountId, fila.storageRef)).resolves.toBeTruthy();
    expect(await archivos(agente)).toHaveLength(1);
  });

  it('cada agente sabe lo suyo; al quitar un archivo deja de decirse, y al borrar el agente se va del disco', async () => {
    const otro = ((await pedir(duena, 'post', '/ai/agents').send({ name: 'Soporte' }).expect(201)).body as { id: string }).id;
    // Una foto de más de 5 MB: el tope de WhatsApp no aplica a lo que se aprende.
    vi.spyOn(gateway, 'readFile').mockResolvedValue('Una lista');
    const foto = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(6 * 1024 * 1024)]);
    expect((await subir(duena, otro, 'foto.png', 'image/png', foto).expect(201)).body).toMatchObject({ status: 'READY' });
    const { body } = await subir(duena, otro, 'secreto.txt', 'text/plain', Buffer.from('La clave del local es azul')).expect(201);
    const run = vi.spyOn(gateway, 'run');
    const loQueRecibe = async (id: string) => {
      await pedir(duena, 'post', `/ai/agents/${id}/preview`).send({ message: 'hola' }).expect(200);
      return run.mock.calls.at(-1)![1].system;
    };
    expect(await loQueRecibe(otro)).toContain('La clave del local es azul');
    expect(await loQueRecibe(agente)).not.toContain('La clave del local es azul');
    await pedir(duena, 'delete', `/ai/agents/${otro}/files/${body.id}`).expect(200);
    expect(await loQueRecibe(otro)).not.toContain('La clave del local es azul');
    const fila = await prisma.aiAgentFile.findFirstOrThrow({ where: { agentId: otro } });
    await pedir(duena, 'delete', `/ai/agents/${otro}`).expect(200);
    await expect(disco.read(duena.accountId, fila.storageRef)).rejects.toThrow();
  });

  it('hasta 10 por agente', async () => {
    for (let n = (await archivos(agente)).length; n < 10; n++) await subir(duena, agente, `n${n}.txt`, 'text/plain', Buffer.from(`dato ${n}`)).expect(201);
    await subir(duena, agente, 'once.txt', 'text/plain', Buffer.from('de más')).expect(400);
  });
});
