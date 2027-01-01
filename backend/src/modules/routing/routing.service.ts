import { canalesDe, veElCanal } from '../../common/context/canales.js';
import { puede } from '../../common/context/permisos.js';
import { TeamsService } from '../teams/teams.service.js';
import { BadRequestException, Injectable, Logger, type OnModuleInit, ForbiddenException } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { InjectQueue } from '@nestjs/bullmq';
import type { Queue } from 'bullmq';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { RealtimeService } from '../../infrastructure/realtime/realtime.service.js';
import { EventsService } from '../events/events.service.js';
import { InboxService } from '../inbox/inbox.service.js';
import { UsersService } from '../users/users.service.js';
import { IdentityService } from '../identity/identity.service.js';
import { PipelineService } from '../pipeline/pipeline.service.js';
import { TasksService } from '../tasks/tasks.service.js';
import { TenantContext } from '../../common/context/tenant-context.js';
import { onDomain, type DomainEventEnvelope } from '../events/domain-events.js';
import type { AssignmentReason } from '../../generated/prisma/client.js';
import { pickAdvisor } from './pick-advisor.js';
import { enVersionBasica } from '../tenancy/version-basica.js';
import { textoDeAsignacion } from './nota-de-asignacion.js';
import { PRESENCIA_CAMBIADA, type CambioDePresencia } from '../../infrastructure/realtime/presencia.js';
import { enHorario, ESPERA_POR_AUSENCIA_MS, leerReglas, type ReglasDeReparto } from './reglas-de-reparto.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { MemberChangeGuards } from '../users/member-change-guards.js';

export const SLA_QUEUE = 'sla';

/** Cuánto pesa cada hecho en el puntaje de atención (0-100). */
export const ATTENTION = { onTime: +1, breach: -10 } as const;

export interface HandoffInput {
  reason: string;
  summary?: string;
  /** La persona elegida para atenderlo; sin ella lo decide el reparto. */
  toUserId?: string;
}

@Injectable()
export class RoutingService implements OnModuleInit {
  private readonly logger = new Logger(RoutingService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeService,
    private readonly events: EventsService,
    private readonly inbox: InboxService,
    private readonly users: UsersService,
    private readonly identity: IdentityService,
    private readonly pipeline: PipelineService,
    private readonly tasks: TasksService,
    @InjectQueue(SLA_QUEUE) private readonly slaQueue: Queue,
    // Con valor por defecto: las pruebas que arman el servicio a mano no necesitan pasarlo.
    private readonly guards: MemberChangeGuards = new MemberChangeGuards(),
    private readonly teams: TeamsService = new TeamsService(prisma),
  ) {}

  onModuleInit() {
    this.guards.registerLeaveHandler((accountId, userId) => this.soltarChatsDe(accountId, userId));
  }

  /** Quien deja de atender no se queda con clientes esperando: sus chats sin resolver se reparten o quedan «Sin asignar». */
  async soltarChatsDe(accountId: string, userId: string) {
    const m = await this.prisma.membership.findUnique({ where: { accountId_userId: { accountId, userId } }, select: { role: true, isActive: true, channelIds: true } });
    // Las pestañas abiertas de cualquier miembro activo, observadores incluidos, toman sus canales de ahora.
    const limite = m?.isActive ? canalesDe(m) : undefined;
    if (m?.isActive) await this.realtime.ponerCanales(userId, accountId, limite);
    // Quien sigue atendiendo solo suelta los chats de los canales que ya no ve; el resto los suelta todos.
    const sigue = !!m && m.isActive && m.role !== 'VIEWER';
    if (sigue && !limite) return;
    const canales = sigue ? limite : undefined;
    for (const id of await this.inbox.sinResolverDe(accountId, userId, canales)) {
      // Uno que falle no deja a los demás con quien ya no atiende.
      await this.pasarAOtro(accountId, id, userId).catch((e) => this.logger.error(`No se pudo soltar el chat ${id}: ${e instanceof Error ? e.message : 'error'}`));
    }
  }

  private async pasarAOtro(accountId: string, conversationId: string, deQuien: string) {
    const nuevo = await this.autoAssign(accountId, conversationId, 'COVERAGE', [deQuien], deQuien);
    if (!nuevo) await this.assign(accountId, conversationId, null, 'COVERAGE', { fromUserId: deQuien });
    return nuevo;
  }

  /** Quién atiende el chat de verdad: si quien lo tenía ya no atiende, lo pasa a otro (o lo deja sin asignar). */
  private async vigente(accountId: string, conversationId: string, assigneeId: string | null) {
    if (!assigneeId || !(await this.users.yaNoAtiende(accountId, assigneeId))) return assigneeId;
    return this.pasarAOtro(accountId, conversationId, assigneeId);
  }

  private async atiendeElCanal(accountId: string, userId: string, canal: string) {
    const m = await this.prisma.membership.findUnique({ where: { accountId_userId: { accountId, userId } }, select: { role: true, channelIds: true } });
    return !m || veElCanal(m, canal);
  }

  /** Asignación manual desde la bandeja. */
  async assignManual(conversationId: string, userId: string | null) {
    const scope = TenantContext.current();
    const conversation = await this.inbox.get(conversationId);
    // Sin «asignar chats» solo se toma lo libre (o lo que ya es suyo): no se le quita a un compañero.
    if (scope.permisos && !puede(scope, 'asignar', false) && conversation.assigneeId && conversation.assigneeId !== scope.userId) throw new ForbiddenException('Tu rol no permite quitarle el chat a otra persona');
    // Tomarlo uno mismo siempre vale (quien entra como agencia no es miembro); a otra persona, solo si atiende en esta cuenta.
    if (userId && userId !== scope.userId && !(await this.users.puedeRecibirTareas(scope.accountId, userId))) {
      throw new BadRequestException('Esa persona no puede recibir chats');
    }
    return this.assign(scope.accountId, conversationId, userId, 'MANUAL', { fromUserId: conversation.assigneeId });
  }

  async assign(
    accountId: string,
    conversationId: string,
    toUserId: string | null,
    reason: AssignmentReason,
    extra: { fromUserId?: string | null; overdueSeconds?: number; deEquipo?: boolean } = {},
  ) {
    // Quién lo tenía de verdad antes de este cambio (para la nota del chat).
    // Si esta lectura falla no se inventa la nota (undefined = se desconoce), pero la asignación sigue.
    let tenia: string | null | undefined;
    let canal: string | undefined;
    try {
      const antes = await this.inbox.findForSystem(accountId, conversationId);
      tenia = antes?.assigneeId ?? null;
      canal = antes?.channelId;
    } catch {
      tenia = undefined;
    }
    // Nadie recibe un chat de un canal que no ve, venga de quien venga la asignación.
    if (toUserId && canal && !(await this.atiendeElCanal(accountId, toUserId, canal))) throw new BadRequestException('Esa persona no atiende este canal');
    const fromPresence = extra.fromUserId
      ? (await this.prisma.membership.findUnique({ where: { accountId_userId: { accountId, userId: extra.fromUserId } }, select: { presence: true } }))?.presence
      : undefined;
    // Registro inmutable para auditoría.
    await this.prisma.assignmentLog.create({
      data: { accountId, conversationId, fromUserId: extra.fromUserId ?? null, toUserId, reason, overdueSeconds: extra.overdueSeconds, fromPresence },
    });
    const conversation = await this.inbox.updateForSystem(accountId, conversationId, { assigneeId: toUserId });
    if (toUserId) {
      await this.identity.setOwner(conversation.personId, toUserId);
      await this.pipeline.setOwnerForConversation(accountId, conversationId, toUserId);
      // El turno del negocio no se mueve con lo que se reparte dentro de un equipo (que lleva el suyo).
      if (!extra.deEquipo) {
        await this.prisma.routingState.upsert({
          where: { accountId },
          create: { accountId, lastAssignedUserId: toUserId },
          update: { lastAssignedUserId: toUserId },
        });
      }
      this.realtime.toUser(toUserId, 'notification', {
        kind: 'assigned',
        title: 'Nueva conversación asignada',
        body: conversation.person.name ?? 'Contacto sin nombre',
        conversationId,
      });
    }
    if (tenia !== undefined) await this.dejarNotaDeAsignacion(accountId, conversationId, tenia, toUserId, reason);
    await this.events.publish(accountId, 'conversation.assigned', { conversationId, toUserId, fromUserId: extra.fromUserId ?? null, reason });
    return conversation;
  }

  /** Deja en el chat una nota del sistema de quién lo atiende ahora. Si falla, la asignación sigue valiendo. */
  private async dejarNotaDeAsignacion(accountId: string, conversationId: string, antes: string | null, despues: string | null, motivo: AssignmentReason) {
    try {
      const actor = motivo === 'MANUAL' ? (TenantContext.current().userId ?? null) : null;
      const ids = [antes, despues, actor].filter((id): id is string => !!id);
      const nombres = await this.users.namesById(accountId, ids);
      const texto = textoDeAsignacion({ motivo, antes, despues, actor, nombre: (id) => nombres.get(id) ?? 'Alguien del equipo' });
      if (texto) await this.inbox.addSystemNote(accountId, conversationId, texto, 'SYSTEM', { kind: 'assignment' });
    } catch (e) {
      this.logger.warn(`No se pudo dejar la nota de asignación: ${e instanceof Error ? e.name : 'error'}`);
    }
  }

  /** Cómo reparte este equipo (sin reglas propias, como el negocio) o, sin equipo, el negocio. Con la zona horaria, para el horario. */
  private async reglasDe(accountId: string, teamId?: string | null): Promise<{ reglas: ReglasDeReparto; zona: string }> {
    const [cuenta, equipo] = await Promise.all([
      this.prisma.account.findUnique({ where: { id: accountId }, select: { routingRules: true, timezone: true } }),
      teamId ? this.teams.deLaCuenta(accountId, teamId) : null,
    ]);
    return { reglas: leerReglas(equipo?.routingRules ?? cuenta?.routingRules), zona: cuenta?.timezone ?? 'America/Bogota' };
  }

  async reglas(): Promise<ReglasDeReparto> {
    return (await this.reglasDe(TenantContext.current().accountId)).reglas;
  }

  async guardarReglas(reglas: ReglasDeReparto): Promise<ReglasDeReparto> {
    const { accountId } = TenantContext.current();
    if (reglas.siNadie) await this.teams.exigir(accountId, reglas.siNadie);
    await this.prisma.account.update({ where: { id: accountId }, data: { routingRules: reglas as unknown as Prisma.InputJsonValue } });
    return reglas;
  }

  /** Las reglas propias de un equipo; `null` = como el negocio. */
  async guardarReglasDeEquipo(teamId: string, reglas: ReglasDeReparto | null) {
    const { accountId } = TenantContext.current();
    if (reglas?.siNadie) await this.teams.exigir(accountId, reglas.siNadie);
    await this.teams.guardarReglas(accountId, teamId, reglas as unknown as Prisma.InputJsonValue | null);
    return { reglas };
  }

  /** Borra el equipo y lo quita de donde estaba como respaldo: si no, esas reglas no se podrían volver a guardar. */
  async borrarEquipo(teamId: string) {
    const { accountId } = TenantContext.current();
    await this.teams.borrar(teamId);
    const negocio = (await this.reglasDe(accountId)).reglas;
    if (negocio.siNadie === teamId) {
      await this.prisma.account.update({ where: { id: accountId }, data: { routingRules: { ...negocio, siNadie: null } as unknown as Prisma.InputJsonValue } });
    }
    await this.teams.quitarRespaldo(accountId, teamId);
  }

  /** El equipo del chat. Sin uno puesto, el que atiende su canal (y queda anotado en el chat). */
  private async equipoDelChat(accountId: string, conversationId: string): Promise<string | null> {
    const chat = await this.inbox.findForSystem(accountId, conversationId);
    if (!chat) return null;
    if (chat.teamId) return chat.teamId;
    const equipo = await this.teams.deCanal(accountId, chat.channelId);
    if (!equipo) return null;
    await this.inbox.updateForSystem(accountId, conversationId, { teamId: equipo.id });
    return equipo.id;
  }

  /** A quién de un equipo (o del negocio) le tocaría ahora mismo, con esas reglas. */
  private async aQuienLeToca(accountId: string, teamId: string | null, reglas: ReglasDeReparto, zona: string, exclude: string[], canal?: string | null) {
    // «El primero que responde» y «a mano» no reparten solos; fuera de horario el chat espera.
    if (reglas.modo === 'primero' || reglas.modo === 'mano' || !enHorario(reglas.horario, new Date(), zona)) return null;
    const [candidates, load, ultimo] = await Promise.all([
      teamId ? this.teams.candidatos(accountId, teamId) : this.users.advisorsForRouting(accountId, canal ?? undefined),
      this.inbox.openLoadByUser(accountId),
      teamId
        ? this.teams.deLaCuenta(accountId, teamId).then((e) => e?.lastAssignedUserId)
        : this.prisma.routingState.findUnique({ where: { accountId } }).then((s) => s?.lastAssignedUserId),
    ]);
    const conCanal = canal ? candidates.filter((m) => veElCanal(m, canal)) : candidates;
    // El turno es uno solo: si le tocó a alguien que no ve este canal, se sigue desde el último que sí para no saltarse a nadie.
    let turno = ultimo;
    if (canal && turno && !conCanal.some((m) => m.userId === turno)) {
      const antes = await this.prisma.assignmentLog.findFirst({ where: { accountId, toUserId: { in: conCanal.map((m) => m.userId) } }, orderBy: { createdAt: 'desc' }, select: { toUserId: true } });
      turno = antes?.toUserId ?? turno;
    }
    return pickAdvisor(conCanal, {
      load,
      lastAssignedUserId: turno,
      exclude: [...exclude, ...reglas.noReciben],
      modo: reglas.modo,
      soloConectados: reglas.soloConectados,
      tope: reglas.tope,
    });
  }

  /** Elige a quién le toca según las reglas. Sin nadie (o si no se reparte solo): queda «Sin asignar», sin subir en la lista. */
  async autoAssign(accountId: string, conversationId: string, reason: AssignmentReason, exclude: string[] = [], fromUserId?: string | null, overdueSeconds?: number) {
    let teamId = await this.equipoDelChat(accountId, conversationId);
    const { reglas, zona } = await this.reglasDe(accountId, teamId);
    const canal = (await this.inbox.findForSystem(accountId, conversationId))?.channelId;
    let userId = await this.aQuienLeToca(accountId, teamId, reglas, zona, exclude, canal);
    // Sin nadie disponible, las reglas pueden pasar el chat a un equipo de respaldo (un solo salto).
    const respaldo = !userId && reglas.siNadie && reglas.siNadie !== teamId && (reglas.modo === 'turnos' || reglas.modo === 'menos') ? await this.teams.deLaCuenta(accountId, reglas.siNadie) : null;
    if (respaldo) {
      const del = await this.reglasDe(accountId, respaldo.id);
      userId = await this.aQuienLeToca(accountId, respaldo.id, del.reglas, del.zona, exclude, canal);
      if (userId) {
        teamId = respaldo.id;
        await this.inbox.updateForSystem(accountId, conversationId, { teamId });
        await this.inbox.addSystemNote(accountId, conversationId, `🔁 Sin nadie disponible: el chat pasó al equipo ${respaldo.name}.`);
      }
    }
    if (!userId) return null;
    await this.assign(accountId, conversationId, userId, reason, { fromUserId, overdueSeconds, deEquipo: !!teamId });
    if (teamId) await this.teams.anotarTurno(accountId, teamId, userId);
    return userId;
  }

  /** Alguien pasa el chat a un equipo (o se lo quita). Si quien lo tiene es de ese equipo, lo conserva; si no, se reparte. */
  async pasarAEquipo(conversationId: string, teamId: string | null) {
    const { accountId, userId: actor } = TenantContext.current();
    const chat = await this.inbox.get(conversationId);
    const equipo = teamId ? await this.teams.exigir(accountId, teamId) : null;
    await this.inbox.updateForSystem(accountId, conversationId, { teamId });
    if (!equipo) return { teamId: null, assigneeId: chat.assigneeId };
    const quien = (await this.users.namesById(accountId, [actor])).get(actor) ?? 'Alguien del equipo';
    await this.inbox.addSystemNote(accountId, conversationId, `👥 ${quien} pasó el chat al equipo ${equipo.name}.`, 'SYSTEM', { kind: 'assignment' });
    const miembros = await this.teams.candidatos(accountId, equipo.id);
    if (chat.assigneeId && miembros.some((m) => m.userId === chat.assigneeId)) return { teamId, assigneeId: chat.assigneeId };
    let assigneeId = await this.autoAssign(accountId, conversationId, 'MANUAL', chat.assigneeId ? [chat.assigneeId] : [], chat.assigneeId);
    if (!assigneeId) {
      if (chat.assigneeId) await this.assign(accountId, conversationId, null, 'MANUAL', { fromUserId: chat.assigneeId });
      // El cliente queda a la espera de alguien del equipo nuevo.
      if (chat.status === 'OPEN' && !chat.awaitingSince) await this.inbox.updateForSystem(accountId, conversationId, { awaitingSince: new Date() });
      await this.dejarEnEspera(accountId, conversationId);
      assigneeId = null;
    } else {
      await this.reiniciarReloj(accountId, chat);
    }
    return { teamId, assigneeId };
  }

  /**
   * El agente de IA pasa la conversación a una persona: nota interna con el resumen,
   * asesor asignado, siguiente acción programada y reloj de SLA corriendo.
   */
  async handoff(accountId: string, conversationId: string, input: HandoffInput): Promise<{ tareaId: string } | undefined> {
    const conversation = await this.inbox.findForSystem(accountId, conversationId);
    if (!conversation) return;
    await this.inbox.updateForSystem(accountId, conversationId, {
      status: 'OPEN',
      aiState: 'HANDED_OFF',
      // El cliente queda esperando a una persona, corran o no los tiempos de respuesta.
      awaitingSince: conversation.awaitingSince ?? new Date(),
      summary: input.summary ?? conversation.summary ?? undefined,
    });
    await this.inbox.addSystemNote(
      accountId,
      conversationId,
      `🤝 Paso a asesor · Motivo: ${input.reason}${input.summary ? `\n\n${input.summary}` : ''}`,
      'AI',
    );
    // Si piden a alguien que no ve este canal, el chat se reparte como si no se hubiera pedido a nadie.
    const pedido = input.toUserId && (await this.atiendeElCanal(accountId, input.toUserId, conversation.channelId)) ? input.toUserId : undefined;
    let assignee = pedido ?? (await this.vigente(accountId, conversationId, conversation.assigneeId));
    if (pedido && pedido !== conversation.assigneeId) await this.assign(accountId, conversationId, pedido, 'HANDOFF', { fromUserId: conversation.assigneeId });
    if (!assignee) {
      assignee = await this.autoAssign(accountId, conversationId, 'HANDOFF');
      if (!assignee) await this.dejarEnEspera(accountId, conversationId);
    }
    await this.startSla(accountId, conversationId, conversation.firstResponseAt === null);
    let tareaId: string | undefined;
    // J3 · Sin la pantalla de Seguimientos en el plan no se crea uno que nadie podría ver ni cerrar.
    if (assignee && !(await enVersionBasica(this.prisma, accountId))) {
      const tarea = await this.tasks.createForSystem(accountId, {
        title: 'Responder al cliente que pasó Redzy',
        dueAt: new Date(Date.now() + 5 * 60_000),
        conversationId,
        personId: conversation.personId,
        assigneeId: assignee,
        isNextAction: true,
        suggestedByAi: true,
        reason: input.reason,
      });
      tareaId = tarea.id;
    }
    await this.events.publish(accountId, 'conversation.handoff', { conversationId, reason: input.reason, assigneeId: assignee, summary: input.summary ?? null });
    return tareaId ? { tareaId } : undefined;
  }

  /** El chat quedó sin responsable: se dice por qué en el chat y se avisa a quien le toca tomarlo. */
  private async dejarEnEspera(accountId: string, conversationId: string) {
    const teamId = (await this.inbox.findForSystem(accountId, conversationId))?.teamId ?? null;
    const { reglas, zona } = await this.reglasDe(accountId, teamId);
    const texto = !enHorario(reglas.horario, new Date(), zona)
      ? '🕓 Fuera del horario del equipo: el chat quedó sin asignar.'
      : reglas.modo === 'primero'
        ? '🙋 El chat quedó sin asignar: lo toma quien responda primero.'
        : reglas.modo === 'mano'
          ? '✋ El chat quedó sin asignar: espera a que alguien lo asigne.'
          : '🕓 No había nadie disponible: el chat quedó sin asignar.';
    await this.inbox.addSystemNote(accountId, conversationId, texto);
    if (reglas.modo !== 'primero' && reglas.modo !== 'mano') return;
    const equipo = await this.prisma.membership.findMany({
      where: {
        accountId,
        isActive: true,
        // A mano avisa a quienes asignan; el primero que responde, a todos los que reciben.
        role: { in: reglas.modo === 'mano' ? ['OWNER', 'ADMIN', 'MANAGER'] : ['OWNER', 'ADMIN', 'MANAGER', 'ADVISOR'] },
        userId: { notIn: reglas.modo === 'primero' ? reglas.noReciben : [] },
        // Con equipo, se avisa a su gente; «a mano», además, a quienes asignan.
        ...(teamId && reglas.modo === 'primero' ? { teams: { some: { teamId } } } : {}),
      },
      select: { userId: true, role: true, channelIds: true },
    });
    const canal = (await this.inbox.findForSystem(accountId, conversationId))?.channelId;
    for (const m of equipo.filter((x) => !canal || veElCanal(x, canal))) {
      this.realtime.toUser(m.userId, 'notification', { kind: 'unassigned', title: 'Chat sin responsable', body: 'Hay un cliente esperando a que alguien lo tome.', conversationId });
    }
  }

  /** Un chat que acaba de entrar: se reparte si la cuenta lo pidió. */
  private async repartirNuevo(accountId: string, conversationId: string) {
    const conversation = await this.inbox.findForSystem(accountId, conversationId);
    if (!conversation || conversation.status === 'RESOLVED') return;
    const { reglas } = await this.reglasDe(accountId, await this.equipoDelChat(accountId, conversationId));
    // Vuelve un cliente y hereda a su responsable: la cuenta puede preferir repartirlo otra vez.
    const otraVez = reglas.alVolver === 'repartir' && !!conversation.assigneeId;
    // `awaitingSince` solo está puesto si la IA no va a contestar: sin responsable, es para una persona.
    const esperaPersona = reglas.repartirNuevos && !conversation.assigneeId && !!conversation.awaitingSince;
    if (!otraVez && !esperaPersona) return;
    if (!(await this.autoAssign(accountId, conversationId, 'ROUND_ROBIN')) || !conversation.awaitingSince) return;
    // En modo entrenamiento el chat sigue en manos de Redzy para que proponga la respuesta.
    if (await this.inbox.redzySoloPropone(accountId, conversation)) return;
    // La IA no lo va a contestar y ya tiene persona: queda abierto, con su reloj, como una entrega.
    await this.inbox.updateForSystem(accountId, conversationId, { status: 'OPEN' });
    await this.startSla(accountId, conversationId, conversation.firstResponseAt === null);
  }

  /** Quien se ausenta: si la cuenta lo pidió, a los pocos minutos sus chats esperando pasan a otra persona. */
  @OnEvent(PRESENCIA_CAMBIADA)
  async onPresencia({ accountId, userId, presence }: CambioDePresencia) {
    try {
      const jobId = `ausente_${accountId}_${userId}`;
      await this.slaQueue.remove(jobId);
      if (presence === 'ONLINE' || !(await this.algunaPasa(accountId, userId))) return;
      await this.slaQueue.add('ausente', { accountId, userId }, { delay: ESPERA_POR_AUSENCIA_MS, jobId, removeOnComplete: true, removeOnFail: 500 });
    } catch (e) {
      this.logger.warn(`No se pudo programar el paso de chats por ausencia: ${e instanceof Error ? e.name : 'error'}`);
    }
  }

  /** ¿Las reglas del negocio o las de alguno de sus equipos pasan los chats de quien se ausenta? */
  private async algunaPasa(accountId: string, userId: string) {
    const equipos = await this.teams.delUsuario(accountId, userId);
    for (const teamId of [null, ...equipos.map((e) => e.id)]) {
      if ((await this.reglasDe(accountId, teamId)).reglas.alDesconectarse === 'pasa') return true;
    }
    return false;
  }

  /** Pasó la espera y sigue ausente: sus chats sin responder cambian de manos. Si no hay a quién, los conserva. */
  async pasarPorAusencia(accountId: string, userId: string) {
    if (!(await this.algunaPasa(accountId, userId))) return;
    const miembro = await this.prisma.membership.findUnique({ where: { accountId_userId: { accountId, userId } }, select: { presence: true } });
    if (!miembro || miembro.presence === 'ONLINE') return;
    for (const id of await this.inbox.sinResponderDe(accountId, userId)) {
      await this.pasarConRelojNuevo(accountId, id, userId).catch((e) => this.logger.error(`No se pudo pasar el chat ${id}: ${e instanceof Error ? e.message : 'error'}`));
    }
  }

  /** Quien recibe un chat de un ausente empieza a contar de cero: no se le cobra la espera del otro. */
  private async pasarConRelojNuevo(accountId: string, conversationId: string, deQuien: string) {
    const antes = await this.inbox.findForSystem(accountId, conversationId);
    // Cada chat sigue las reglas de su equipo.
    if ((await this.reglasDe(accountId, antes?.teamId)).reglas.alDesconectarse !== 'pasa') return;
    if (!(await this.autoAssign(accountId, conversationId, 'COVERAGE', [deQuien], deQuien))) return;
    if (antes) await this.reiniciarReloj(accountId, antes);
  }

  /** El reloj de respuesta empieza de cero para quien acaba de recibir el chat. */
  private async reiniciarReloj(accountId: string, antes: { id: string; status: string; slaDueAt: Date | null; firstResponseAt: Date | null }) {
    if (antes.status !== 'OPEN' || !antes.slaDueAt) return;
    // Con los tiempos apagados quedan relojes viejos guardados: tocarlos borraría que el cliente sigue esperando.
    const cuenta = await this.prisma.account.findUnique({ where: { id: accountId }, select: { slaEnabled: true } });
    if (cuenta?.slaEnabled === false) return;
    await this.inbox.updateForSystem(accountId, antes.id, { slaDueAt: null, awaitingSince: null });
    await this.startSla(accountId, antes.id, antes.firstResponseAt === null);
  }

  /** Arranca (o mantiene) el reloj de respuesta humana. */
  async startSla(accountId: string, conversationId: string, isNewLead: boolean) {
    const account = await this.prisma.account.findUniqueOrThrow({
      where: { id: accountId },
      select: { slaEnabled: true, slaNewLeadMinutes: true, slaOngoingMinutes: true },
    });
    // Con los tiempos de respuesta apagados no corre ningún reloj.
    if (account.slaEnabled === false) return;
    const conversation = await this.inbox.findForSystem(accountId, conversationId);
    if (!conversation || conversation.status !== 'OPEN') return;
    const awaitingSince = conversation.awaitingSince ?? new Date();
    if (conversation.slaDueAt && conversation.awaitingSince) return; // ya corre
    const minutes = isNewLead ? account.slaNewLeadMinutes : account.slaOngoingMinutes;
    // Desde que arranca el reloj: una espera de antes, sin nadie a cargo, no se le cobra a quien acaba de recibir el chat.
    const slaDueAt = new Date(Date.now() + minutes * 60_000);
    await this.inbox.updateForSystem(accountId, conversationId, { awaitingSince, slaDueAt });
    const jobId = `sla_${conversationId}_${awaitingSince.getTime()}`;
    // El reloj no corría, así que un aviso de esta misma espera que siga en cola es de antes: BullMQ no lo reemplaza solo.
    await this.slaQueue.remove(jobId);
    await this.slaQueue.add(
      'check',
      { accountId, conversationId, awaitingSince: awaitingSince.toISOString() },
      { delay: Math.max(0, slaDueAt.getTime() - Date.now()), jobId, removeOnComplete: true, removeOnFail: 500 },
    );
  }

  /** Vence el tiempo máximo: pasa a otro asesor conectado y deja el registro. */
  async checkSla(accountId: string, conversationId: string, awaitingSinceIso: string) {
    // Un aviso que ya estaba en cola no reasigna nada si la cuenta apagó los tiempos de respuesta.
    const account = await this.prisma.account.findUnique({ where: { id: accountId }, select: { slaEnabled: true } });
    if (account?.slaEnabled === false) return;
    const conversation = await this.inbox.findForSystem(accountId, conversationId);
    if (!conversation?.awaitingSince || conversation.status !== 'OPEN') return;
    if (conversation.awaitingSince.toISOString() !== awaitingSinceIso) return; // ya respondieron
    const overdueSeconds = Math.round((Date.now() - (conversation.slaDueAt?.getTime() ?? Date.now())) / 1000);
    const previous = conversation.assigneeId;
    if (previous) await this.users.adjustAttentionScore(accountId, previous, ATTENTION.breach);
    await this.events.publish(accountId, 'sla.breached', { conversationId, userId: previous, overdueSeconds });

    const next = await this.autoAssign(accountId, conversationId, 'SLA_BREACH', previous ? [previous] : [], previous, overdueSeconds);
    if (next) {
      // La nota de quién lo atiende ahora ya la deja `assign`.
      // El reloj vuelve a correr para el nuevo dueño.
      await this.inbox.updateForSystem(accountId, conversationId, { slaDueAt: null, awaitingSince: null });
      await this.startSla(accountId, conversationId, conversation.firstResponseAt === null);
    } else {
      if (!previous) await this.inbox.addSystemNote(accountId, conversationId, '⏱️ Respuesta vencida y no hay nadie disponible: el chat sigue sin asignar.');
      // Nadie disponible: el aviso sube al gerente.
      const managers = await this.prisma.membership.findMany({ where: { accountId, role: { in: ['MANAGER', 'ADMIN', 'OWNER'] }, isActive: true }, select: { userId: true, role: true, channelIds: true } });
      for (const m of managers.filter((x) => veElCanal(x, conversation.channelId))) {
        this.realtime.toUser(m.userId, 'notification', {
          kind: 'sla_escalated',
          title: 'Conversación sin respuesta',
          body: `${conversation.person.name ?? 'Un cliente'} lleva esperando más del tiempo máximo y no hay nadie más disponible.`,
          conversationId,
        });
      }
    }
  }

  /** Mensaje entrante en una conversación humana: corre el SLA. */
  @OnEvent(onDomain('message.received'))
  async onMessageReceived(e: DomainEventEnvelope<{ conversationId: string; humanHandling: boolean; isNewConversation: boolean }>) {
    if (e.payload.isNewConversation) await this.repartirNuevo(e.accountId, e.payload.conversationId).catch((err) => this.logger.error(err));
    if (!e.payload.humanHandling) return;
    // Un chat reabierto o heredado puede traer a alguien que ya no atiende.
    const conversation = await this.inbox.findForSystem(e.accountId, e.payload.conversationId);
    if (conversation) await this.vigente(e.accountId, conversation.id, conversation.assigneeId).catch((err) => this.logger.error(err));
    await this.startSla(e.accountId, e.payload.conversationId, false).catch((err) => this.logger.error(err));
  }

  /** Respuesta humana dentro del tiempo: sube el puntaje de atención. */
  @OnEvent(onDomain('message.sent'))
  async onMessageSent(e: DomainEventEnvelope<{ conversationId: string; senderType: string; userId?: string; tomado?: boolean; respondedWithinSla?: boolean | null }>) {
    if (e.payload.tomado && e.payload.userId) await this.quedarseSiEsElPrimero(e.accountId, e.payload.conversationId, e.payload.userId).catch((err) => this.logger.error(err));
    if (e.payload.senderType === 'USER' && e.payload.userId && e.payload.respondedWithinSla) {
      await this.users.adjustAttentionScore(e.accountId, e.payload.userId, ATTENTION.onTime);
    }
  }

  /** «El primero que responde»: quien tomó el chat al contestar queda como su responsable en todas partes (contacto, embudo e historial). */
  private async quedarseSiEsElPrimero(accountId: string, conversationId: string, userId: string) {
    const conversation = await this.inbox.findForSystem(accountId, conversationId);
    if ((await this.reglasDe(accountId, conversation?.teamId)).reglas.modo !== 'primero') return;
    if (!conversation || conversation.assigneeId !== userId || !(await this.users.puedeRecibirTareas(accountId, userId))) return;
    await this.assign(accountId, conversationId, userId, 'MANUAL');
  }

  async assignmentLog(conversationId?: string) {
    const { accountId } = TenantContext.current();
    const filas = await this.prisma.assignmentLog.findMany({
      where: { accountId, ...(conversationId ? { conversationId } : {}) },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    const nombres = await this.users.namesById(accountId, [...new Set(filas.flatMap((f) => [f.fromUserId, f.toUserId]).filter((id): id is string => !!id))]);
    const nombre = (id: string | null) => (id ? (nombres.get(id) ?? 'Alguien del equipo') : null);
    return filas.map((f) => ({ ...f, fromName: nombre(f.fromUserId), toName: nombre(f.toUserId) }));
  }
}
