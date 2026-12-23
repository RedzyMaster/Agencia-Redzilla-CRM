/**
 * X5 · «Entrar» como sesión de soporte acotada, contra la base de pruebas: el operador que entra a la cuenta de un cliente lee todo y no
 * escribe sin permiso; el permiso pide motivo, se anota y es de ese operador y esa cuenta; cada escritura queda anotada; «Salir» cierra
 * la entrada; y nada de esto aparece en la auditoría de la cuenta ni lo hereda otro operador u otra cuenta (regla 7).
 */
import { Test } from '@nestjs/testing';
import { StandardSchemaValidationPipe, type INestApplication } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service.js';

interface Session { token: string; id: string; accountId: string }
const ACCIONES = ['account.entered', 'account.left', 'account.write_granted', 'account.support_write'];
const CORREO_OTRO = 'operador-x5@redzy.app';

describe('Sesión de soporte acotada (X5)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let operador: Session;
  let otroOperador: Session;
  let dueno: Session; // cuenta A
  let otroDueno: Session; // cuenta B
  let nombreDeLaCuenta: string;
  const desde = new Date();

  async function login(email: string): Promise<Session> {
    const res = await request(app.getHttpServer()).post('/api/auth/login').send({ email, password: 'Redzy2026!' }).expect(200);
    const me = await request(app.getHttpServer()).get('/api/auth/me').set('authorization', `Bearer ${res.body.accessToken}`).expect(200);
    return { token: res.body.accessToken as string, id: me.body.id as string, accountId: me.body.accounts.find((a: { porOperador?: boolean }) => !a.porOperador)?.id as string };
  }
  const as = (method: 'get' | 'post' | 'patch', url: string, s: Session, accountId?: string) => {
    const r = request(app.getHttpServer())[method](url).set('authorization', `Bearer ${s.token}`);
    return accountId ? r.set('x-account-id', accountId) : r;
  };
  const anotadas = (accion: string, actorId = operador.id) => prisma.auditLog.findMany({ where: { action: accion, actorId, entityId: dueno.accountId, createdAt: { gte: desde } }, orderBy: { createdAt: 'asc' } });
  const borrarAnotaciones = () => prisma.auditLog.deleteMany({ where: { action: { in: ACCIONES }, actorId: { in: [operador.id, otroOperador.id] } } });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.use(cookieParser());
    app.useGlobalPipes(new StandardSchemaValidationPipe());
    await app.init();
    prisma = moduleRef.get(PrismaService);
    // Un segundo operador, con la misma clave de la semilla, para comprobar que el permiso no se hereda.
    const semilla = await prisma.user.findUniqueOrThrow({ where: { email: 'operador@redzy.app' } });
    await prisma.user.upsert({
      where: { email: CORREO_OTRO },
      update: { isPlatformAdmin: true, passwordHash: semilla.passwordHash },
      create: { email: CORREO_OTRO, name: 'Operador X5', isPlatformAdmin: true, passwordHash: semilla.passwordHash },
    });
    operador = await login('operador@redzy.app');
    otroOperador = await login(CORREO_OTRO);
    dueno = await login('daniel@redzilla.co');
    otroDueno = await login('dueno@sonrisa.co');
    nombreDeLaCuenta = (await prisma.account.findUniqueOrThrow({ where: { id: dueno.accountId }, select: { name: true } })).name;
    await borrarAnotaciones();
  }, 90_000);

  afterAll(async () => {
    await borrarAnotaciones();
    await prisma.account.update({ where: { id: dueno.accountId }, data: { name: nombreDeLaCuenta } });
    await prisma.user.deleteMany({ where: { email: CORREO_OTRO } });
    await app.close();
  });

  it('sin sesión o sin ser del equipo nadie pide permiso, sale ni consulta el estado', async () => {
    for (const ruta of ['permiso-escritura', 'salir']) {
      await request(app.getHttpServer()).post(`/api/admin/accounts/${dueno.accountId}/${ruta}`).send({ motivo: 'Motivo válido' }).expect(401);
      await as('post', `/api/admin/accounts/${dueno.accountId}/${ruta}`, dueno).send({ motivo: 'Motivo válido' }).expect(403);
      await as('post', `/api/admin/accounts/${dueno.accountId}/${ruta}`, otroDueno).send({ motivo: 'Motivo válido' }).expect(403);
    }
    await request(app.getHttpServer()).get(`/api/admin/accounts/${dueno.accountId}/soporte`).expect(401);
    await as('get', `/api/admin/accounts/${dueno.accountId}/soporte`, dueno).expect(403);
  });

  it('sin entrada no hay sesión ni permiso que pedir', async () => {
    const estado = await as('get', `/api/admin/accounts/${dueno.accountId}/soporte`, operador).expect(200);
    expect(estado.body).toEqual({ cuenta: { id: dueno.accountId, name: nombreDeLaCuenta }, vigente: false, venceEl: null, escribeHasta: null });
    await as('post', `/api/admin/accounts/${dueno.accountId}/permiso-escritura`, operador).send({ motivo: 'Corregir el nombre' }).expect(403);
    expect(await anotadas('account.write_granted')).toHaveLength(0);
    await as('get', `/api/admin/accounts/no-existe/soporte`, operador).expect(404);
  });

  it('al entrar, el operador lee pero no escribe: el servidor responde SOPORTE_SOLO_LECTURA y no cambia ni anota nada', async () => {
    await as('post', `/api/admin/accounts/${dueno.accountId}/entrar`, operador).send({ motivo: 'Revisar la conexión de WhatsApp' }).expect(200);
    const estado = await as('get', `/api/admin/accounts/${dueno.accountId}/soporte`, operador).expect(200);
    expect(estado.body).toMatchObject({ vigente: true, escribeHasta: null });
    expect(new Date(estado.body.venceEl).getTime() - Date.now()).toBeGreaterThan(7.9 * 3600_000);

    await as('get', '/api/account', operador, dueno.accountId).expect(200);
    const res = await as('patch', '/api/account', operador, dueno.accountId).send({ name: 'Cambiada por soporte' }).expect(403);
    expect(res.body).toMatchObject({ code: 'SOPORTE_SOLO_LECTURA', message: 'Estás en solo lectura. Pide permiso para escribir.' });
    expect((await prisma.account.findUniqueOrThrow({ where: { id: dueno.accountId } })).name).toBe(nombreDeLaCuenta);
    expect(await anotadas('account.support_write')).toHaveLength(0);
  });

  it('el permiso pide un motivo de verdad', async () => {
    await as('post', `/api/admin/accounts/${dueno.accountId}/permiso-escritura`, operador).send({}).expect(400);
    await as('post', `/api/admin/accounts/${dueno.accountId}/permiso-escritura`, operador).send({ motivo: 'ok' }).expect(400);
    expect(await anotadas('account.write_granted')).toHaveLength(0);
  });

  it('con el permiso escribe durante 30 minutos, y quedan anotados el permiso con su motivo y la escritura con método y ruta', async () => {
    const permiso = await as('post', `/api/admin/accounts/${dueno.accountId}/permiso-escritura`, operador).send({ motivo: 'Corregir el nombre de la empresa' }).expect(200);
    const minutos = (new Date(permiso.body.escribeHasta).getTime() - Date.now()) / 60_000;
    expect(minutos).toBeGreaterThan(29);
    expect(minutos).toBeLessThanOrEqual(30);

    await as('patch', '/api/account', operador, dueno.accountId).send({ name: 'Cambiada por soporte' }).expect(200);
    expect((await prisma.account.findUniqueOrThrow({ where: { id: dueno.accountId } })).name).toBe('Cambiada por soporte');

    const [fila] = await anotadas('account.write_granted');
    expect(fila).toMatchObject({ actorId: operador.id, accountId: null, actorKind: 'PLATFORM', diff: { motivo: 'Corregir el nombre de la empresa' } });
    const escrituras = await anotadas('account.support_write');
    expect(escrituras).toHaveLength(1);
    expect(escrituras[0]).toMatchObject({ actorId: operador.id, accountId: null, actorKind: 'PLATFORM', diff: { metodo: 'PATCH', ruta: '/api/account' } });
    // Leer no se anota como escritura.
    await as('get', '/api/account', operador, dueno.accountId).expect(200);
    expect(await anotadas('account.support_write')).toHaveLength(1);
  });

  it('la auditoría del administrador muestra el permiso y la escritura; la de la cuenta no ve nada del equipo', async () => {
    const permiso = await as('get', `/api/admin/auditoria?cuentaId=${dueno.accountId}&accion=account.write_granted`, operador).expect(200);
    expect(permiso.body.items[0]).toMatchObject({ etiqueta: 'Pidió permiso para escribir en la empresa', motivo: 'Corregir el nombre de la empresa', persona: { id: operador.id }, cuenta: { id: dueno.accountId } });
    const escritura = await as('get', `/api/admin/auditoria?cuentaId=${dueno.accountId}&accion=account.support_write`, operador).expect(200);
    expect(escritura.body.items[0]).toMatchObject({ etiqueta: 'Escribió en la empresa (soporte)', detalle: 'PATCH /api/account', persona: { id: operador.id }, cuenta: { id: dueno.accountId } });
    expect(await prisma.auditLog.count({ where: { accountId: dueno.accountId, action: { in: ACCIONES }, createdAt: { gte: desde } } })).toBe(0);
  });

  it('el permiso es de ese operador y de esa cuenta: otro operador y otra cuenta no lo heredan', async () => {
    // Otro operador: sin entrar no pasa; al entrar queda en solo lectura aunque el primero tenga permiso.
    await as('get', '/api/account', otroOperador, dueno.accountId).expect(403);
    await as('post', `/api/admin/accounts/${dueno.accountId}/entrar`, otroOperador).send({ motivo: 'Segundo operador mirando' }).expect(200);
    const res = await as('patch', '/api/account', otroOperador, dueno.accountId).send({ name: 'No debe pasar' }).expect(403);
    expect(res.body.code).toBe('SOPORTE_SOLO_LECTURA');
    // Otra cuenta: el primer operador ni siquiera entra, y al entrar tampoco escribe.
    await as('get', '/api/account', operador, otroDueno.accountId).expect(403);
    await as('post', `/api/admin/accounts/${otroDueno.accountId}/entrar`, operador).send({ motivo: 'Mirar la otra cuenta' }).expect(200);
    expect((await as('patch', '/api/account', operador, otroDueno.accountId).send({ name: 'No debe pasar' }).expect(403)).body.code).toBe('SOPORTE_SOLO_LECTURA');
    expect((await prisma.account.findUniqueOrThrow({ where: { id: dueno.accountId } })).name).toBe('Cambiada por soporte');
  });

  it('pasados los 30 minutos el permiso caduca y vuelve a solo lectura', async () => {
    await prisma.auditLog.updateMany({ where: { action: 'account.write_granted', actorId: operador.id, entityId: dueno.accountId }, data: { createdAt: new Date(Date.now() - 31 * 60_000) } });
    // La entrada tiene que ser anterior al permiso para que siga siendo «su» permiso.
    await prisma.auditLog.updateMany({ where: { action: 'account.entered', actorId: operador.id, entityId: dueno.accountId }, data: { createdAt: new Date(Date.now() - 40 * 60_000) } });
    expect((await as('get', `/api/admin/accounts/${dueno.accountId}/soporte`, operador).expect(200)).body).toMatchObject({ vigente: true, escribeHasta: null });
    expect((await as('patch', '/api/account', operador, dueno.accountId).send({ name: 'Tarde' }).expect(403)).body.code).toBe('SOPORTE_SOLO_LECTURA');
    await as('get', '/api/account', operador, dueno.accountId).expect(200);
  });

  it('una entrada nueva no hereda el permiso de la anterior', async () => {
    await as('post', `/api/admin/accounts/${dueno.accountId}/permiso-escritura`, operador).send({ motivo: 'Permiso de la entrada vieja' }).expect(200);
    await as('post', `/api/admin/accounts/${dueno.accountId}/entrar`, operador).send({ motivo: 'Entrada nueva' }).expect(200);
    expect((await as('get', `/api/admin/accounts/${dueno.accountId}/soporte`, operador).expect(200)).body).toMatchObject({ vigente: true, escribeHasta: null });
    expect((await as('patch', '/api/account', operador, dueno.accountId).send({ name: 'Heredado' }).expect(403)).body.code).toBe('SOPORTE_SOLO_LECTURA');
  });

  it('«Salir» cierra la entrada: queda anotado, ya no lee, y el permiso que tenía tampoco vale', async () => {
    await as('post', `/api/admin/accounts/${dueno.accountId}/permiso-escritura`, operador).send({ motivo: 'Permiso antes de salir' }).expect(200);
    await as('post', `/api/admin/accounts/${dueno.accountId}/salir`, operador).expect(200);
    expect(await anotadas('account.left')).toHaveLength(1);
    expect((await as('get', `/api/admin/accounts/${dueno.accountId}/soporte`, operador).expect(200)).body).toMatchObject({ vigente: false, venceEl: null, escribeHasta: null });
    expect((await as('get', '/api/account', operador, dueno.accountId).expect(403)).body.code).toBe('ENTRADA_SIN_MOTIVO');
    expect((await as('patch', '/api/account', operador, dueno.accountId).send({ name: 'Después de salir' }).expect(403)).body.code).toBe('ENTRADA_SIN_MOTIVO');
    // Salir dos veces no anota dos salidas, y el otro operador sigue con su propia entrada.
    await as('post', `/api/admin/accounts/${dueno.accountId}/salir`, operador).expect(200);
    expect(await anotadas('account.left')).toHaveLength(1);
    await as('get', '/api/account', otroOperador, dueno.accountId).expect(200);
  });

  it('la entrada caduca a las 8 horas', async () => {
    // Parte limpia: sin la salida de la prueba anterior, que por sí sola ya cerraría la entrada y escondería un fallo de la vigencia.
    await borrarAnotaciones();
    await as('post', `/api/admin/accounts/${dueno.accountId}/entrar`, operador).send({ motivo: 'Entrada que va a caducar' }).expect(200);
    await as('get', '/api/account', operador, dueno.accountId).expect(200);
    await prisma.auditLog.updateMany({ where: { action: 'account.entered', actorId: operador.id, entityId: dueno.accountId }, data: { createdAt: new Date(Date.now() - 8 * 3600_000 - 60_000) } });
    expect((await as('get', '/api/account', operador, dueno.accountId).expect(403)).body.code).toBe('ENTRADA_SIN_MOTIVO');
    // Un minuto antes de las 8 horas todavía vale: lo que cierra es la vigencia, no otra cosa.
    await prisma.auditLog.updateMany({ where: { action: 'account.entered', actorId: operador.id, entityId: dueno.accountId }, data: { createdAt: new Date(Date.now() - 8 * 3600_000 + 60_000) } });
    await as('get', '/api/account', operador, dueno.accountId).expect(200);
  });

  it('el dueño y su equipo siguen escribiendo en su cuenta como siempre, sin anotaciones de soporte', async () => {
    await as('patch', '/api/account', dueno, dueno.accountId).send({ name: nombreDeLaCuenta }).expect(200);
    expect(await prisma.auditLog.count({ where: { action: 'account.support_write', actorId: dueno.id } })).toBe(0);
  });
});
