import { veElCanal } from '../../common/context/canales.js';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { PRESENCIA_CAMBIADA } from '../../infrastructure/realtime/presencia.js';
import { BadRequestException, ConflictException, HttpException, HttpStatus, Injectable, NotFoundException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { CryptoService } from '../../infrastructure/crypto/crypto.service.js';
import { RealtimeService, SESIONES_CERRADAS } from '../../infrastructure/realtime/realtime.service.js';
import { AuditService } from '../audit/audit.service.js';
import { TenantContext } from '../../common/context/tenant-context.js';
import { Prisma } from '../../generated/prisma/client.js';
import { atiendeChats, leerPermisos, permisosDeInvitadoDe, type PermisosPropios } from '../../common/context/permisos.js';
import type { AccountRole, Presence } from '../../generated/prisma/client.js';
import { env } from '../../config/env.js';
import { MemberChangeGuards } from './member-change-guards.js';
import { TenancyService } from '../tenancy/tenancy.service.js';
import { MailService } from '../../infrastructure/mail/mail.service.js';
import { PlanLimitsService } from '../plan-limits/plan-limits.service.js';
import { deAUno, MAX_CORREOS_POR_VENTANA, VENTANA_DE_CORREOS_MS } from '../../infrastructure/mail/con-tope.js';

/** Invitaciones por correo que una cuenta registrada sola puede mandar en 24 horas. */
const MAX_INVITACIONES_POR_DIA = 30;

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly crypto: CryptoService,
    private readonly realtime: RealtimeService,
    private readonly audit: AuditService,
    // Con valor por defecto: las pruebas que arman el servicio a mano no necesitan pasarlo; Nest inyecta el de la app.
    private readonly guards: MemberChangeGuards = new MemberChangeGuards(),
    private readonly tenancy?: TenancyService,
    private readonly mail?: MailService,
    private readonly limits?: PlanLimitsService,
    private readonly bus?: EventEmitter2,
  ) {}

  /** Cómo prefiere ver la Bandeja esta persona en esta cuenta; null = sin elegir (decide el ancho de la pantalla). */
  async getViewPreferences() {
    const { userId, accountId } = TenantContext.current();
    const row = await this.prisma.userViewPreference.findUnique({
      where: { userId_accountId: { userId, accountId } },
      select: { ficha: true, menuCompacto: true },
    });
    return { ficha: row?.ficha ?? null, menuCompacto: row?.menuCompacto ?? null };
  }

  /** Guarda solo lo que llega; lo demás se queda como estaba. */
  async setViewPreferences(input: { ficha?: boolean | null; menuCompacto?: boolean | null }) {
    const { userId, accountId } = TenantContext.current();
    const changes = {
      ...(input.ficha !== undefined ? { ficha: input.ficha } : {}),
      ...(input.menuCompacto !== undefined ? { menuCompacto: input.menuCompacto } : {}),
    };
    const row = await this.prisma.userViewPreference.upsert({
      where: { userId_accountId: { userId, accountId } },
      create: { userId, accountId, ...changes },
      update: changes,
      select: { ficha: true, menuCompacto: true },
    });
    return { ficha: row.ficha ?? null, menuCompacto: row.menuCompacto ?? null };
  }

  /** Las personas activas de una cuenta con su rol (para repartir avisos, como el de una llamada que entra). */
  miembrosActivos(accountId: string): Promise<{ userId: string; role: AccountRole; channelIds: string[] }[]> {
    return this.prisma.membership.findMany({ where: { accountId, isActive: true }, select: { userId: true, role: true, channelIds: true } });
  }

  /** C2 · ¿Ya hay equipo? Otra persona activa además del dueño, o una invitación enviada que sigue vigente. */
  async hayEquipo(accountId: string): Promise<boolean> {
    const personas = await this.prisma.membership.count({ where: { accountId, isActive: true } });
    if (personas > 1) return true;
    return (await this.prisma.invitation.count({ where: { accountId, role: { not: 'OWNER' }, acceptedAt: null, expiresAt: { gt: new Date() } } })) > 0;
  }

  /** ¿Algún propietario o administrador activo de esta cuenta vio el tour de bienvenida? */
  async alguienTerminoElTour(accountId: string): Promise<boolean> {
    return (await this.prisma.membership.count({ where: { accountId, isActive: true, role: { in: ['OWNER', 'ADMIN'] }, user: { tourVistoAt: { not: null } } } })) > 0;
  }

  /** ¿Se le puede encargar trabajo? Es del equipo de esta cuenta, está activo y no es solo observador. */
  async puedeRecibirTareas(accountId: string, userId: string): Promise<boolean> {
    const member = await this.prisma.membership.findFirst({ where: { accountId, userId, isActive: true, role: { not: 'VIEWER' } }, select: { id: true } });
    return !!member;
  }

  /** El equipo que puede recibir un chat, con su nombre: activos y no observadores. */
  async quienesRecibenChats(accountId: string): Promise<{ userId: string; name: string }[]> {
    const filas = await this.prisma.membership.findMany({ where: { accountId, isActive: true, role: { not: 'VIEWER' } }, select: { userId: true, user: { select: { name: true } } }, orderBy: { createdAt: 'asc' } });
    return filas.map((m) => ({ userId: m.userId, name: m.user.name }));
  }

  /** ¿Ya no atiende esta cuenta (desactivada, observadora o eliminada del equipo)? Quien entra como agencia o plataforma sin ser miembro sí. */
  async yaNoAtiende(accountId: string, userId: string): Promise<boolean> {
    const member = await this.prisma.membership.findFirst({ where: { accountId, userId }, select: { isActive: true, role: true } });
    if (member) return !member.isActive || member.role === 'VIEWER';
    const deFuera = await this.prisma.user.count({ where: { id: userId, OR: [{ isPlatformAdmin: true }, { agencyMemberships: { some: { agency: { accounts: { some: { id: accountId } } } } } }] } });
    return deFuera === 0;
  }

  /** El correo de un miembro de esa cuenta, o `null`. */
  async correoDeMiembro(accountId: string, membershipId: string): Promise<string | null> {
    const m = await this.prisma.membership.findFirst({ where: { id: membershipId, accountId }, select: { user: { select: { email: true } } } });
    return m?.user.email ?? null;
  }

  /**
   * Cambia el nombre de una persona del equipo. El nombre es del usuario, no de la cuenta: si además está en otra cuenta,
   * solo lo cambia la propia persona. Al propietario no lo renombra nadie más.
   */
  async renameMember(membershipId: string, name: string) {
    const { accountId, userId } = TenantContext.current();
    const member = await this.prisma.membership.findFirst({ where: { id: membershipId, accountId } });
    if (!member) throw new NotFoundException('Esa persona no es de este equipo');
    if (member.userId !== userId) {
      if (member.role === 'OWNER') throw new BadRequestException('No se puede cambiar al propietario');
      if (!(await this.nombreEditable(member.userId))) throw new ConflictException('Esta persona también está en otra cuenta: su nombre lo cambia ella en su Perfil');
    }
    const antes = await this.prisma.user.findUniqueOrThrow({ where: { id: member.userId }, select: { name: true } });
    await this.prisma.user.update({ where: { id: member.userId }, data: { name } });
    await this.audit.log('member.renamed', 'Membership', membershipId, { from: antes.name, name });
    return { name };
  }

  /** ¿Solo se le conoce en una cuenta? El nombre de quien además es de otra, de una agencia o de la plataforma lo cambia solo esa persona. */
  async nombreEditable(userId: string): Promise<boolean> {
    const u = await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { isPlatformAdmin: true, _count: { select: { memberships: true, agencyMemberships: true } } } });
    return !u.isPlatformAdmin && u._count.memberships === 1 && u._count.agencyMemberships === 0;
  }

  /** Queda en la auditoría quién pidió el enlace para quién. */
  async anotarEnlaceDeClave(membershipId: string) {
    await this.audit.log('member.password_link_sent', 'Membership', membershipId);
  }

  async listMembers() {
    const { accountId, userId: yo, role: miRol } = TenantContext.current();
    const vePermisos = miRol === 'OWNER' || miRol === 'ADMIN';
    const members = await this.prisma.membership.findMany({
      where: { accountId },
      orderBy: { createdAt: 'asc' },
      include: { user: { select: { id: true, name: true, email: true, avatarUrl: true } } },
    });
    const invitations = await this.prisma.invitation.findMany({
      where: { accountId, acceptedAt: null, expiresAt: { gt: new Date() } },
      select: { id: true, email: true, role: true, expiresAt: true, channelIds: true, canManageTemplates: true, canSendBroadcasts: true, permisos: true, invitedById: true },
    });
    return {
      members: members.map((m) => ({
        id: m.id,
        userId: m.user.id,
        name: m.user.name,
        email: m.user.email,
        avatarUrl: m.user.avatarUrl,
        role: m.role,
        presence: m.presence,
        attentionScore: m.attentionScore,
        isActive: m.isActive,
        canManageTemplates: m.canManageTemplates,
        canSendBroadcasts: m.canSendBroadcasts,
        permisos: m.role === 'ADVISOR' && (vePermisos || m.user.id === yo) ? leerPermisos(m.permisos) : null,
        channelIds: m.channelIds,
        lastSeenAt: m.lastSeenAt,
      })),
      invitations: invitations.map(({ permisos, invitedById, ...i }) => ({ ...i, propia: invitedById === yo, permisos: vePermisos ? leerPermisos(permisos) : null })),
    };
  }

  /**
   * En las cuentas del equipo quien invita recibe el enlace y lo comparte. En las registradas solas el enlace
   * llega únicamente por correo a la persona invitada: con el registro abierto, quien invita puede ser cualquiera,
   * y con el enlace en la mano crearía un usuario con un correo que no es suyo.
   */
  async invite(email: string, role: AccountRole, pedidos: { canManageTemplates?: boolean; canSendBroadcasts?: boolean; permisos?: PermisosPropios; channelIds?: string[] } = {}) {
    const yo = TenantContext.current();
    const { accountId, userId } = yo;
    let { permisos: propios } = pedidos;
    let permisos: { canManageTemplates?: boolean; canSendBroadcasts?: boolean } = pedidos;
    // El gerente, y quien invita por el permiso de «invitar personas», no dan más de lo que tienen ni tocan a quien ya está.
    const esGerente = !yo.permisos && yo.role === 'MANAGER';
    if (yo.permisos || esGerente) {
      if (esGerente) {
        if (role !== 'ADVISOR' || propios) throw new ForbiddenException('Solo puedes invitar asesores');
      } else {
        if ((role !== 'ADVISOR' && role !== 'VIEWER') || propios) throw new ForbiddenException('Solo puedes invitar asesores u observadores');
        // El observador lee todos los chats: solo lo invita quien ya los ve todos.
        if (role === 'VIEWER' && yo.permisos!.ve !== 'todos') throw new ForbiddenException('Solo puedes invitar asesores');
      }
      const correo = email.toLowerCase();
      const delEquipo = await this.prisma.membership.findMany({ where: { accountId }, select: { user: { select: { email: true } } } });
      if (delEquipo.some((m) => m.user.email.toLowerCase() === correo)) throw new ForbiddenException('Ese correo ya es del equipo');
      const deOtro = await this.prisma.invitation.count({ where: { accountId, email: correo, acceptedAt: null, expiresAt: { gt: new Date() }, invitedById: { not: userId } } });
      if (deOtro) throw new ForbiddenException('Esa persona ya tiene una invitación pendiente');
      if (yo.permisos) {
        propios = role === 'ADVISOR' ? (permisosDeInvitadoDe(yo.permisos) ?? undefined) : undefined;
        permisos = { canManageTemplates: yo.permisos.acciones.includes('plantillas'), canSendBroadcasts: yo.permisos.acciones.includes('difusiones') };
      } else {
        const mio = await this.prisma.membership.findFirstOrThrow({ where: { accountId, userId }, select: { canManageTemplates: true, canSendBroadcasts: true } });
        propios = undefined;
        permisos = mio;
      }
    } else if (propios) {
      if (role !== 'ADVISOR') throw new BadRequestException('El rol Personalizado parte de un asesor');
      permisos = { canManageTemplates: propios.acciones.includes('plantillas'), canSendBroadcasts: propios.acciones.includes('difusiones') };
    }
    if (role === 'OWNER') throw new BadRequestException('Solo puede haber un propietario; invita como administrador');
    const destino = email.toLowerCase();
    // Aceptar una invitación cambia el cargo: invitar al propietario lo dejaría con menos rango.
    // Se compara en código: el `ILIKE` de Prisma toma `_` como comodín y confundiría correos parecidos.
    const propietarios = await this.prisma.membership.findMany({ where: { accountId, role: 'OWNER' }, select: { user: { select: { email: true } } } });
    if (propietarios.some((m) => m.user.email.toLowerCase() === destino)) {
      throw new BadRequestException('Ese correo es el del propietario de la cuenta');
    }
    // A5 · Tope de personas: cuentan las activas y las invitaciones pendientes. Reenviar la invitación de un correo que ya está
    // pendiente no suma a nadie, así que no pide cupo.
    const yaInvitado = await this.prisma.invitation.count({ where: { accountId, email: destino, acceptedAt: null, expiresAt: { gt: new Date() } } });
    if (!yaInvitado) await this.limits?.asegurarCupo(accountId, 'users');
    // Quien tiene canales limitados reparte solo de los suyos; sin decir cuáles, los mismos.
    const pedidosDeCanal = role === 'ADMIN' ? [] : [...new Set(pedidos.channelIds?.length ? pedidos.channelIds : (yo.canales ?? []))];
    if (yo.canales && (role === 'ADMIN' || pedidosDeCanal.some((c) => !yo.canales!.includes(c)))) throw new ForbiddenException('Solo puedes dar acceso a tus canales');
    const channelIds = await this.canalesDeLaCuenta(accountId, pedidosDeCanal);
    const porCorreo = await this.tenancy!.isSelfService(accountId);
    if (porCorreo) this.mail!.assertEnabled();
    const token = this.crypto.randomToken();
    // Propietario y administrador ya lo pueden todo; el observador no escribe: solo gerente y asesor guardan permisos.
    const conPermisos = role === 'MANAGER' || role === 'ADVISOR';
    const data = {
      canManageTemplates: conPermisos && (permisos.canManageTemplates ?? true),
      canSendBroadcasts: conPermisos && (permisos.canSendBroadcasts ?? true),
      accountId,
      email: destino,
      role,
      tokenHash: this.crypto.sha256(token),
      invitedById: userId,
      permisos: propios ?? Prisma.DbNull,
      channelIds,
      expiresAt: new Date(Date.now() + 7 * 86_400_000),
    };
    if (porCorreo) {
      await deAUno(this.prisma, `invitacion-cuenta:${accountId}`, async (tx) => {
        // Tope por cuenta, contando las canceladas: cancelar libera el cupo y no puede servir para escribirle a media internet.
        const delDia = await tx.invitation.count({ where: { accountId, createdAt: { gt: new Date(Date.now() - 86_400_000) } } });
        if (delDia >= MAX_INVITACIONES_POR_DIA) throw new HttpException('Llegaste al tope de invitaciones de hoy. Inténtalo mañana.', HttpStatus.TOO_MANY_REQUESTS);
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`invitacion:${destino}`}))`;
        const recientes = await tx.invitation.count({ where: { email: destino, createdAt: { gt: new Date(Date.now() - VENTANA_DE_CORREOS_MS) } } });
        if (recientes >= MAX_CORREOS_POR_VENTANA) throw new HttpException('Ya le enviamos varias invitaciones. Espera unos minutos.', HttpStatus.TOO_MANY_REQUESTS);
        await this.dejarSinEfecto(tx, accountId, destino);
        await tx.invitation.create({ data });
      });
    } else {
      await deAUno(this.prisma, `invitacion:${destino}`, async (tx) => {
        await this.dejarSinEfecto(tx, accountId, destino);
        await tx.invitation.create({ data });
      });
    }
    await this.audit.log('member.invited', 'Invitation', undefined, { email, role, canManageTemplates: data.canManageTemplates, canSendBroadcasts: data.canSendBroadcasts, ...(propios ? { permisos: propios } : {}) });
    await this.limits?.avisarSiToca(accountId, 'users');
    const enlace = `${env().APP_URL}/invitacion/${token}`;
    if (!porCorreo) return { inviteUrl: enlace, sentTo: null };

    const quien = await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { email: true } });
    // Sin el nombre del negocio ni otro texto libre: llega a una dirección que todavía no demostró ser de nadie.
    this.mail!.send({
      to: destino,
      subject: 'Te invitaron a un equipo en Redzy',
      parrafos: [`${quien.email} te invitó a su equipo en Redzy.`, 'El enlace vence en 7 días. Si no conoces a quien te invita, ignora este correo.'],
      enlaces: [{ texto: 'Aceptar la invitación', url: enlace }],
    });
    // Quien invita puede copiar el mismo enlace: para entrar hace falta además el código que llega al correo invitado.
    return { inviteUrl: enlace, sentTo: destino };
  }

  /** Solo valen canales de esta cuenta. */
  private async canalesDeLaCuenta(accountId: string, ids: string[]): Promise<string[]> {
    const unicos = [...new Set(ids)];
    if (unicos.length && (await this.prisma.channelConnection.count({ where: { accountId, id: { in: unicos } } })) !== unicos.length) throw new BadRequestException('Ese canal no es de esta cuenta');
    return unicos;
  }

  /**
   * Cancela una invitación pendiente: se vence (no se borra, para que el tope de correos por hora la siga contando).
   * La del propietario la maneja el equipo de la plataforma, no se toca desde aquí.
   */
  async cancelInvitation(invitationId: string) {
    const { accountId } = TenantContext.current();
    const invitacion = await this.prisma.invitation.findFirst({
      where: { id: invitationId, accountId, role: { not: 'OWNER' }, acceptedAt: null, expiresAt: { gt: new Date() }, ...(TenantContext.current().permisos || TenantContext.current().role === 'MANAGER' ? { invitedById: TenantContext.current().userId } : {}) },
      select: { email: true, role: true },
    });
    if (!invitacion) throw new NotFoundException('Invitación no encontrada');
    // Si no venció ninguna, la aceptaron en ese mismo momento: no se anota una cancelación que no pasó.
    if ((await this.dejarSinEfecto(this.prisma, accountId, invitacion.email)) === 0) throw new NotFoundException('Invitación no encontrada');
    await this.audit.log('member.invitation_cancelled', 'Invitation', invitationId, { email: invitacion.email, role: invitacion.role });
  }

  /** Vence las invitaciones pendientes de ese correo en la cuenta: solo sirve el enlace más reciente. */
  private async dejarSinEfecto(db: Pick<PrismaService, 'invitation'>, accountId: string, email: string) {
    const { count } = await db.invitation.updateMany({ where: { accountId, email, role: { not: 'OWNER' }, acceptedAt: null, expiresAt: { gt: new Date() } }, data: { expiresAt: new Date() } });
    return count;
  }

  async updateMember(membershipId: string, pedido: { role?: AccountRole; isActive?: boolean; canManageTemplates?: boolean; canSendBroadcasts?: boolean; permisos?: PermisosPropios; channelIds?: string[] }) {
    const { permisos: propios, ...input } = pedido;
    if (propios) {
      if (input.role !== undefined && input.role !== 'ADVISOR') throw new BadRequestException('El rol Personalizado parte de un asesor');
      input.role = 'ADVISOR';
      input.canManageTemplates = propios.acciones.includes('plantillas');
      input.canSendBroadcasts = propios.acciones.includes('difusiones');
    }
    const { accountId } = TenantContext.current();
    const member = await this.prisma.membership.findFirst({ where: { id: membershipId, accountId } });
    if (!member) throw new NotFoundException('Miembro no encontrado');
    if (member.role === 'OWNER') throw new BadRequestException('No se puede cambiar al propietario');
    if (input.role === 'OWNER') throw new BadRequestException('Solo puede haber un propietario');
    // R43: otros módulos pueden oponerse al cambio de cargo (hoy, difusiones programadas o en curso de esa persona).
    if (input.role !== undefined && input.role !== member.role) {
      const blocker = await this.guards.roleChangeBlocker(accountId, member.userId);
      if (blocker) throw new ConflictException(blocker);
    }
    // A5 · Volver a activar a alguien también ocupa un lugar del equipo.
    if (input.isActive === true && !member.isActive) await this.limits?.asegurarCupo(accountId, 'users');
    const data: Prisma.MembershipUncheckedUpdateInput & typeof input = { ...input };
    const role = data.role ?? member.role;
    // El permiso de plantillas es para quien atiende: el observador no escribe y el administrador ya lo tiene por su rol.
    if (data.canManageTemplates && role === 'VIEWER') throw new BadRequestException('El observador no puede gestionar plantillas');
    if (role === 'VIEWER' && member.canManageTemplates) data.canManageTemplates = false;
    // Igual con difusiones: el observador nunca envía, y al pasar a observador pierde el permiso.
    if (data.canSendBroadcasts && role === 'VIEWER') throw new BadRequestException('El observador no puede usar difusiones');
    if (role === 'VIEWER' && member.canSendBroadcasts) data.canSendBroadcasts = false;
    // Gerente y asesor envían por defecto: quien pasa a serlo desde otro cargo recibe los dos permisos.
    const atiende = (r: AccountRole) => r === 'MANAGER' || r === 'ADVISOR';
    if (atiende(role) && !atiende(member.role)) {
      data.canManageTemplates ??= true;
      data.canSendBroadcasts ??= true;
    }
    if (input.channelIds) data.channelIds = await this.canalesDeLaCuenta(accountId, input.channelIds);
    // El administrador lo ve todo: no le queda una lista que vuelva a limitarlo sin que nadie la vea.
    if (role === 'ADMIN') data.channelIds = [];
    const antes = leerPermisos(member.permisos);
    if (propios) data.permisos = propios;
    // Elegir un rol fijo quita el Personalizado.
    else if (antes && pedido.role !== undefined) {
      data.permisos = Prisma.DbNull;
      // Vuelve a un rol fijo con lo que ese rol trae de fábrica, no con lo que dejaron los interruptores.
      data.canManageTemplates ??= atiende(pedido.role);
      data.canSendBroadcasts ??= atiende(pedido.role);
    }
    // Los dos interruptores sueltos de siempre, en una persona personalizada, cambian sus permisos.
    else if (antes && (pedido.canManageTemplates !== undefined || pedido.canSendBroadcasts !== undefined)) {
      const acciones = new Set(antes.acciones);
      for (const [permiso, valor] of [['plantillas', pedido.canManageTemplates], ['difusiones', pedido.canSendBroadcasts]] as const) {
        if (valor !== undefined) acciones[valor ? 'add' : 'delete'](permiso);
      }
      data.permisos = { ...antes, acciones: [...acciones] };
    }
    const updated = await this.prisma.membership.update({ where: { id: membershipId }, data });
    await this.audit.log('member.updated', 'Membership', membershipId, data);
    if (!updated.isActive || updated.role === 'VIEWER' || input.channelIds || input.role !== undefined) await this.guards.memberLeft(accountId, member.userId);
    if (!updated.isActive) this.bus?.emit(SESIONES_CERRADAS, { userId: member.userId });
    return updated;
  }

  /**
   * Saca a una persona de esta cuenta. Su usuario y lo que hizo se conservan (puede estar en otra cuenta o volver con una
   * invitación); sus chats sin resolver se sueltan como al desactivarla.
   */
  async removeMember(membershipId: string) {
    const { accountId, userId } = TenantContext.current();
    const member = await this.prisma.membership.findFirst({ where: { id: membershipId, accountId }, include: { user: { select: { name: true, email: true } } } });
    if (!member) throw new NotFoundException('Esa persona no es de este equipo');
    if (member.role === 'OWNER') throw new BadRequestException('No se puede eliminar al propietario');
    if (member.userId === userId) throw new BadRequestException('No puedes eliminarte a ti mismo');
    // Primero deja de atender: así el reparto que suelta sus chats ya no cuenta con ella.
    await this.prisma.membership.update({ where: { id: membershipId }, data: { isActive: false } });
    await this.guards.memberLeft(accountId, member.userId);
    await this.prisma.$transaction([
      this.prisma.pushSubscription.deleteMany({ where: { accountId, userId: member.userId } }),
      // Una invitación abierta a su correo, o hecha por ella, la dejaría volver a entrar. La de propietario la maneja la plataforma.
      // Se vencen, no se borran: siguen contando para el tope de correos.
      this.prisma.invitation.updateMany({ where: { accountId, acceptedAt: null, expiresAt: { gt: new Date() }, role: { not: 'OWNER' }, OR: [{ email: member.user.email.toLowerCase() }, { invitedById: member.userId }] }, data: { expiresAt: new Date() } }),
      this.prisma.membership.delete({ where: { id: membershipId } }),
    ]);
    // Sus pestañas abiertas salen de las salas de la cuenta; al reconectar ya no entran.
    this.bus?.emit(SESIONES_CERRADAS, { userId: member.userId });
    await this.audit.log('member.removed', 'Membership', membershipId, { name: member.user.name });
  }

  /** ¿Este miembro activo tiene el permiso de difusiones? Lo consulta el módulo de difusiones en cada acción. */
  async canSendBroadcasts(accountId: string, userId: string): Promise<boolean> {
    const member = await this.prisma.membership.findFirst({ where: { accountId, userId, isActive: true }, select: { canSendBroadcasts: true } });
    return Boolean(member?.canSendBroadcasts);
  }

  /** El miembro activo de una cuenta (rol y permiso de difusiones), o `null` si ya no lo es. Sirve para rehacer el alcance de quien creó algo. */
  memberOf(accountId: string, userId: string) {
    return this.prisma.membership.findFirst({ where: { accountId, userId, isActive: true }, select: { role: true, canSendBroadcasts: true } });
  }

  /**
   * Miembros ACTIVOS que pueden usar difusiones: propietario y administrador siempre; gerente y asesor solo con el permiso.
   * El observador nunca. Sirve para saber a quién avisar fuera de una petición (recibe la cuenta, no usa el contexto).
   */
  membersWithBroadcastAccess(accountId: string) {
    return this.prisma.membership.findMany({
      where: { accountId, isActive: true, OR: [{ role: { in: ['OWNER', 'ADMIN'] } }, { role: { in: ['MANAGER', 'ADVISOR'] }, canSendBroadcasts: true }] },
      select: { userId: true, role: true },
    });
  }

  async setPresence(presence: Presence) {
    const { accountId, userId } = TenantContext.current();
    await this.prisma.membership.update({
      where: { accountId_userId: { accountId, userId } },
      data: { presence, lastSeenAt: new Date() },
    });
    // Informes suma el tiempo conectado con estos cambios.
    const anterior = await this.prisma.presenceLog.findFirst({ where: { accountId, userId }, orderBy: { createdAt: 'desc' }, select: { presence: true } });
    if (anterior?.presence !== presence) await this.prisma.presenceLog.create({ data: { accountId, userId, presence } });
    this.realtime.toAccount(accountId, 'presence.updated', { userId, presence });
    this.bus?.emit(PRESENCIA_CAMBIADA, { accountId, userId, presence });
    return { presence };
  }

  /** Personas del equipo de la plataforma (administradores de plataforma), sin filtrar por cuenta: A7 les avisa del grupo de soporte. */
  async platformAdminIds(): Promise<string[]> {
    const filas = await this.prisma.user.findMany({ where: { isPlatformAdmin: true }, select: { id: true } });
    return filas.map((f) => f.id);
  }

  /** P4 · El dueño de la cuenta (el propietario activo más antiguo) y su WhatsApp, para avisarle desde el número de soporte. */
  async duenoDeCuenta(accountId: string): Promise<{ userId: string; whatsapp: string | null } | null> {
    const m = await this.prisma.membership.findFirst({
      where: { accountId, isActive: true, role: 'OWNER' },
      orderBy: { createdAt: 'asc' },
      select: { user: { select: { id: true, whatsapp: true } } },
    });
    return m ? { userId: m.user.id, whatsapp: m.user.whatsapp } : null;
  }

  /** P4 · Guarda (o quita, con null) el WhatsApp de la persona. Es suyo: solo toca su propia fila. El número ya viene validado. */
  async guardarNombre(userId: string, name: string) {
    await this.prisma.user.update({ where: { id: userId }, data: { name } });
    return { name };
  }

  /** Guarda (o quita, con null) la foto de la persona. Es suya: solo toca su propia fila. Ya viene validada. */
  async guardarFoto(userId: string, photo: string | null) {
    await this.prisma.user.update({ where: { id: userId }, data: { avatarUrl: photo } });
    return { avatarUrl: photo };
  }

  async guardarWhatsapp(userId: string, whatsapp: string | null) {
    await this.prisma.user.update({ where: { id: userId }, data: { whatsapp } });
    return { whatsapp };
  }

  /**
   * Quiénes entran en el reparto: asesores y gerentes. J3 · Solo si la cuenta no tiene ninguno, reciben el dueño y el
   * administrador, para que un negocio de una sola persona no quede con chats sin dueño.
   */
  async advisorsForRouting(accountId: string, channelId?: string) {
    const conRol = (roles: AccountRole[]) =>
      this.prisma.membership.findMany({
        where: { accountId, isActive: true, role: { in: roles } },
        select: { userId: true, presence: true, attentionScore: true, role: true, permisos: true, channelIds: true },
      });
    const equipo = await conRol(['ADVISOR', 'MANAGER']);
    const atienden = equipo.filter((m) => atiendeChats(m) && (!channelId || veElCanal(m, channelId)));
    return atienden.length ? atienden : conRol(['OWNER', 'ADMIN']);
  }

  /** Quién recibe lo que es de toda la cuenta y no de una persona (el recibo del pago): su propietario activo. Sin contexto de petición. */
  async propietarioDe(accountId: string): Promise<{ email: string; name: string } | null> {
    const fila = await this.prisma.membership.findFirst({ where: { accountId, role: 'OWNER', isActive: true }, select: { user: { select: { email: true, name: true } } } });
    return fila ? { email: fila.user.email, name: fila.user.name } : null;
  }

  /**
   * Miembros ACTIVOS de la cuenta, con su rol. Se puede acotar por personas y/o por roles. Para quien
   * necesita saber a quién avisar fuera de una petición (recibe la cuenta, no usa el contexto).
   */
  activeMembers(accountId: string, filter: { userIds?: string[]; roles?: AccountRole[] } = {}) {
    if (filter.userIds && filter.userIds.length === 0) return Promise.resolve([] as { userId: string; role: AccountRole; channelIds: string[] }[]);
    return this.prisma.membership.findMany({
      where: {
        accountId,
        isActive: true,
        ...(filter.userIds ? { userId: { in: filter.userIds } } : {}),
        ...(filter.roles ? { role: { in: filter.roles } } : {}),
      },
      select: { userId: true, role: true, channelIds: true },
    });
  }

  /**
   * J5 · Las cuentas donde una persona sigue activa, con su nombre. La usan los avisos al celular, que salen fuera de una petición:
   * por eso recibe la persona y no usa el contexto.
   */
  async accountsOfUser(userId: string): Promise<{ accountId: string; name: string }[]> {
    const rows = await this.prisma.membership.findMany({ where: { userId, isActive: true }, select: { accountId: true, account: { select: { name: true } } } });
    return rows.map((m) => ({ accountId: m.accountId, name: m.account.name }));
  }

  async adjustAttentionScore(accountId: string, userId: string, delta: number) {
    const m = await this.prisma.membership.findUnique({ where: { accountId_userId: { accountId, userId } } });
    if (!m) return;
    const score = Math.max(0, Math.min(100, m.attentionScore + delta));
    await this.prisma.membership.update({ where: { id: m.id }, data: { attentionScore: score } });
  }

  async namesById(accountId: string, ids: string[]) {
    if (!ids.length) return new Map<string, string>();
    const users = await this.prisma.user.findMany({
      where: { id: { in: ids }, memberships: { some: { accountId } } },
      select: { id: true, name: true },
    });
    return new Map(users.map((u) => [u.id, u.name]));
  }
}
