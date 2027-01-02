/**
 * Unirse a un equipo con Google o Facebook desde la invitación. Los dos se reemplazan por falsos: nada sale a Internet.
 * Lo central: el enlace lo conoce también quien invita, así que solo entra quien demuestra que el correo invitado es suyo.
 */
import { createHash } from 'node:crypto';
import { Test } from '@nestjs/testing';
import { StandardSchemaValidationPipe } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { InMemoryMailTransport, MailTransport } from '@nestjs/mail';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service.js';
import { VERSION_TERMINOS } from '../src/modules/legal/version.js';
import { env } from '../src/config/env.js';
import { GoogleOAuthClient } from '../src/modules/google-auth/google-oauth.client.js';
import { GOOGLE_ISSUERS } from '../src/modules/google-auth/google-claims.js';
import { FacebookOAuthClient } from '../src/modules/facebook-auth/facebook-oauth.client.js';

const marca = `inv-${Date.now().toString(36)}`;
const correoDe = (n: string) => `${marca}-${n}@invitacion-social.test`;

class GoogleFalso {
  readonly clientId = 'cliente-de-prueba';
  readonly issuers = GOOGLE_ISSUERS;
  readonly identidades = new Map<string, Record<string, unknown>>();
  isConfigured() { return true; }
  authorizationUrl(p: { state: string; nonce: string; challenge: string }) { return `https://google.test/auth?${new URLSearchParams(p)}`; }
  async exchange(code: string) { return this.identidades.get(code) ?? null; }
}
class FacebookFalso {
  readonly perfiles = new Map<string, Record<string, unknown>>();
  isConfigured() { return true; }
  authorizationUrl(p: { state: string }) { return `https://facebook.test/oauth?${new URLSearchParams(p)}`; }
  async fetchProfile(code: string) { return this.perfiles.get(code) ?? null; }
  async fetchPhoto() { return 'data:image/jpeg;base64,/9j/Zm90bw=='; }
}

describe('Invitación con Google o Facebook', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let accountId: string;
  let duenoId: string;
  const google = new GoogleFalso();
  const facebook = new FacebookFalso();
  const buzon = new InMemoryMailTransport();
  let ip = 0;
  let n = 0;
  let idFb = Date.now() * 100;

  const desde = () => `10.11.${Math.floor(ip / 250)}.${(ip++ % 250) + 1}`;
  const get = (ruta: string) => request(app.getHttpServer()).get(`/api${ruta}`).set('x-forwarded-for', desde());
  const post = (ruta: string, cuerpo: object) => request(app.getHttpServer()).post(`/api${ruta}`).set('x-forwarded-for', desde()).send(cuerpo);
  const cookies = (res: request.Response) => (res.headers['set-cookie'] as unknown as string[] | undefined) ?? [];
  const cookieDe = (res: request.Response, nombre: string) => cookies(res).find((c) => c.startsWith(`${nombre}=`));

  async function invitar(nombre: string, extra: { role?: 'ADVISOR' | 'OWNER'; vencida?: boolean } = {}) {
    const token = `tok-${marca}-${nombre}`;
    const email = correoDe(nombre);
    await prisma.invitation.create({
      data: { accountId, email, role: extra.role ?? 'ADVISOR', invitedById: duenoId, tokenHash: createHash('sha256').update(token).digest('hex'), expiresAt: new Date(Date.now() + (extra.vencida ? -1000 : 3_600_000)) },
    });
    return { token, email };
  }

  const inicioDe = async (proveedor: 'google' | 'facebook', consulta: string) => {
    const res = await get(`/auth/${proveedor}/start?${consulta}`).expect(302);
    return { res, url: new URL(res.headers.location!), cookie: cookieDe(res, `redzy_${proveedor}`)?.split(';')[0] };
  };
  async function conGoogle(token: string, identidad: Record<string, unknown>, extra = '') {
    const { url, cookie } = await inicioDe('google', `from=invitacion&invitacion=${token}${extra}`);
    const code = `g-${n++}`;
    google.identidades.set(code, { iss: 'https://accounts.google.com', aud: google.clientId, exp: Date.now() / 1000 + 600, nonce: url.searchParams.get('nonce'), email_verified: true, ...identidad });
    return get(`/auth/google/callback?${new URLSearchParams({ code, state: url.searchParams.get('state')! })}`).set('cookie', cookie!);
  }
  async function conFacebook(token: string, perfil: Record<string, unknown>, extra = '') {
    const { url, cookie } = await inicioDe('facebook', `from=invitacion&invitacion=${token}${extra}`);
    const code = `f-${n++}`;
    facebook.perfiles.set(code, perfil);
    return get(`/auth/facebook/callback?${new URLSearchParams({ code, state: url.searchParams.get('state')! })}`).set('cookie', cookie!);
  }
  const persona = (nombre: string, email = correoDe(nombre)) => ({ sub: `sub-${marca}-${nombre}`, email, name: `Persona ${nombre}` });
  const miembro = (email: string) => prisma.membership.findFirst({ where: { accountId, user: { email } }, select: { role: true, isActive: true } });
  const destino = (ruta: string) => `${env().APP_URL.replace(/\/$/, '')}${ruta}`;
  const ultimoCodigo = async (email: string) => {
    await vi.waitFor(() => expect(buzon.filter({ to: email }).length).toBeGreaterThanOrEqual(1), { timeout: 5000 });
    return /\b(\d{6})\b/.exec(buzon.filter({ to: email }).at(-1)!.text ?? '')![1]!;
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(MailTransport).useValue(buzon)
      .overrideProvider(GoogleOAuthClient).useValue(google)
      .overrideProvider(FacebookOAuthClient).useValue(facebook)
      .compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    app.set('trust proxy', 1);
    app.setGlobalPrefix('api');
    app.use(cookieParser());
    app.useGlobalPipes(new StandardSchemaValidationPipe());
    await app.init();
    prisma = moduleRef.get(PrismaService);
    const cuenta = await prisma.account.create({ data: { name: marca, slug: marca, agencyId: (await prisma.agency.findFirstOrThrow()).id } });
    accountId = cuenta.id;
    duenoId = (await prisma.user.create({ data: { email: correoDe('dueno'), name: 'Dueño' } })).id;
    await prisma.membership.create({ data: { accountId, userId: duenoId, role: 'OWNER' } });
  });

  afterAll(async () => {
    // Sin cuenta creada, un filtro con `undefined` borraría TODAS las cuentas de la base.
    if (!accountId) return app?.close();
    await prisma.invitation.deleteMany({ where: { accountId } });
    await prisma.account.deleteMany({ where: { id: accountId } }).catch(() => undefined);
    await prisma.user.deleteMany({ where: { email: { startsWith: marca } } }).catch(() => undefined);
    await prisma.pendingFacebookSignup.deleteMany({ where: { facebookEmail: { startsWith: marca } } });
    await app.close();
  });

  it('Google con el correo invitado: queda en el equipo, con sesión y sin código', async () => {
    const { token, email } = await invitar('g-ok');
    const res = await conGoogle(token, persona('g-ok'));
    expect(res.headers.location).toBe(destino('/ingreso/google'));
    expect(cookies(res).some((c) => c.startsWith('redzy_refresh') || /HttpOnly/i.test(c))).toBe(true);
    expect(await miembro(email)).toMatchObject({ role: 'ADVISOR', isActive: true });
    expect(await prisma.authIdentity.count({ where: { provider: 'google', user: { email } } })).toBe(1);
  });

  it('Google con OTRO correo: no entra, no se crea nada y la invitación sigue viva', async () => {
    const { token, email } = await invitar('g-otro');
    const res = await conGoogle(token, persona('g-intruso'));
    expect(res.headers.location).toBe(destino(`/invitacion/${token}?google=otro-correo`));
    expect(await prisma.user.count({ where: { email: { in: [email, correoDe('g-intruso')] } } })).toBe(0);
    expect(await prisma.invitation.count({ where: { accountId, email, acceptedAt: null } })).toBe(1);
  });

  it('Google sin correo verificado no entra', async () => {
    const { token, email } = await invitar('g-sinver');
    const res = await conGoogle(token, { ...persona('g-sinver'), email_verified: false });
    expect(res.headers.location).toBe(destino(`/invitacion/${token}?google=correo-sin-verificar`));
    expect(await miembro(email)).toBeNull();
  });

  it('una invitación vencida no se acepta', async () => {
    const { token, email } = await invitar('g-vencida', { vencida: true });
    const res = await conGoogle(token, persona('g-vencida'));
    expect(res.headers.location).toBe(destino(`/invitacion/${token}?google=invitacion`));
    expect(await miembro(email)).toBeNull();
  });

  it('la invitación de propietario exige haber aceptado los términos vigentes', async () => {
    const { token, email } = await invitar('g-owner', { role: 'OWNER' });
    const sin = await conGoogle(token, persona('g-owner'));
    expect(sin.headers.location).toBe(destino(`/invitacion/${token}?google=terminos`));
    expect(await miembro(email)).toBeNull();
    const con = await conGoogle(token, persona('g-owner'), `&terminos=${VERSION_TERMINOS}`);
    expect(con.headers.location).toBe(destino('/ingreso/google'));
    expect(await miembro(email)).toMatchObject({ role: 'OWNER' });
  });

  it('un token con forma rara no viaja a la cookie ni a la dirección de vuelta', async () => {
    const res = await get(`/auth/google/start?from=invitacion&invitacion=${encodeURIComponent('../../x.y?z=1')}`);
    expect(res.status).toBe(400);
  });

  it('Facebook por primera vez NO entra solo con Facebook: vuelve a la invitación a pedir el código', async () => {
    const { token, email } = await invitar('f-nueva');
    const res = await conFacebook(token, { id: String(idFb++), name: 'Persona F', email });
    const vuelta = new URL(res.headers.location!);
    expect(vuelta.pathname).toBe(`/invitacion/${token}`);
    const facebookToken = vuelta.hash.slice(1);
    expect(facebookToken.length).toBeGreaterThan(20);
    expect(await miembro(email)).toBeNull();

    await post('/auth/invitations/accept', { token, name: 'Persona F', facebook: facebookToken }).expect(400);
    await post('/auth/invitations/codigo', { token }).expect(202);
    await post('/auth/invitations/accept', { token, name: 'Persona F', facebook: facebookToken, codigo: await ultimoCodigo(email) }).expect(200);
    expect(await miembro(email)).toMatchObject({ role: 'ADVISOR' });
    expect(await prisma.authIdentity.count({ where: { provider: 'facebook', user: { email } } })).toBe(1);
  });

  it('quien ya entró antes con Facebook se une sin escribir nada, pero solo si es el correo invitado', async () => {
    const idPropio = String(idFb++);
    const email = correoDe('f-conocida');
    const user = await prisma.user.create({ data: { email, name: 'Conocida' } });
    await prisma.authIdentity.create({ data: { userId: user.id, provider: 'facebook', subject: idPropio, email } });

    const ajena = await invitar('f-ajena');
    const mal = await conFacebook(ajena.token, { id: idPropio, name: 'Conocida', email: ajena.email });
    expect(mal.headers.location).toBe(destino(`/invitacion/${ajena.token}?facebook=otro-correo`));
    expect(await miembro(ajena.email)).toBeNull();

    const propia = await invitar('f-conocida');
    const bien = await conFacebook(propia.token, { id: idPropio, name: 'Conocida', email });
    expect(bien.headers.location).toBe(destino('/ingreso/facebook'));
    expect(await miembro(email)).toMatchObject({ role: 'ADVISOR' });
  });
});
