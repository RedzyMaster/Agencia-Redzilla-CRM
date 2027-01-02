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
import { REFRESH_COOKIE } from '../src/modules/auth/refresh-cookie.js';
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

  const galleta = (res: request.Response, nombre: string) => cookieDe(res, nombre)?.split(';')[0] ?? '';
  const aceptoTerminos = async (token: string) => galleta(await post('/auth/invitations/terminos', { token, termsVersion: VERSION_TERMINOS }).expect(204), 'redzy_inv_terminos');
  const inicioDe = async (proveedor: 'google' | 'facebook', consulta: string, cookiesPrevias = '') => {
    const res = await get(`/auth/${proveedor}/start?${consulta}`).set('cookie', cookiesPrevias).expect(302);
    return { res, url: new URL(res.headers.location!), cookie: cookieDe(res, `redzy_${proveedor}`)?.split(';')[0] };
  };
  async function conGoogle(token: string, identidad: Record<string, unknown>, cookiesPrevias = '', extra = '') {
    const { url, cookie } = await inicioDe('google', `from=invitacion&invitacion=${token}${extra}`, cookiesPrevias);
    const code = `g-${n++}`;
    google.identidades.set(code, { iss: 'https://accounts.google.com', aud: google.clientId, exp: Date.now() / 1000 + 600, nonce: url.searchParams.get('nonce'), email_verified: true, ...identidad });
    return get(`/auth/google/callback?${new URLSearchParams({ code, state: url.searchParams.get('state')! })}`).set('cookie', cookie!);
  }
  async function conFacebook(token: string, perfil: Record<string, unknown>, cookiesPrevias = '') {
    const { url, cookie } = await inicioDe('facebook', `from=invitacion&invitacion=${token}`, cookiesPrevias);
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
    expect(galleta(res, REFRESH_COOKIE).length).toBeGreaterThan(30);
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
    expect(await prisma.user.count({ where: { email } })).toBe(0);
    expect(await prisma.invitation.count({ where: { accountId, email, acceptedAt: null } })).toBe(1);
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
    // Armar la dirección no basta, ni haber aceptado en otra invitación: vale la casilla de ESTA, en este navegador.
    const armada = await conGoogle(token, persona('g-owner'), '', `&terminos=${VERSION_TERMINOS}`);
    expect(armada.headers.location).toBe(destino(`/invitacion/${token}?google=terminos`));
    const otra = await invitar('g-owner-otra', { role: 'OWNER' });
    const ajenos = await conGoogle(token, persona('g-owner'), await aceptoTerminos(otra.token));
    expect(ajenos.headers.location).toBe(destino(`/invitacion/${token}?google=terminos`));
    await post('/auth/invitations/terminos', { token, termsVersion: '2000-01-01' }).expect(400);
    const con = await conGoogle(token, persona('g-owner'), await aceptoTerminos(token));
    expect(con.headers.location).toBe(destino('/ingreso/google'));
    expect(await miembro(email)).toMatchObject({ role: 'OWNER' });
    expect(await prisma.termsAcceptance.count({ where: { accountId, user: { email } } })).toBe(1);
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
    const cookie = galleta(res, 'redzy_inv_facebook');
    const codigo = await ultimoCodigo(email);
    const cuerpo = { token, name: 'Persona F', facebook: facebookToken, codigo };
    // El enlace copiado a otro navegador (sin la cookie) no une ese Facebook, y no gasta el código.
    await post('/auth/invitations/accept', cuerpo).expect(400);
    await post('/auth/invitations/accept', { ...cuerpo, facebook: 'x'.repeat(43) }).set('cookie', cookie).expect(400);
    await post('/auth/invitations/accept', cuerpo).set('cookie', cookie).expect(200);
    expect(await miembro(email)).toMatchObject({ role: 'ADVISOR' });
    expect(await prisma.pendingFacebookSignup.count({ where: { facebookEmail: email } })).toBe(0);
    expect(await prisma.authIdentity.count({ where: { provider: 'facebook', user: { email } } })).toBe(1);
  });

  it('una conexión de Facebook vencida no vale', async () => {
    const { token, email } = await invitar('f-vieja');
    const res = await conFacebook(token, { id: String(idFb++), name: 'Vieja', email });
    await prisma.pendingFacebookSignup.updateMany({ where: { facebookEmail: email }, data: { expiresAt: new Date(Date.now() - 1000) } });
    await post('/auth/invitations/codigo', { token }).expect(202);
    await post('/auth/invitations/accept', { token, name: 'Vieja', facebook: new URL(res.headers.location!).hash.slice(1), codigo: await ultimoCodigo(email) })
      .set('cookie', galleta(res, 'redzy_inv_facebook'))
      .expect(400);
    expect(await miembro(email)).toBeNull();
  });

  const persona_ = (nombre: string, sub: string) => ({ ...persona(nombre), sub });
  async function conIdentidad(nombre: string, provider: 'google' | 'facebook', subject: string, extra: { avatarUrl?: string } = {}) {
    const user = await prisma.user.create({ data: { email: correoDe(nombre), name: nombre, ...extra } });
    await prisma.authIdentity.create({ data: { userId: user.id, provider, subject, email: user.email } });
    return user;
  }

  it('una identidad que es de otra persona, o un segundo Google en la misma, se rechaza', async () => {
    await conIdentidad('dueno-del-sub', 'google', `${marca}-sub-a`);
    const b = await invitar('invitado-b');
    const ajeno = await conGoogle(b.token, persona_('invitado-b', `${marca}-sub-a`));
    expect(ajeno.headers.location).toBe(destino(`/invitacion/${b.token}?google=otra-cuenta`));
    expect(await miembro(b.email)).toBeNull();

    await conIdentidad('ya-tiene', 'google', `${marca}-sub-1`);
    const c = await invitar('ya-tiene');
    const segundo = await conGoogle(c.token, persona_('ya-tiene', `${marca}-sub-2`));
    expect(segundo.headers.location).toBe(destino(`/invitacion/${c.token}?google=otra-cuenta`));
    expect(await miembro(c.email)).toBeNull();
  });

  it('con código y un Facebook que choca: entra al equipo, pero ese Facebook no se une', async () => {
    await conIdentidad('choca', 'facebook', `${marca}-fb-viejo`);
    const { token, email } = await invitar('choca');
    const res = await conFacebook(token, { id: String(idFb++), name: 'Choca', email });
    await post('/auth/invitations/codigo', { token }).expect(202);
    await post('/auth/invitations/accept', { token, name: 'Choca', facebook: new URL(res.headers.location!).hash.slice(1), codigo: await ultimoCodigo(email) })
      .set('cookie', galleta(res, 'redzy_inv_facebook'))
      .expect(200);
    expect(await prisma.authIdentity.findMany({ where: { user: { email } }, select: { subject: true } })).toEqual([{ subject: `${marca}-fb-viejo` }]);
  });

  it('el propietario con Facebook ya unido también necesita aceptar los términos', async () => {
    const sub = String(idFb++);
    await conIdentidad('f-owner', 'facebook', sub);
    const { token, email } = await invitar('f-owner', { role: 'OWNER' });
    const sin = await conFacebook(token, { id: sub, name: 'F', email });
    expect(sin.headers.location).toBe(destino(`/invitacion/${token}?facebook=terminos`));
    const con = await conFacebook(token, { id: sub, name: 'F', email }, await aceptoTerminos(token));
    expect(con.headers.location).toBe(destino('/ingreso/facebook'));
    expect(galleta(con, REFRESH_COOKIE).length).toBeGreaterThan(30);
  });

  it('una invitación usada no vale otra vez; la foto solo llena el hueco; lo que no se puede vuelve a la pantalla', async () => {
    const uno = await invitar('foto-nueva');
    await prisma.user.create({ data: { email: uno.email, name: 'Sin foto' } });
    const foto = 'https://lh3.googleusercontent.com/a/foto=s96-c';
    await conGoogle(uno.token, { ...persona('foto-nueva'), picture: foto });
    expect((await prisma.user.findUniqueOrThrow({ where: { email: uno.email } })).avatarUrl).toContain('googleusercontent');
    const repetida = await conGoogle(uno.token, persona('foto-nueva'));
    expect(repetida.headers.location).toBe(destino(`/invitacion/${uno.token}?google=invitacion`));

    const dos = await invitar('foto-propia');
    await prisma.user.create({ data: { email: dos.email, name: 'Con foto', avatarUrl: 'data:image/png;base64,AAAA' } });
    await conGoogle(dos.token, { ...persona('foto-propia'), picture: foto });
    expect((await prisma.user.findUniqueOrThrow({ where: { email: dos.email } })).avatarUrl).toBe('data:image/png;base64,AAAA');

    const tres = await invitar('dueno');
    const res = await conGoogle(tres.token, persona('dueno'));
    expect(res.headers.location).toBe(destino(`/invitacion/${tres.token}?google=no-se-pudo`));
  });

  it('desde invitación sin enlace, o con enlace de forma rara, no se empieza', async () => {
    for (const q of ['from=invitacion', 'from=invitacion&invitacion=aaaaaaaaaa%2F..%2Fx', 'from=invitacion&invitacion=aaaaaaaaaa%3Fb%3D1']) {
      await get(`/auth/google/start?${q}`).expect(400);
      await get(`/auth/facebook/start?${q}`).expect(400);
    }
  });

  it('un formulario de otra página no puede dar los términos por aceptados; las cookies llegan al inicio de Google', async () => {
    const { token } = await invitar('form', { role: 'OWNER' });
    await request(app.getHttpServer()).post('/api/auth/invitations/terminos').set('x-forwarded-for', desde()).type('form').send({ token, termsVersion: VERSION_TERMINOS }).expect(415);
    const res = await post('/auth/invitations/terminos', { token, termsVersion: VERSION_TERMINOS }).expect(204);
    expect(cookieDe(res, 'redzy_inv_terminos')).toMatch(/Path=\/api\/auth;.*HttpOnly/i);
  });

  it('la cookie de una conexión de Facebook no sirve para el enlace de otra', async () => {
    const { token, email } = await invitar('dos-fb');
    const a = await conFacebook(token, { id: String(idFb++), name: 'A', email });
    const b = await conFacebook(token, { id: String(idFb++), name: 'B', email });
    await post('/auth/invitations/codigo', { token }).expect(202);
    await post('/auth/invitations/accept', { token, name: 'Dos', facebook: new URL(b.headers.location!).hash.slice(1), codigo: await ultimoCodigo(email) })
      .set('cookie', galleta(a, 'redzy_inv_facebook'))
      .expect(400);
    expect(await miembro(email)).toBeNull();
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
