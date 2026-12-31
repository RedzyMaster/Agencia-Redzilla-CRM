import { Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { TenantContext } from '../../common/context/tenant-context.js';
import { InboxService } from '../inbox/inbox.service.js';
import { onDomain, type DomainEventEnvelope } from '../events/domain-events.js';
import { HIT_WINDOW, classify, summarize, type SuggestionStatus } from './suggestion-metrics.js';
import { motivoDeFallo } from './motivo-de-fallo.js';
import { AiActionsService } from './ai-actions.service.js';
import type { Accion } from './agent-actions.js';

export interface CreateSuggestionInput {
  text: string;
  model: string;
  source: 'BUTTON' | 'TRAINING';
  createdById?: string;
  /** Lo que la persona dijo con «Corregir» para que la IA rehiciera la propuesta. */
  correction?: string;
  /** Archivos del agente que van con el texto. */
  fileIds?: string[];
  /** Lo que se hace en el CRM si la persona la envía. */
  actions?: Accion[];
}

/** Intentos al guardar una propuesta cuando varias llegan a la vez al mismo chat (cada choque deja pasar a otra). */
const MAX_CREATE_ATTEMPTS = 4;

const STATUSES: SuggestionStatus[] = ['PENDING', 'SENT_AS_IS', 'EDITED', 'UNUSED', 'SUPERSEDED'];

/**
 * Lo que la IA propone y lo que la persona hizo con ello (plan ia-entrenamiento).
 * A lo sumo una propuesta pendiente por conversación (índice único parcial). La IA se entera de lo que se envió por el
 * evento `message.sent` y lee el texto con `InboxService`: este módulo no toca las tablas de la bandeja.
 */
@Injectable()
export class AiSuggestionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly inbox: InboxService,
    private readonly acciones: AiActionsService,
  ) {}

  /** Guarda la propuesta; la pendiente anterior, si la había, queda reemplazada. */
  async create(accountId: string, conversationId: string, input: CreateSuggestionInput) {
    const intento = () =>
      this.prisma.$transaction(async (tx) => {
        await tx.aiSuggestion.updateMany({ where: { accountId, conversationId, status: 'PENDING' }, data: { status: 'SUPERSEDED', resolvedAt: new Date() } });
        return tx.aiSuggestion.create({
          data: { accountId, conversationId, source: input.source, text: input.text, model: input.model, createdById: input.createdById ?? null, correction: input.correction ?? null, fileIds: input.fileIds ?? [], ...(input.actions?.length ? { actions: input.actions as unknown as object[] } : {}) },
        });
      });
    let suggestion;
    for (let n = 1; ; n++) {
      try {
        suggestion = await intento();
        break;
      } catch (err) {
        // Otra petición creó una pendiente justo entre el reemplazo y el alta: se vuelve a intentar.
        if ((err as { code?: string }).code !== 'P2002' || n >= MAX_CREATE_ATTEMPTS) throw err;
      }
    }
    await this.inbox.emitConversation(accountId, conversationId);
    return suggestion;
  }

  pending(accountId: string, conversationId: string) {
    return this.prisma.aiSuggestion.findFirst({ where: { accountId, conversationId, status: 'PENDING' }, orderBy: { createdAt: 'desc' } });
  }

  /** La propuesta pendiente de un chat que esta persona puede ver (si no, 404). */
  async pendingForCurrentUser(conversationId: string) {
    const { accountId } = TenantContext.current();
    await this.inbox.get(conversationId);
    return this.pending(accountId, conversationId);
  }

  /** Los archivos de una propuesta que siguen en la lista de su agente. */
  async filesOf(accountId: string, fileIds: string[] | null | undefined) {
    if (!fileIds?.length) return [];
    return this.prisma.aiAgentFile.findMany({ where: { accountId, id: { in: fileIds }, use: 'SEND' }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] });
  }

  /** La persona quita un archivo de la propuesta antes de enviarla. */
  async removeFile(conversationId: string, fileId: string) {
    const { accountId } = TenantContext.current();
    await this.inbox.get(conversationId);
    const pending = await this.pending(accountId, conversationId);
    if (!pending) return;
    // En una sola instrucción: dos quitados a la vez no se pisan.
    await this.prisma.$executeRaw`UPDATE "AiSuggestion" SET "fileIds" = array_remove("fileIds", ${fileId}) WHERE "id" = ${pending.id} AND "accountId" = ${accountId} AND "status" = 'PENDING'`;
    await this.inbox.emitConversation(accountId, conversationId);
  }

  /** Los chats de esta persona con una propuesta de la IA esperando, para marcarlos en la lista (un asesor, solo los suyos). */
  async pendingConversationIds(): Promise<string[]> {
    const { accountId } = TenantContext.current();
    const rows = await this.prisma.aiSuggestion.findMany({ where: { accountId, status: 'PENDING' }, select: { conversationId: true }, orderBy: { createdAt: 'desc' }, take: 500 });
    return this.inbox.visibleIds(rows.map((r) => r.conversationId));
  }

  /** La persona descarta la propuesta pendiente: queda «no usada». */
  async discard(conversationId: string) {
    const { accountId, userId } = TenantContext.current();
    await this.inbox.get(conversationId);
    const res = await this.prisma.aiSuggestion.updateMany({
      where: { accountId, conversationId, status: 'PENDING' },
      data: { status: 'UNUSED', resolvedAt: new Date(), resolvedById: userId },
    });
    if (res.count) await this.inbox.emitConversation(accountId, conversationId);
  }

  /** El cliente volvió a escribir: lo propuesto antes ya no responde al último mensaje. */
  @OnEvent(onDomain('message.received'))
  async onReceived(e: DomainEventEnvelope<{ conversationId: string }>) {
    const { conversationId } = e.payload;
    const res = await this.prisma.aiSuggestion.updateMany({
      where: { accountId: e.accountId, conversationId, status: 'PENDING' },
      data: { status: 'SUPERSEDED', resolvedAt: new Date() },
    });
    if (res.count) await this.inbox.emitConversation(e.accountId, conversationId);
  }

  /** Una persona envió un mensaje: si había una propuesta pendiente en ese chat, se mide contra lo que envió. */
  @OnEvent(onDomain('message.sent'))
  async onSent(e: DomainEventEnvelope<{ conversationId: string; messageId: string; senderType: string; userId?: string; textoCompleto?: string }>) {
    if (e.payload.senderType !== 'USER') return;
    const message = await this.inbox.messageForSystem(e.accountId, e.payload.messageId);
    if (!message || message.type !== 'TEXT' || !message.body || message.conversationId !== e.payload.conversationId) return;
    // Un mensaje programado o de difusión no es la respuesta que la persona le dio a la propuesta.
    if (message.clientId?.startsWith('sm:') || message.clientId?.startsWith('bc:')) return;
    const pending = await this.pending(e.accountId, e.payload.conversationId);
    if (!pending) return;
    const enviado = e.payload.textoCompleto ?? message.body;
    const outcome = classify(pending.text, enviado);
    // Solo gana una resolución: si otra llegó antes, la fila ya no está pendiente y no se toca.
    const res = await this.prisma.aiSuggestion.updateMany({
      where: { id: pending.id, status: 'PENDING' },
      data: { status: outcome.status, similarity: outcome.similarity, finalText: enviado, messageId: message.id, resolvedAt: new Date(), resolvedById: e.payload.userId ?? null },
    });
    if (!res.count) return;
    await this.inbox.emitConversation(e.accountId, e.payload.conversationId);
    // Sus archivos salen solo si la persona mandó la propuesta: idéntica, o usándola y editándola. Parecerse no basta.
    const laUso = outcome.status === 'SENT_AS_IS' || ((outcome.status === 'EDITED' || enviado.includes(pending.text)) && (message.payload as { suggestionId?: string } | null)?.suggestionId === pending.id);
    if (!laUso) return;
    const plan = pending.actions as unknown as Accion[] | null;
    if (plan?.length && message.status !== 'FAILED') await this.acciones.ejecutar(e.accountId, e.payload.conversationId, plan);
    const archivos = await this.filesOf(e.accountId, pending.fileIds);
    if (message.status === 'FAILED') {
      if (archivos.length) await this.inbox.addSystemNote(e.accountId, e.payload.conversationId, 'El texto no salió: sus archivos tampoco se enviaron.');
      return;
    }
    for (const archivo of archivos) {
      const r = await this.inbox
        .sendAgentFile(e.accountId, e.payload.conversationId, archivo, { senderType: 'USER', senderUserId: e.payload.userId })
        .catch((err: Error) => ({ sent: false as const, reason: motivoDeFallo(err) }));
      if (!r.sent) await this.inbox.addSystemNote(e.accountId, e.payload.conversationId, `No se pudo enviar «${archivo.name}»: ${r.reason}`);
    }
  }

  /** Acierto de las últimas propuestas resueltas y reparto por estado. */
  async stats(accountId: string) {
    const [rows, grouped] = await Promise.all([
      this.prisma.aiSuggestion.findMany({
        where: { accountId, status: { not: 'PENDING' } },
        orderBy: { resolvedAt: 'desc' },
        take: HIT_WINDOW,
        select: { status: true, similarity: true },
      }),
      this.prisma.aiSuggestion.groupBy({ by: ['status'], where: { accountId }, _count: { _all: true } }),
    ]);
    const counts = Object.fromEntries(STATUSES.map((s) => [s, 0])) as Record<SuggestionStatus, number>;
    for (const g of grouped) counts[g.status as SuggestionStatus] = g._count._all;
    return { ...summarize(rows as { status: SuggestionStatus; similarity: number | null }[]), windowSize: HIT_WINDOW, counts };
  }
}
