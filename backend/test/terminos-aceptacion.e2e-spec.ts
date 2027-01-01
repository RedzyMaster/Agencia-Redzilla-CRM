/**
 * S8 · Nadie crea su acceso sin aceptar los términos, y queda guardado quién, cuándo y qué versión.
 * Cubre el registro por correo y la invitación; Google y Facebook se prueban en sus propios archivos.
 */
import { sinCodigoDeInvitacion } from './sin-codigo.js';
import { Test } from '@nestjs/testing';
import { StandardSchemaValidationPipe } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { InMemoryMailTransport, MailTransport } from '@nestjs/mail';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service.js';
import { CryptoService } from '../src/infrastructure/crypto/crypto.service.js';
import { VERSION_TERMINOS } from '../src/modules/legal/version.js';

const CLAVE = 'ClaveSegura-2026';
const marca = `s8-${Date.now().toString(36)}`;
const correoDe = (nombre: string) => `${marca}-${nombre}@terminos.test`;

describe('Aceptación de términos (S8)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let crypto: CryptoService;
  const buzon = new InMemoryMailTransport();
  let ip = 0;

  const post = (ruta: string, cuerpo: object) => request(app.getHttpServer()).post(`/api${ruta}`).set('x-forwarded-for', `10.8.0.${(ip++ % 250) + 1}`).send(cuerpo);
  const registrar = (email: string, extra: object = { termsVersion: VERSION_TERMINOS }) => post('/auth/register', { businessName: 'Tienda', email, ...extra });
  const codigoDe = async (email: string) => {
    await vi.waitFor(() => expect(buzon.filter({ to: email }).length).toBeGreaterThan(0), { timeout: 5000 });
    return /Tu código: (\d{6})/.exec(buzon.filter({ to: email }).at(-1)!.text ?? '')![1]!;
  };
  /** Registra y devuelve lo que hace falta para verificar. */
  const pedirCuenta = async (email: string) => {
    const res = await registrar(email).expect(202);
    return { token: res.body.registro as string, codigo: await codigoDe(email) };
  };
  const aceptaciones = (email: string) => prisma.termsAcceptance.findMany({ where: { user: { email } } });
  async function invitacion(email: string, role: 'OWNER' | 'ADVISOR') {
    const agency = await prisma.agency.findFirstOrThrow();
    const account = await prisma.account.create({ data: { agencyId: agency.id, name: marca, slug: `${marca}-${role}-${ip++}`.toLowerCase() } });
    const token = crypto.randomToken();
    await prisma.invitation.create({ data: { accountId: account.id, email, role, tokenHash: crypto.sha256(token), invitedById: 'prueba', expiresAt: new Date(Date.now() + 3_600_000) } });
    return { token, accountId: account.id };
  }
  const aceptar = (token: string, extra: object = {}) => post('/auth/invitations/accept', { token, name: 'Persona', codigo: '000000', ...extra });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).overrideProvider(MailTransport).useValue(buzon).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    app.set('trust proxy', 1);
    app.setGlobalPrefix('api');
    app.use(cookieParser());
    app.useGlobalPipes(new StandardSchemaValidationPipe());
    await app.init();
    sinCodigoDeInvitacion(app);
    prisma = moduleRef.get(PrismaService);
    crypto = moduleRef.get(CryptoService);
  });

  afterAll(async () => {
    const usuarios = await prisma.user.findMany({ where: { email: { startsWith: marca } }, select: { memberships: { select: { accountId: true } } } });
    const cuentas = [...usuarios.flatMap((u) => u.memberships.map((m) => m.accountId)), ...(await prisma.account.findMany({ where: { name: marca }, select: { id: true } })).map((a) => a.id)];
    await prisma.invitation.deleteMany({ where: { accountId: { in: cuentas } } });
    await prisma.aiAgentConfig.deleteMany({ where: { accountId: { in: cuentas } } });
    await prisma.stage.deleteMany({ where: { accountId: { in: cuentas } } });
    await prisma.account.deleteMany({ where: { id: { in: cuentas } } }).catch(() => undefined);
    await prisma.user.deleteMany({ where: { email: { startsWith: marca } } }).catch(() => undefined);
    await prisma.pendingSignup.deleteMany({ where: { email: { startsWith: marca } } });
    await app.close();
  });

  it.each([
    ['sin el campo', {}],
    ['con una versión vieja', { termsVersion: '2020-01-01' }],
    ['con un simple «sí»', { termsVersion: true }],
  ])('no se puede registrar %s', async (_caso, extra) => {
    const email = correoDe(`rechazo-${ip}`);
    const res = await registrar(email, extra).expect(400);
    expect(JSON.stringify(res.body)).toContain('aceptar los términos');
    expect(await prisma.pendingSignup.count({ where: { email } })).toBe(0);
    expect(buzon.filter({ to: email })).toHaveLength(0);
  });

  it('al verificar el correo queda quién aceptó, cuándo, qué versión y por qué camino', async () => {
    const email = correoDe('correo');
    const antes = Date.now();
    const res = await post('/auth/register/verify', await pedirCuenta(email)).expect(200);
    const filas = await aceptaciones(email);
    expect(filas).toHaveLength(1);
    expect(filas[0]).toMatchObject({ accountId: res.body.user.accounts[0].id, userId: res.body.user.id, version: VERSION_TERMINOS, via: 'correo' });
    // La hora es la de cuando marcó la casilla, no la de cuando abrió el correo.
    expect(filas[0]!.acceptedAt.getTime()).toBeGreaterThanOrEqual(antes - 1000);
  });

  it('un registro pendiente sin aceptación (de antes de este cambio) ya no crea la cuenta', async () => {
    const email = correoDe('viejo');
    const pedido = await pedirCuenta(email);
    await prisma.pendingSignup.updateMany({ where: { email }, data: { termsVersion: null, termsAcceptedAt: null } });
    await post('/auth/register/verify', pedido).expect(400);
    expect(await prisma.user.count({ where: { email } })).toBe(0);
  });

  it('el dueño invitado no entra sin aceptar, y al aceptar queda guardado', async () => {
    const email = correoDe('dueno');
    const { token, accountId } = await invitacion(email, 'OWNER');
    expect((await post('/auth/invitations/preview', { token }).expect(200)).body).toMatchObject({ pideTerminos: true });
    await aceptar(token).expect(400);
    await aceptar(token, { termsVersion: '2020-01-01' }).expect(400);
    expect(await prisma.user.count({ where: { email } })).toBe(0);
    await aceptar(token, { termsVersion: VERSION_TERMINOS }).expect(200);
    expect(await aceptaciones(email)).toMatchObject([{ accountId, version: VERSION_TERMINOS, via: 'invitacion' }]);
  });

  it('el asesor invitado entra sin casilla y no se le guarda aceptación', async () => {
    const email = correoDe('asesor');
    const { token } = await invitacion(email, 'ADVISOR');
    expect((await post('/auth/invitations/preview', { token }).expect(200)).body).toMatchObject({ pideTerminos: false });
    await aceptar(token).expect(200);
    expect(await aceptaciones(email)).toHaveLength(0);
  });

  it('la vista previa de una invitación que no existe no dice nada', async () => {
    await post('/auth/invitations/preview', { token: 'inventado-inventado-inventado' }).expect(400);
  });
});
