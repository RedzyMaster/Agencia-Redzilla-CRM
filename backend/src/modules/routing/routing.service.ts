import { BadRequestException, Injectable, Logger, type OnModuleInit } from '@nestjs/common';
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
import { MemberChangeGuards } from '../users/member-change-guards.js';

export const SLA_QUEUE = 'sla';

/** Cuánto pesa cada hecho en el puntaje de atención (0-100). */
export const ATTENTION = { onTime: +1, breach: -10 } as const;

export interface HandoffInput {
  reason: string;
  summary?: string;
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
  ) {}

  onModuleInit() {
    this.guards.registerLeaveHandler((accountId, userId) => this.soltarChatsDe(accountId, userId));
  }

  /** Quien deja de atender no se queda con clientes esperando: sus chats sin resolver se reparten o quedan «Sin asignar». */
  async soltarChatsDe(accountId: string, userId: string) {
    for (const id of await this.inbox.sinResolverDe(accountId, userId)) {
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

  /** Asignación manual desde la bandeja. */
  async assignManual(conversationId: string, userId: string | null) {
    const scope = TenantContext.current();
    const conversation = await this.inbox.get(conversationId);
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
    extra: { fromUserId?: string | null; overdueSeconds?: number } = {},
  ) {
    // Quién lo tenía de verdad antes de este cambio (para la nota del chat).
    // Si esta lectura falla no se inventa la nota (undefined = se desconoce), pero la asignación sigue.
    let tenia: string | null | undefined;
    try {
      tenia = (await this.inbox.findForSystem(accountId, conversationId))?.assigneeId ?? null;
    } catch {
      tenia = undefined;
    }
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
      await this.prisma.routingState.upsert({
        where: { accountId },
        create: { accountId, lastAssignedUserId: toUserId },
        update: { lastAssignedUserId: toUserId },
      });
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

  /** Elige asesor conectado por turno, carga y puntaje. Sin nadie conectado: queda «Sin asignar», sin subir en la lista. */
  async autoAssign(accountId: string, conversationId: string, reason: AssignmentReason, exclude: string[] = [], fromUserId?: string | null, overdueSeconds?: number) {
    const [candidates, load, state] = await Promise.all([
      this.users.advisorsForRouting(accountId),
      this.inbox.openLoadByUser(accountId),
      this.prisma.routingState.findUnique({ where: { accountId } }),
    ]);
    const userId = pickAdvisor(candidates, { load, lastAssignedUserId: state?.lastAssignedUserId, exclude });
    if (!userId) return null;
    await this.assign(accountId, conversationId, userId, reason, { fromUserId, overdueSeconds });
    return userId;
  }

  /**
   * El agente de IA pasa la conversación a una persona: nota interna con el resumen,
   * asesor asignado, siguiente acción programada y reloj de SLA corriendo.
   */
  async handoff(accountId: string, conversationId: string, input: HandoffInput) {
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
    let assignee = await this.vigente(accountId, conversationId, conversation.assigneeId);
    if (!assignee) {
      assignee = await this.autoAssign(accountId, conversationId, 'HANDOFF');
      if (!assignee) await this.inbox.addSystemNote(accountId, conversationId, '🕓 No había nadie disponible: el chat quedó sin asignar.');
    }
    await this.startSla(accountId, conversationId, conversation.firstResponseAt === null);
    // J3 · Sin la pantalla de Seguimientos en el plan no se crea uno que nadie podría ver ni cerrar.
    if (assignee && !(await enVersionBasica(this.prisma, accountId))) {
      await this.tasks.createForSystem(accountId, {
        title: 'Responder al cliente que pasó Redzy',
        dueAt: new Date(Date.now() + 5 * 60_000),
        conversationId,
        personId: conversation.personId,
        assigneeId: assignee,
        isNextAction: true,
        suggestedByAi: true,
        reason: input.reason,
      });
    }
    await this.events.publish(accountId, 'conversation.handoff', { conversationId, reason: input.reason, assigneeId: assignee, summary: input.summary ?? null });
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
      const managers = await this.prisma.membership.findMany({ where: { accountId, role: { in: ['MANAGER', 'ADMIN', 'OWNER'] }, isActive: true }, select: { userId: true } });
      for (const m of managers) {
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
    if (!e.payload.humanHandling) return;
    // Un chat reabierto o heredado puede traer a alguien que ya no atiende.
    const conversation = await this.inbox.findForSystem(e.accountId, e.payload.conversationId);
    if (conversation) await this.vigente(e.accountId, conversation.id, conversation.assigneeId).catch((err) => this.logger.error(err));
    await this.startSla(e.accountId, e.payload.conversationId, false).catch((err) => this.logger.error(err));
  }

  /** Respuesta humana dentro del tiempo: sube el puntaje de atención. */
  @OnEvent(onDomain('message.sent'))
  async onMessageSent(e: DomainEventEnvelope<{ senderType: string; userId?: string; respondedWithinSla?: boolean | null }>) {
    if (e.payload.senderType === 'USER' && e.payload.userId && e.payload.respondedWithinSla) {
      await this.users.adjustAttentionScore(e.accountId, e.payload.userId, ATTENTION.onTime);
    }
  }

  assignmentLog(conversationId?: string) {
    return this.prisma.assignmentLog.findMany({
      where: { accountId: TenantContext.current().accountId, ...(conversationId ? { conversationId } : {}) },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
  }
}
