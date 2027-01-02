import { leerPermisos, type PermisosPropios } from '../../common/context/permisos.js';
import { Prisma } from '../../generated/prisma/client.js';
import { HttpException, BadRequestException, ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { CryptoService } from '../../infrastructure/crypto/crypto.service.js';
import { env } from '../../config/env.js';
import { MemberChangeGuards } from '../users/member-change-guards.js';
import { ChannelsService } from '../channels/channels.service.js';
import { SoporteService } from '../soporte/soporte.service.js';
import { PasswordService } from './password.service.js';
import { CodigoService, CODIGO_INVALIDO } from './codigo.service.js';
import { findUserByEmail } from './find-user-by-email.js';
import { claveEnUso, SIN_CLAVE } from './clave-en-uso.js';
import { FALTA_ACEPTAR, guardarAceptacion } from '../legal/aceptacion.js';
import { VERSION_TERMINOS } from '../legal/version.js';
import type { Audiencia } from '../../common/guards/jwt-auth.guard.js';
import type { AcceptInvitationInput, LoginInput } from './auth.schemas.js';

const ACCESS_TTL_SECONDS = 15 * 60;
export const REFRESH_TTL_DAYS = 30;
/** X3 · La sesión del administrador dura menos: es la que más puede. */
export const ADMIN_REFRESH_TTL_DAYS = 7;
/** Una llave recién gastada se acepta un minuto más: el celular pudo perder la respuesta de la renovación y reintenta con la vieja. */
const REFRESH_GRACE_MS = 60_000;
const MAX_FAILED_ATTEMPTS = 5;
const LOCK_MINUTES = 15;

/** Suma a cada cuenta su número de WhatsApp conectado (el selector de cuenta del menú lo muestra junto al nombre). */
export function conTelefono<T extends { id: string }>(cuentas: T[], lineas: Map<string, { phone: string | null }>) {
  return cuentas.map((c) => ({ ...c, phone: lineas.get(c.id)?.phone ?? null }));
}


import { esVersionBasica } from '../tenancy/version-basica.js';

/** Por qué no se pudo unir con Google o Facebook; la pantalla lo traduce. */
export type RechazoDeInvitacion = 'invitacion' | 'otro-correo' | 'otra-cuenta' | 'terminos' | 'no-se-pudo';
type Identidad = { provider: 'google' | 'facebook'; subject: string };
type Invitacion = Prisma.InvitationGetPayload<object>;

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly crypto: CryptoService,
    private readonly passwords: PasswordService,
    // Con valor por defecto, como en `UsersService`: las pruebas que arman el servicio a mano no lo pasan; Nest inyecta el de la app.
    private readonly guards: MemberChangeGuards = new MemberChangeGuards(),
    private readonly channels: ChannelsService,
    // A7: el enlace del grupo de soporte de cada cuenta. Opcional para las pruebas que arman el servicio a mano.
    private readonly soporte?: SoporteService,
    private readonly codigos?: CodigoService,
  ) {}

  async login(input: LoginInput) {
    if (!claveEnUso()) throw new UnauthorizedException(SIN_CLAVE);
    const user = await findUserByEmail(this.prisma, input.email);
    await this.checkPassword(user, input.password, 'Correo o contraseña incorrectos');
    await this.prisma.user.update({
      where: { id: user!.id },
      data: { failedLoginAttempts: 0, lockedUntil: null, lastLoginAt: new Date() },
    });
    return this.issueTokens(user!.id);
  }

  /** La respuesta es la misma exista o no el correo: el código se genera igual y solo sale si hay a quién. */
  async pedirCodigoDeIngreso(email: string, origen: string, anterior?: string) {
    this.codigos!.exigirCorreo();
    const solicitud = this.codigos!.solicitud(origen, anterior);
    const codigo = await this.codigos!.nuevo(`ingreso:${email}:${solicitud}`, email, origen);
    const user = await findUserByEmail(this.prisma, email);
    if (codigo && user && !this.sinIngresoConCodigo(user)) this.codigos!.enviar(email, codigo, 'Para entrar a Redzy');
    return solicitud;
  }

  /**
   * Con las audiencias sin exigir, una sesión de la app de un operador lleva poderes sobre todas las cuentas: no se abre con un
   * número de 6 cifras. Entra con Google.
   */
  private sinIngresoConCodigo(user: { isPlatformAdmin: boolean }) {
    return user.isPlatformAdmin && !env().ADMIN_AUDIENCE_ENFORCED;
  }

  /** El código prueba que el buzón es suyo. Abre una sesión de la app de clientes, nunca la del administrador. */
  async entrarConCodigo(email: string, codigo: string, solicitud: string) {
    await this.codigos!.gastar(`ingreso:${email}:${solicitud}`, codigo);
    const user = await findUserByEmail(this.prisma, email);
    if (!user || this.sinIngresoConCodigo(user)) throw new BadRequestException(CODIGO_INVALIDO);
    await this.prisma.user.update({ where: { id: user.id }, data: { failedLoginAttempts: 0, lockedUntil: null, lastLoginAt: new Date() } });
    return this.issueTokens(user.id);
  }

  async pedirCodigoDeInvitacion(token: string) {
    const invitation = await this.invitacionVigente(token);
    this.codigos!.exigirCorreo();
    const codigo = await this.codigos!.nuevo(`invitacion:${invitation.id}`, invitation.email);
    if (codigo) this.codigos!.enviar(invitation.email, codigo, 'Para unirte a tu equipo en Redzy');
  }

  /**
   * X3 · Ingreso propio del operador. Un cliente con la clave buena recibe el mismo rechazo que con la mala:
   * no se revela si el correo es de un operador.
   * X7 · La contraseña sola no abre sesión: devuelve quién es, y la sesión la abre `abrirSesionAdmin` tras el código.
   */
  async comprobarOperador(input: LoginInput) {
    const user = await findUserByEmail(this.prisma, input.email);
    await this.checkPassword(user, input.password, 'Correo o contraseña incorrectos');
    if (!user!.isPlatformAdmin) throw new UnauthorizedException('Correo o contraseña incorrectos');
    await this.prisma.user.update({ where: { id: user!.id }, data: { failedLoginAttempts: 0, lockedUntil: null } });
    return user!.id;
  }

  /** X7 · Solo se llama con el segundo factor ya comprobado. */
  async abrirSesionAdmin(userId: string) {
    await this.prisma.user.update({ where: { id: userId }, data: { lastLoginAt: new Date() } });
    return this.issueTokens(userId, 'admin');
  }

  /** Comprueba la contraseña con el bloqueo por intentos fallidos. */
  private async checkPassword(user: { id: string; passwordHash: string | null; failedLoginAttempts: number; lockedUntil: Date | null } | null, password: string, rechazo: string) {
    // Siempre verificamos (hash ficticio si no hay usuario) antes de decidir.
    const valid = await this.passwords.verify(password, user?.passwordHash);

    if (user?.lockedUntil && user.lockedUntil > new Date()) {
      throw new UnauthorizedException('Demasiados intentos. Intenta de nuevo en unos minutos.');
    }
    if (!user || !valid) {
      if (user) {
        const attempts = user.failedLoginAttempts + 1;
        await this.prisma.user.update({
          where: { id: user.id },
          data: {
            failedLoginAttempts: attempts >= MAX_FAILED_ATTEMPTS ? 0 : attempts,
            lockedUntil: attempts >= MAX_FAILED_ATTEMPTS ? new Date(Date.now() + LOCK_MINUTES * 60_000) : null,
          },
        });
      }
      throw new UnauthorizedException(rechazo);
    }
  }

  /** Rota el refresh token. Si llega uno ya usado, se revocan todos (posible robo). */
  refresh(rawToken: string | undefined) {
    return this.renovar(rawToken, 'cliente');
  }

  /** X3 · Renueva la sesión del administrador con su propia llave. */
  refreshAdmin(rawToken: string | undefined) {
    return this.renovar(rawToken, 'admin');
  }

  private async renovar(rawToken: string | undefined, audiencia: Audiencia) {
    if (!rawToken) throw new UnauthorizedException('Inicia sesión de nuevo');
    const tokenHash = this.crypto.sha256(rawToken);
    const stored = await this.prisma.refreshToken.findUnique({ where: { tokenHash } });
    // Cada llave solo se renueva donde nació: la de administrador no abre la app de clientes ni al revés.
    if (!stored || stored.audience !== audiencia) throw new UnauthorizedException('Inicia sesión de nuevo');
    // Un operador al que se le quitó el permiso, o sin segundo factor activado (X7), no renueva su sesión de administrador.
    if (audiencia === 'admin' && !(await this.esOperador(stored.userId))) throw new UnauthorizedException('Inicia sesión de nuevo');
    // Reintento legítimo (respuesta perdida, dos pestañas a la vez): se renueva sin cerrar nada. Una llave vieja de verdad sí cierra todo.
    if (stored.revokedAt && Date.now() - stored.revokedAt.getTime() < REFRESH_GRACE_MS) return this.issueTokens(stored.userId, audiencia);
    if (stored.revokedAt) {
      await this.prisma.refreshToken.updateMany({
        where: { userId: stored.userId, audience: audiencia, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      throw new UnauthorizedException('Tu sesión se cerró por seguridad. Inicia sesión de nuevo.');
    }
    if (stored.expiresAt < new Date()) throw new UnauthorizedException('Tu sesión venció');

    const revoked = await this.prisma.refreshToken.updateMany({
      where: { id: stored.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    if (revoked.count === 0) throw new UnauthorizedException('Inicia sesión de nuevo');
    return this.issueTokens(stored.userId, audiencia);
  }

  async logout(rawToken: string | undefined) {
    if (!rawToken) return;
    await this.prisma.refreshToken.updateMany({
      where: { tokenHash: this.crypto.sha256(rawToken), revokedAt: null },
      // Se marca como revocada «hace rato» para que no valga el margen de gracia de la renovación.
      data: { revokedAt: new Date(Date.now() - REFRESH_GRACE_MS) },
    });
  }

  /**
   * Perfil · «Cerrar las demás sesiones»: la persona conserva la de este navegador y pierde el resto (solo las de la app de clientes).
   * Las llaves se BORRAN, no se revocan: una llave revocada que vuelve a llegar se toma como robo y cerraría también la sesión que se quedó.
   */
  async cerrarOtrasSesiones(userId: string, rawToken: string | undefined, avisosDeEsteEquipo?: string) {
    const actual = rawToken ? await this.prisma.refreshToken.findUnique({ where: { tokenHash: this.crypto.sha256(rawToken) } }) : null;
    // Sin saber cuál es la de este navegador no se borra nada: se cerrarían todas, incluida la suya.
    const viva = actual && actual.userId === userId && actual.audience === 'cliente' && actual.expiresAt > new Date() && (!actual.revokedAt || Date.now() - actual.revokedAt.getTime() < REFRESH_GRACE_MS);
    if (!actual || !viva) throw new UnauthorizedException('Inicia sesión de nuevo');
    // Los demás aparatos dejan de recibir avisos: llevan el nombre y el mensaje del cliente, y no vencen solos.
    await this.prisma.pushSubscription.deleteMany({ where: { userId, ...(avisosDeEsteEquipo ? { endpoint: { not: avisosDeEsteEquipo } } : {}) } });
    const borradas = await this.prisma.refreshToken.deleteMany({
      where: {
        userId,
        audience: 'cliente',
        id: { not: actual.id },
        OR: [{ revokedAt: null }, { revokedAt: { gt: new Date(Date.now() - REFRESH_GRACE_MS) } }],
      },
    });
    return { cerradas: borradas.count };
  }

  private async invitacionVigente(token: string) {
    const invitation = await this.prisma.invitation.findUnique({
      where: { tokenHash: this.crypto.sha256(token) },
    });
    if (!invitation || invitation.acceptedAt || invitation.expiresAt < new Date()) {
      throw new BadRequestException('La invitación no es válida o ya venció');
    }
    return invitation;
  }

  /** S8 · Lo único que la pantalla necesita saber antes de aceptar: si debe mostrar la casilla de términos. */
  async previewInvitation(token: string) {
    const invitation = await this.invitacionVigente(token);
    const conCodigo = !!this.codigos?.disponible;
    // El correo va tapado: quien tiene el enlace sabe a dónde mirar, sin que se publique entero.
    const [usuario = '', dominio = ''] = invitation.email.split('@');
    return { pideTerminos: invitation.role === 'OWNER', conCodigo, correo: `${usuario.slice(0, 2)}•••@${dominio}` };
  }

  /**
   * Unirse con Google o Facebook desde la invitación. El enlace lo conoce también quien invita: solo entra si el correo que
   * demuestra el proveedor es el invitado. En vez de lanzar, dice por qué no, para que la pantalla lo explique.
   */
  async aceptarConIdentidad(token: string, quien: Identidad & { email: string; name: string; photo: string | null }, aceptoTerminos: boolean): Promise<{ refreshToken: string } | { rechazo: RechazoDeInvitacion }> {
    let invitation: Invitacion;
    try {
      invitation = await this.invitacionVigente(token);
    } catch (e) {
      if (e instanceof BadRequestException) return { rechazo: 'invitacion' };
      throw e;
    }
    if (invitation.role === 'OWNER' && !aceptoTerminos) return { rechazo: 'terminos' };
    if (quien.email.toLowerCase() !== invitation.email.toLowerCase()) return { rechazo: 'otro-correo' };
    const conocido = await findUserByEmail(this.prisma, invitation.email);
    const unir = await this.identidadPorUnir(quien, conocido?.id);
    if (unir === 'otra-cuenta') return { rechazo: 'otra-cuenta' };
    try {
      const user = await this.unirAlEquipo(invitation, { conocidoId: conocido?.id, name: quien.name, photo: quien.photo, passwordHash: null, identidad: unir, fotoSiFalta: true });
      return await this.openSession(user.id);
    } catch (e) {
      // También el choque de dos vueltas a la vez (único de la base): se vuelve a la pantalla, no a un error suelto.
      if (e instanceof HttpException || (e as { code?: unknown }).code === 'P2002') return { rechazo: 'no-se-pudo' };
      throw e;
    }
  }

  /** Qué identidad hay que unir a la persona: ninguna si ya la tiene; 'otra-cuenta' si choca con otra. */
  private async identidadPorUnir(quien: Identidad, userId: string | undefined): Promise<Identidad | null | 'otra-cuenta'> {
    const { provider, subject } = quien;
    const yaUnida = await this.prisma.authIdentity.findUnique({ where: { provider_subject: { provider, subject } }, select: { userId: true } });
    if (yaUnida) return yaUnida.userId === userId ? null : 'otra-cuenta';
    if (userId && (await this.prisma.authIdentity.findUnique({ where: { userId_provider: { userId, provider } }, select: { id: true } }))) return 'otra-cuenta';
    return { provider, subject };
  }

  /** Lanza si el enlace de invitación ya no sirve. */
  async comprobarInvitacion(token: string) {
    await this.invitacionVigente(token);
  }

  async acceptInvitation(input: AcceptInvitationInput, facebookDeEsteNavegador?: string) {
    const invitation = await this.invitacionVigente(input.token);
    // S8 · El dueño es quien contrata: no entra sin aceptar. A los asesores no se les pide.
    const aceptaTerminos = invitation.role === 'OWNER';
    if (aceptaTerminos && input.termsVersion !== VERSION_TERMINOS) throw new BadRequestException(FALTA_ACEPTAR);
    // Quien ya tiene usuario debe demostrar que es esa persona: el enlace lo conoce también quien invita.
    const conocido = await findUserByEmail(this.prisma, invitation.email);
    let passwordHash: string | null = null;
    let identidad: Identidad | null = null;
    let pendiente: string | undefined;
    if (this.codigos?.disponible) {
      // Quien viene de Facebook: se recuerda antes de gastar el código, para no quemarlo si el enlace de Facebook venció.
      const facebook = input.facebook && input.facebook === facebookDeEsteNavegador
        ? await this.prisma.pendingFacebookSignup.findFirst({ where: { tokenHash: this.crypto.sha256(input.facebook), expiresAt: { gt: new Date() } }, select: { id: true, subject: true } })
        : null;
      if (input.facebook && !facebook) throw new BadRequestException('La conexión con Facebook venció. Pulsa «Continuar con Facebook» otra vez.');
      // La misma regla que en el ingreso: a un operador no se le abre sesión con un número de 6 cifras.
      if (conocido && this.sinIngresoConCodigo(conocido)) throw new BadRequestException('Este correo es del equipo de la plataforma: pide que inviten otro correo.');
      // El enlace lo conoce también quien invita: solo el código prueba que el buzón es de quien acepta.
      if (!input.codigo) throw new BadRequestException('Pide el código que enviamos al correo invitado y escríbelo');
      await this.codigos.gastar(`invitacion:${invitation.id}`, input.codigo);
      if (facebook) {
        const unir = await this.identidadPorUnir({ provider: 'facebook', subject: facebook.subject }, conocido?.id);
        // Si choca con otra cuenta se une al equipo sin ese Facebook: el código ya está gastado y no se le hace pedir otro.
        identidad = unir === 'otra-cuenta' ? null : unir;
        pendiente = facebook.id;
      }
    } else {
      // Sin correo en el servidor no hay código: vale la contraseña, como antes.
      if (!input.password) throw new BadRequestException('Escribe una contraseña');
      // A8 · Quien entra solo con Google no tiene contraseña que escribir: no se cuenta como intento fallido (la acercaría al bloqueo) y se le dice cómo seguir.
      if (conocido && conocido.passwordHash === null) {
        throw new UnauthorizedException('Tu cuenta entra con Google y todavía no tiene contraseña. Créala desde «Perfil» y vuelve a abrir esta invitación.');
      }
      if (conocido) await this.checkPassword(conocido, input.password, 'Ya tienes una cuenta en Redzy: escribe tu contraseña de siempre para unirte.');
      passwordHash = await this.passwords.hash(input.password);
    }
    const user = await this.unirAlEquipo(invitation, { conocidoId: conocido?.id, name: input.name, photo: input.photo, passwordHash, identidad, pendienteDeFacebook: pendiente });
    return this.issueTokens(user.id);
  }

  /** Lo que pasa al aceptar, ya demostrado quién es: crea o reutiliza a la persona y la deja en el equipo. */
  private async unirAlEquipo(
    invitation: Invitacion,
    datos: { conocidoId?: string; name: string; photo?: string | null; passwordHash: string | null; identidad: Identidad | null; pendienteDeFacebook?: string; fotoSiFalta?: boolean },
  ) {
    const aceptaTerminos = invitation.role === 'OWNER';
    const user = await this.prisma.$transaction(async (tx) => {
      const existing = await findUserByEmail(tx, invitation.email);
      // Se creó entre la comprobación y ahora: no se abre sesión sin haber visto su contraseña.
      if (existing && existing.id !== datos.conocidoId) throw new ConflictException('Vuelve a intentarlo');
      const u =
        existing ??
        (await tx.user.create({ data: { email: invitation.email, name: datos.name, passwordHash: datos.passwordHash, avatarUrl: datos.photo } }));
      // La foto del proveedor solo llena el hueco: nunca pisa la que la persona ya tenga.
      if (existing && datos.fotoSiFalta && datos.photo && !existing.avatarUrl) await tx.user.update({ where: { id: u.id }, data: { avatarUrl: datos.photo } });
      if (datos.identidad) await tx.authIdentity.create({ data: { userId: u.id, ...datos.identidad, email: invitation.email } });
      if (datos.pendienteDeFacebook) await tx.pendingFacebookSignup.deleteMany({ where: { id: datos.pendienteDeFacebook } });
      // R43: aceptar una invitación a alguien que ya es miembro puede cambiarle el cargo; pasa por la misma guarda que
      // `PATCH /members/:id` (solo si el cargo cambia de verdad).
      const current = existing ? await tx.membership.findUnique({ where: { accountId_userId: { accountId: invitation.accountId, userId: existing.id } }, select: { role: true, isActive: true } }) : null;
      // El propietario no baja de cargo por una invitación (una pendiente de antes, o a nombre suyo).
      if (current?.role === 'OWNER' && invitation.role !== 'OWNER') throw new BadRequestException('Ya eres el propietario de esta cuenta');
      if (current && current.role !== invitation.role) {
        const blocker = await this.guards.roleChangeBlocker(invitation.accountId, existing!.id);
        if (blocker) throw new ConflictException(blocker);
      }
      // Los permisos elegidos al invitar se suman; a quien ya era del equipo no se le quitan, salvo que pase a observador.
      const permisos = {
        ...(invitation.canManageTemplates ? { canManageTemplates: true } : {}),
        ...(invitation.canSendBroadcasts ? { canSendBroadcasts: true } : {}),
      };
      // Quien estaba desactivado vuelve solo con los permisos de esta invitación, que es lo que la lista muestra.
      const limpiar = invitation.role === 'VIEWER' || current?.isActive === false;
      await tx.membership.upsert({
        where: { accountId_userId: { accountId: invitation.accountId, userId: u.id } },
        create: { accountId: invitation.accountId, userId: u.id, role: invitation.role, channelIds: invitation.channelIds, ...permisos, permisos: invitation.permisos ?? Prisma.DbNull },
        update: {
          role: invitation.role,
          isActive: true,
          channelIds: invitation.channelIds,
          ...(limpiar || invitation.permisos ? { canManageTemplates: false, canSendBroadcasts: false } : {}),
          ...permisos,
          permisos: invitation.permisos ?? Prisma.DbNull,
        },
      });
      // Se vuelve a mirar aquí: entre abrir el enlace y este punto la pudieron cancelar.
      const usada = await tx.invitation.updateMany({ where: { id: invitation.id, acceptedAt: null, expiresAt: { gt: new Date() } }, data: { acceptedAt: new Date() } });
      if (usada.count === 0) throw new BadRequestException('La invitación ya no sirve');
      if (aceptaTerminos) await guardarAceptacion(tx, { accountId: invitation.accountId, userId: u.id, version: VERSION_TERMINOS, via: 'invitacion' });
      return u;
    });
    // Aceptar como observador a quien ya atendía: sus chats no se quedan con esa persona.
    if (invitation.role === 'VIEWER' || invitation.channelIds?.length) await this.guards.memberLeft(invitation.accountId, user.id);
    return user;
  }

  /** Perfil del usuario con sus cuentas (para el selector de cuenta y la marca). */
  async me(userId: string, audiencia: Audiencia = 'cliente') {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        name: true,
        avatarUrl: true,
        isPlatformAdmin: true,
        bienvenidaVistaAt: true,
        tourVistoAt: true,
        whatsapp: true,
        // Solo para saber si tiene contraseña y si entra con Google: el hash nunca sale de aquí.
        passwordHash: true,
        identities: { select: { provider: true } },
        memberships: {
          where: { isActive: true },
          select: {
            role: true,
            permisos: true,
            account: {
              select: { id: true, name: true, slug: true, branding: true, status: true, saleLabel: true, plan: true, planVenceEl: true, planPeriodo: true, currency: true, agency: { select: { id: true, name: true, branding: true } } },
            },
          },
        },
        agencyMemberships: { select: { agency: { select: { id: true, name: true, slug: true } } } },
      },
    });
    const accounts: ((typeof user.memberships)[number]['account'] & { role: (typeof user.memberships)[number]['role']; porOperador?: boolean; permisos?: PermisosPropios | null })[] = user.memberships.map((m) => ({ ...m.account, role: m.role, permisos: m.role === 'ADVISOR' ? leerPermisos(m.permisos) : null }));
    // X7 · Con las audiencias exigidas, una sesión de la app de clientes (solo contraseña) no lleva poderes de operador.
    const esOperador = user.isPlatformAdmin && !(audiencia === 'cliente' && env().ADMIN_AUDIENCE_ENFORCED);
    // El operador entra a todas las cuentas como propietario; una agencia, a las suyas como administradora.
    // X5 · Quien es del equipo de la plataforma no entra a cuentas por su membresía de agencia (AccountGuard lo rechaza): sin poderes de
    // operador en esta sesión no se le listan, para que la app no le abra una cuenta que el servidor no le va a servir.
    const agencyIds = user.isPlatformAdmin ? [] : user.agencyMemberships.map((a) => a.agency.id);
    if (esOperador || agencyIds.length) {
      const extra = await this.prisma.account.findMany({
        where: {
          id: { notIn: accounts.map((a) => a.id) },
          ...(esOperador ? {} : { agencyId: { in: agencyIds } }),
        },
        select: { id: true, name: true, slug: true, branding: true, status: true, saleLabel: true, plan: true, planVenceEl: true, planPeriodo: true, currency: true, agency: { select: { id: true, name: true, branding: true } } },
        orderBy: { createdAt: 'asc' },
      });
      // G3 · `porOperador`: entra por ser del equipo de la plataforma (no es miembro), así que la web pide el motivo antes de entrar.
      accounts.push(...extra.map((a) => ({ ...a, role: (esOperador ? 'OWNER' : 'ADMIN') as typeof accounts[number]['role'], porOperador: esOperador })));
    }
    const lineas = await this.channels.whatsappLines(accounts.map((a) => a.id));
    const grupos = (await this.soporte?.enlacesDe(accounts.map((a) => a.id))) ?? new Map<string, string>();
    return {
      id: user.id,
      email: user.email,
      name: user.name,
      avatarUrl: user.avatarUrl,
      isPlatformAdmin: esOperador,
      bienvenidaVista: user.bienvenidaVistaAt !== null,
      tourVisto: user.tourVistoAt !== null,
      whatsapp: user.whatsapp,
      tienePassword: user.passwordHash !== null,
      // Los operadores la conservan para el panel del administrador.
      usaClave: claveEnUso() || user.isPlatformAdmin,
      conGoogle: user.identities.some((i) => i.provider === 'google'),
      // R1 · `basico`: la web esconde lo que el plan no incluye.
      accounts: conTelefono(accounts, lineas).map((a) => ({ ...a, grupoSoporteUrl: grupos.get(a.id) ?? null, basico: esVersionBasica(a.plan) })),
      agencies: user.agencyMemberships.map((a) => a.agency),
    };
  }

  /** Abre una sesión para alguien que ya demostró quién es (enlace de un solo uso). */
  openSession(userId: string) {
    return this.issueTokens(userId);
  }

  private async esOperador(userId: string) {
    const u = await this.prisma.user.findUnique({ where: { id: userId }, select: { isPlatformAdmin: true, totpActivadoAt: true } });
    return Boolean(u?.isPlatformAdmin && u.totpActivadoAt);
  }

  private async issueTokens(userId: string, audiencia: Audiencia = 'cliente') {
    const accessToken = await this.jwt.signAsync(
      { sub: userId, aud: audiencia },
      { secret: env().JWT_ACCESS_SECRET, expiresIn: ACCESS_TTL_SECONDS },
    );
    const refreshToken = this.crypto.randomToken(48);
    await this.prisma.refreshToken.create({
      data: {
        userId,
        tokenHash: this.crypto.sha256(refreshToken),
        audience: audiencia,
        expiresAt: new Date(Date.now() + (audiencia === 'admin' ? ADMIN_REFRESH_TTL_DAYS : REFRESH_TTL_DAYS) * 86_400_000),
      },
    });
    return { accessToken, refreshToken, expiresIn: ACCESS_TTL_SECONDS, user: await this.me(userId, audiencia) };
  }
}
