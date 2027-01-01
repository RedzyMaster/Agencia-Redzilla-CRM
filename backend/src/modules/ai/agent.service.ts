import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { FLOW_BUTTON_PREFIX } from '../inbox/inbox.types.js';
import { OnEvent } from '@nestjs/event-emitter';
import { InjectQueue } from '@nestjs/bullmq';
import type { Queue } from 'bullmq';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { CryptoService } from '../../infrastructure/crypto/crypto.service.js';
import { InboxService } from '../inbox/inbox.service.js';
import { IdentityService } from '../identity/identity.service.js';
import { TagsService } from '../tags/tags.service.js';
import { PipelineService } from '../pipeline/pipeline.service.js';
import { RoutingService } from '../routing/routing.service.js';
import { EventsService } from '../events/events.service.js';
import { puede } from '../../common/context/permisos.js';
import { TenantContext } from '../../common/context/tenant-context.js';
import { onDomain, type DomainEventEnvelope } from '../events/domain-events.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { claseDeArchivo, FileReaderService } from './file-reader.service.js';
import { agenteDelCanal, agenteDelChat, agentePrincipal } from '../agents/agent-resolve.js';
import { AiBudgetExceededError, AiDailyCapExceededError, AiGatewayService, AiUnavailableError } from './ai-gateway.service.js';
import { agentTurnSchema, otraVez, schemaDelTurno, MAX_ENVIOS_POR_RESPUESTA, buildAgentSystem, buildPersonContext, toChatHistory, textoParaLaIa, type AgentTurn } from './agent.prompts.js';
import { asesorNombrado } from './buscar-persona.js';
import type { ContextoDeAcciones } from './agent-actions.js';
import { motivoDeFallo } from './motivo-de-fallo.js';
import { SUGGESTED_MODELS } from './providers/ai-provider.js';
import { AiSuggestionsService } from './ai-suggestions.service.js';
import { AiActionsService } from './ai-actions.service.js';
import { mensajesDe, SEPARADOR } from './conversacion-natural.js';
import { hayEnviados, sinRepetidos } from './envios-repetidos.js';
import { activasDe, describir, momentoDeAcciones, type Accion } from './agent-actions.js';
import { AiLessonsService } from './ai-lessons.service.js';
import { AiQuestionsService } from './ai-questions.service.js';
import { clientTurns, mergeQualification, withoutCrmContext, type QualificationEntry } from './agent.quotes.js';

export const AI_QUEUE = 'ai-agent';
const QUALIFIED_SCORE = 60;

export interface UpdateAgentConfigInput {
  enabled?: boolean;
  autoReply?: boolean;
  /** La IA no responde sola: propone la respuesta y una persona la envía o la corrige. */
  trainingMode?: boolean;
  name?: string;
  instructions?: string;
  tone?: string | null;
  knowledgeBase?: string;
  qualificationCriteria?: { key: string; question: string }[];
  replyDelaySeconds?: number;
  monthlyBudgetUsd?: number | null;
}

/** Cuántas veces seguidas vuelve a contestar si el cliente no deja de escribir mientras tanto. */
const VUELTAS_PENDIENTES = 3;
/** Cuántas veces seguidas se descarta una respuesta porque el cliente siguió escribiendo; después se contesta igual. */
const DESCARTES_SEGUIDOS = 2;

/** Un turno en el que la IA contestó: si salió hacia el cliente y qué mensajes tenía delante. */
type Contestado = { enviado: boolean; vistos: Set<string> };
/** La respuesta se descartó porque el cliente escribió mientras se preparaba; `desde` es su último mensaje. */
type Repetir = { enviado: false; repetir: Date; espera: number };
/** Turnos que se vuelven a agendar: llevan otro nombre porque el que está en curso todavía ocupa el suyo. */
const OTROS = ['otra1', 'otra2', 'otra3'];
/** Lo que el turno reagendado necesita saber: cuántos descartes van y qué mensajes quedaron sin ver. */
type Arrastre = { descartes?: number; pendientes?: string[] };
type MensajeDelHistorial = Awaited<ReturnType<InboxService['recentMessages']>>[number];

/** Cada archivo es una llamada contra el tope diario de la cuenta: una ráfaga no puede gastarlo entero. */
const MAX_ARCHIVOS_POR_TURNO = 5;

/** Un archivo que mandó el cliente. Los stickers no dicen nada que haya que leer. */
const esArchivoDelCliente = (m: MensajeDelHistorial) =>
  m.direction === 'INBOUND' && !m.imported && !!m.attachment && (m.payload as { kind?: string } | null)?.kind !== 'sticker';

/** El toque de un botón de un flujo lo atiende ese flujo: la IA no lo contesta. */
const esToqueDeFlujo = (chosenId: string | undefined) => !!chosenId?.startsWith(FLOW_BUTTON_PREFIX);

/** De un agente, lo que la pantalla de configuración muestra y cambia. */
const ajustes = (a: { enabled: boolean; autoReply: boolean; trainingMode: boolean; name: string; instructions: string; tone: string | null; knowledgeBase: string; qualificationCriteria: unknown; replyDelaySeconds: number }) => ({
  enabled: a.enabled,
  autoReply: a.autoReply,
  trainingMode: a.trainingMode,
  name: a.name,
  instructions: a.instructions,
  tone: a.tone,
  knowledgeBase: a.knowledgeBase,
  qualificationCriteria: a.qualificationCriteria as Prisma.JsonValue,
  replyDelaySeconds: a.replyDelaySeconds,
});

const propuestaSchema = agentTurnSchema.pick({ reply: true, files: true });

/** La ficha del chat muestra cada renglón como un punto con su título: por eso el formato es fijo y sin Markdown. */
export const INSTRUCCION_DEL_RESUMEN = [
  'Resume conversaciones de venta para un asesor que tiene pocos segundos.',
  'Responde solo con estos renglones, en este orden, en texto plano: sin asteriscos, sin guiones, sin encabezado y con máximo 20 palabras cada uno.',
  'Cliente: quién es y en qué va.',
  'Necesidad: qué busca.',
  'Datos: los datos que dio.',
  'Objeciones: qué lo frena.',
  'Siguiente paso: qué debería hacer el asesor ahora.',
  'Si la conversación no dice nada de un renglón, omítelo. No inventes.',
].join('\n');

/**
 * A quién anunció por su nombre sin pedir la asignación: el chat es de esa persona y no de la que toque por reparto.
 * Conserva el motivo y el resumen del paso a asesor.
 */
function anunciado(turn: AgentTurn, dicho: string, ctx: ContextoDeAcciones | undefined) {
  if (!turn.handoff || turn.actions?.assignTo || !ctx?.activas.includes('ASSIGN')) return null;
  return asesorNombrado(dicho, ctx.equipo ?? []);
}

/** Agente de IA por cuenta: responde, etiqueta, precalifica, califica y pasa a un asesor. */
@Injectable()
export class AgentService {
  private readonly logger = new Logger(AgentService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly crypto: CryptoService,
    private readonly gateway: AiGatewayService,
    private readonly inbox: InboxService,
    private readonly identity: IdentityService,
    private readonly tags: TagsService,
    private readonly pipeline: PipelineService,
    private readonly routing: RoutingService,
    private readonly events: EventsService,
    @InjectQueue(AI_QUEUE) private readonly queue: Queue,
    private readonly suggestions: AiSuggestionsService,
    private readonly lessons: AiLessonsService,
    private readonly questions: AiQuestionsService,
    private readonly files: FileReaderService,
    private readonly actions: AiActionsService,
  ) {}

  /** Lo que el agente puede hacer en el CRM; `undefined` si no tiene nada encendido. */
  private accionesDe(accountId: string, cfg: object, personId?: string) {
    const activas = activasDe((cfg as { actions?: unknown }).actions);
    return activas.length ? this.actions.contexto(accountId, activas, personId) : undefined;
  }

  // ───────────── Qué agente ─────────────

  /** El agente que atiende ese chat, o `null` si nadie de la IA lo hace. */
  private agenteDe(accountId: string, chat: { channelId: string; personId: string }) {
    return agenteDelChat(this.prisma, accountId, chat, () => this.gateway.config(accountId));
  }

  /** El de las acciones sin canal (probar, o un chat cuyo canal no tiene agente y el asesor pide ayuda). */
  private async principal(accountId: string) {
    return (await agentePrincipal(this.prisma, accountId)) ?? this.gateway.config(accountId);
  }

  /** Lo leído de los archivos del agente. Sin agente guardado (ajustes viejos de la cuenta) no hay archivos. */
  private async archivosDe(accountId: string, cfg: object) {
    const agentId = (cfg as { id?: string }).id;
    if (!agentId) return [];
    return this.prisma.aiAgentFile.findMany({ where: { accountId, agentId, use: 'KNOWLEDGE', OR: [{ status: 'READY' }, { kind: 'WEB' }] }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }], select: { name: true, readText: true } });
  }

  /** Lo que el agente puede enviar: solo lo que tiene su «cuándo». El código es su puesto en la lista. */
  private async enviablesDe(accountId: string, cfg: object) {
    const agentId = (cfg as { id?: string }).id;
    if (!agentId) return [];
    const filas = await this.prisma.aiAgentFile.findMany({ where: { accountId, agentId, use: 'SEND', status: 'READY', whenToSend: { not: null } }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] });
    return (filas ?? []).map((f, i) => ({ ...f, code: `A${i + 1}` }));
  }

  /** De los códigos que pidió el modelo, los que están en la lista, sin repetir y hasta el tope. */
  private elegidos<T extends { code: string }>(codigos: string[] | undefined, lista: T[]): T[] {
    const pedidos = new Set((codigos ?? []).map((c) => c.trim().toUpperCase()));
    return lista.filter((f) => pedidos.has(f.code)).slice(0, MAX_ENVIOS_POR_RESPUESTA);
  }

  /** Manda los elegidos uno a uno, mientras el chat siga en manos de la IA. Lo que no salga pasa el chat a una persona. */
  private async enviarArchivos(accountId: string, conversationId: string, archivos: Awaited<ReturnType<AgentService['enviablesDe']>>, aiModel: string): Promise<boolean> {
    for (const archivo of archivos) {
      const ahora = await this.inbox.findForSystem(accountId, conversationId);
      if (!ahora || ahora.status !== 'BOT' || !ahora.aiEnabled || ahora.aiState !== 'ATTENDING') return false;
      const r = await this.inbox
        .sendAgentFile(accountId, conversationId, archivo, { senderType: 'AI', aiModel })
        .catch((err: Error) => ({ sent: false as const, reason: motivoDeFallo(err) }));
      if (!r.sent) {
        await this.routing.handoff(accountId, conversationId, { reason: `No se pudo enviar «${archivo.name}»: ${r.reason}` });
        return false;
      }
    }
    return true;
  }

  // ───────────── Disparadores ─────────────

  /** Cada mensaje entrante: si la IA atiende, agenda una respuesta (agrupa mensajes seguidos). */
  @OnEvent(onDomain('message.received'))
  async onMessage(e: DomainEventEnvelope<{ conversationId: string; humanHandling: boolean; chosenId?: string }>) {
    // El toque de un botón de una pregunta de un flujo lo atiende ese flujo (E2): la IA no contesta encima.
    if (esToqueDeFlujo(e.payload.chosenId)) return;
    if (await this.gateway.bloqueada(e.accountId)) return; // A4 · cuenta sin pagar: la IA no responde ni analiza
    const conversation = await this.inbox.findForSystem(e.accountId, e.payload.conversationId);
    if (!conversation) return;
    const cfg = await this.agenteDe(e.accountId, conversation);
    if (!cfg?.enabled) return;
    const botTurn = conversation.status === 'BOT' && conversation.aiEnabled && conversation.aiState === 'ATTENDING';
    // En entrenamiento la IA también «responde», pero solo para proponer la respuesta (no se envía).
    const kind = botTurn && (cfg.autoReply || cfg.trainingMode) ? 'reply' : 'analyze';
    // En conversaciones humanas solo se actualizan resumen y etiquetas (con más espera, para agrupar).
    const delay = kind === 'reply' ? cfg.replyDelaySeconds * 1000 : 20_000;
    await this.debounce(kind, e.accountId, e.payload.conversationId, delay);
  }

  private async debounce(kind: 'reply' | 'analyze', accountId: string, conversationId: string, delay: number) {
    const jobId = `${kind}_${conversationId}`;
    let arrastre: Arrastre = {};
    // También el turno que se volvió a agendar tras un descarte: si no, habría dos respuestas.
    for (const id of [jobId, ...OTROS.map((o) => `${jobId}_${o}`)]) {
      const existing = await this.queue.getJob(id);
      if (!existing) continue;
      if (await existing.isActive()) return;
      const { descartes, pendientes } = (existing.data ?? {}) as Arrastre;
      if (descartes) arrastre = { ...arrastre, descartes };
      if (pendientes?.length) arrastre = { ...arrastre, pendientes };
      await existing.remove().catch(() => undefined);
    }
    await this.queue.add(kind, { accountId, conversationId, ...arrastre }, { jobId, delay, removeOnComplete: true, removeOnFail: 200 });
  }

  /** Vuelve a esperar al cliente desde su último mensaje. */
  private async reagendar(accountId: string, conversationId: string, arrastre: Arrastre, { repetir, espera }: Repetir) {
    const delay = Math.max(1000, espera - (Date.now() - repetir.getTime()));
    for (const otro of OTROS) {
      const jobId = `reply_${conversationId}_${otro}`;
      const existing = await this.queue.getJob(jobId);
      if (existing && (await existing.isActive())) continue;
      await existing?.remove().catch(() => undefined);
      await this.queue.add('reply', { accountId, conversationId, ...arrastre }, { jobId, delay, removeOnComplete: true, removeOnFail: 200 });
      return;
    }
  }

  // ───────────── Turno del agente ─────────────

  async runTurn(accountId: string, conversationId: string, mode: 'reply' | 'analyze', descartes = 0, sinVerAntes: string[] = []) {
    let pendientes = new Set(sinVerAntes);
    for (let vuelta = 0; ; vuelta++) {
      let hecho: Contestado | Repetir | void = undefined;
      try {
        hecho = await this.turno(accountId, conversationId, mode, pendientes, descartes < DESCARTES_SEGUIDOS);
      } finally {
        // Toda salida sin haberle escrito al cliente, también un fallo, avisa a la bandeja (A52).
        // `marcarSinResponder` solo marca si lo último del chat sigue siendo suyo.
        if (mode === 'reply' && !hecho?.enviado) {
          await this.inbox.marcarSinResponder(accountId, conversationId).catch((err: Error) => this.logger.warn(`No se pudo marcar el chat sin responder: ${err.message}`));
        }
      }
      if (!hecho) return;
      if ('repetir' in hecho) {
        return this.reagendar(accountId, conversationId, { descartes: Math.min(descartes + 1, DESCARTES_SEGUIDOS), ...(pendientes.size ? { pendientes: [...pendientes] } : {}) }, hecho);
      }
      // Lo que el cliente escribió mientras la IA contestaba no agendó otro turno (este seguía en curso) y esa respuesta no lo cubre.
      const { vistos } = hecho;
      const ahora = await this.inbox.recentMessages(accountId, conversationId, 30);
      // Lo que el cliente escribió antes de que contestara una persona ya lo atendió ella.
      const desdeLaPersona = ahora.slice(ahora.findLastIndex(respondioUnaPersona) + 1);
      const sinVer = desdeLaPersona.filter(
        // Ni las llamadas ni el historial importado despiertan a la IA.
        (m) => m.direction === 'INBOUND' && !vistos.has(m.id) && m.type !== 'CALL' && !m.imported && !esToqueDeFlujo((m.payload as { chosenId?: string } | null)?.chosenId),
      );
      if (!sinVer.length) return;
      // Queda contado desde ya: si la vuelta siguiente no logra contestar, no se pierde.
      await this.inbox.marcarSinResponder(accountId, conversationId, sinVer[0].createdAt);
      // Lo que no trae texto ni se puede leer (un sticker) queda contado para una persona, sin contestar a ciegas.
      if (vuelta === VUELTAS_PENDIENTES || !sinVer.some((m) => textoParaLaIa(m) || esArchivoDelCliente(m))) return;
      pendientes = new Set(sinVer.map((m) => m.id));
    }
  }

  /** Lo que tarda una persona en escribirlo, sin hacer esperar de más. */
  protected pausa(ms: number) {
    return new Promise<void>((listo) => setTimeout(listo, ms));
  }

  /** Los demás mensajes de una respuesta. Se detiene si alguien toma el chat mientras tanto o si un envío falla. */
  private async seguirEscribiendo(accountId: string, conversationId: string, primeroId: string | undefined, mensajes: string[], model: string): Promise<'enviados' | 'tomado' | 'fallo'> {
    for (const texto of mensajes) {
      await this.inbox.escribiendo(accountId, conversationId).catch(() => {});
      await this.pausa(Math.min(1000 + texto.length * 25, 4000));
      const chat = await this.inbox.findForSystem(accountId, conversationId);
      if (!chat || chat.status !== 'BOT' || !chat.aiEnabled || chat.aiState !== 'ATTENDING') return 'tomado';
      const recientes = await this.inbox.recentMessages(accountId, conversationId, 10);
      if (recientes.slice(recientes.findIndex((m) => m.id === primeroId) + 1).some((m) => m.type !== 'NOTE' && respondioUnaPersona(m))) return 'tomado';
      if ((await this.inbox.sendAsAi(accountId, conversationId, texto, model))?.status === 'FAILED') return 'fallo';
    }
    return 'enviados';
  }

  /** Devuelve algo solo si la IA contestó (enviado o propuesto). `pendientes`: mensajes que la respuesta anterior no alcanzó a ver. */
  private async turno(accountId: string, conversationId: string, mode: 'reply' | 'analyze', pendientes: Set<string>, puedeDescartar: boolean): Promise<Contestado | Repetir | void> {
    if (await this.gateway.bloqueada(accountId)) return; // A4 · un turno agendado antes del vencimiento tampoco corre
    const conversation = await this.inbox.findForSystem(accountId, conversationId);
    if (!conversation) return;
    if (mode === 'reply' && (conversation.status !== 'BOT' || !conversation.aiEnabled || conversation.aiState !== 'ATTENDING')) return;
    // Un turno agendado antes de que el canal cambiara de agente, o se quedara sin él, usa lo que vale ahora.
    const cfg = await this.agenteDe(accountId, conversation);
    // Apagado (o pasado a «solo resumir») mientras el turno esperaba en la cola: no se le escribe al cliente.
    if (!cfg || cfg.enabled === false || (mode === 'reply' && cfg.autoReply === false && !cfg.trainingMode)) return;

    const recientes = await this.inbox.recentMessages(accountId, conversationId, 30);
    // Lo que se escribió antes de que contestara una persona ya lo atendió ella.
    const atendidos = new Set(recientes.slice(0, recientes.findLastIndex(respondioUnaPersona) + 1).map((m) => m.id));
    for (const id of pendientes) if (atendidos.has(id)) pendientes.delete(id);
    // Lo pendiente va detrás de la última respuesta, que salió sin haberlo visto, y antes de lo que llegó después.
    const resto = recientes.filter((m) => !pendientes.has(m.id));
    const trasLaRespuesta = resto.findLastIndex((m) => m.direction === 'OUTBOUND' && m.type !== 'NOTE') + 1;
    const history = [...resto.slice(0, trasLaRespuesta), ...recientes.filter((m) => pendientes.has(m.id)), ...resto.slice(trasLaRespuesta)];
    const last = history.filter((m) => m.type !== 'NOTE').at(-1);
    if (!last || last.direction !== 'INBOUND') return; // nada nuevo que responder

    // Antes de responder se lee lo que el cliente mandó y aún no tiene respuesta.
    if (mode === 'reply') {
      const fallo = await this.leerArchivos(accountId, conversationId, history);
      if (fallo) {
        const ahora = await this.inbox.findForSystem(accountId, conversationId);
        if (ahora?.status === 'BOT' && ahora.aiEnabled && ahora.aiState === 'ATTENDING') {
          const reason = fallo === 'demasiados' ? 'El cliente envió demasiados archivos juntos' : `No se pudo leer un archivo del cliente: ${fallo}`;
          await this.routing.handoff(accountId, conversationId, { reason });
        }
        return;
      }
    }

    const [account, catalog, lessons] = await Promise.all([
      this.prisma.account.findUniqueOrThrow({ where: { id: accountId }, select: { name: true } }),
      this.tags.catalog(accountId),
      this.lessons.activeForPrompt(accountId),
    ]);
    const enviables = await this.enviablesDe(accountId, cfg);
    const promptCtx = {
      lessons,
      sendables: enviables,
      files: await this.archivosDe(accountId, cfg),
      config: cfg,
      accountName: account.name,
      personName: conversation.person.name,
      knownQualification: conversation.person.qualification,
      tagCatalog: catalog.map((t) => t.name),
      referral: conversation.referral,
      // Si atiende una persona, las acciones son suyas.
      actions: mode === 'reply' ? await this.accionesDe(accountId, cfg, conversation.personId) : undefined,
      natural: mode === 'reply' && conversation.channel?.type === 'WHATSAPP' && esNatural(cfg),
    };
    // «Escribiendo…» mientras piensa. No se espera: si el canal no lo admite, no pasa nada.
    if (promptCtx.natural && !cfg.trainingMode) void this.inbox.escribiendo(accountId, conversationId).catch(() => {});

    let turn: AgentTurn;
    let model: string;
    try {
      const result = await this.gateway.run(
        { accountId, conversationId, task: mode === 'reply' ? 'REPLY' : 'TAG', humanAttended: atendidoPorPersona(conversation) },
        {
          system: buildAgentSystem(promptCtx),
          messages: toChatHistory(history, buildPersonContext(promptCtx)),
          schema: schemaDelTurno(!!promptCtx.actions, promptCtx.natural, hayEnviados(history)),
          maxTokens: 2000,
        },
      );
      const data = result.data!;
      turn = {
        ...data,
        reply: withoutCrmContext(data.reply),
        summary: withoutCrmContext(data.summary),
        handoffReason: withoutCrmContext(data.handoffReason ?? '') || null,
      };
      model = result.model;
    } catch (err) {
      if (mode === 'reply' && (err instanceof AiUnavailableError || err instanceof AiBudgetExceededError)) {
        // Cero conversaciones sin respuesta: si la IA no puede, pasa a un humano.
        await this.routing.handoff(accountId, conversationId, {
          reason:
            err instanceof AiDailyCapExceededError
              ? 'Redzy agotó su tope de hoy'
              : err instanceof AiBudgetExceededError
                ? 'Tope de gasto de IA alcanzado'
                : 'Redzy no está disponible',
        });
        return;
      }
      // El análisis en segundo plano sin IA no es un fallo del trabajo: no hay nada que analizar y nadie espera respuesta.
      if (err instanceof AiUnavailableError || err instanceof AiBudgetExceededError) {
        this.logger.debug(`Análisis omitido en la cuenta ${accountId}: la IA no está disponible`);
        return;
      }
      throw err;
    }

    if (mode === 'reply') {
      // Lo que llegó mientras la IA pensaba cambia lo que hay que decir.
      const vistos = new Set(history.map((m) => m.id));
      const nuevos = (await this.inbox.recentMessages(accountId, conversationId, 30)).filter((m) => !vistos.has(m.id) && m.type !== 'NOTE' && !m.imported);
      const delCliente = nuevos.filter((m) => m.direction === 'INBOUND' && m.type !== 'CALL' && !esToqueDeFlujo((m.payload as { chosenId?: string } | null)?.chosenId) && (textoParaLaIa(m) || esArchivoDelCliente(m)));
      const repetir = { enviado: false as const, repetir: delCliente.at(-1)?.createdAt as Date, espera: cfg.replyDelaySeconds * 1000 };
      // Ya contestó una persona (con «pausarse» apagado el chat sigue siendo de la IA): lo que iba a decir sobra. Si el
      // cliente escribió después, eso sí hay que contestarlo.
      const persona = nuevos.findLastIndex(respondioUnaPersona);
      if (persona >= 0) return nuevos.slice(persona + 1).some((m) => delCliente.includes(m)) ? repetir : undefined;
      if (puedeDescartar && delCliente.length) return repetir;
    }

    await this.applyInsights(accountId, conversation.personId, conversationId, turn, clientTurns(history), cfg.qualificationCriteria);

    if (mode === 'reply') {
      // La IA tardó en pensar: si mientras tanto una persona tomó el chat o respondió, lo que iba a decir se descarta.
      const ahora = await this.inbox.findForSystem(accountId, conversationId);
      if (!ahora || ahora.status !== 'BOT' || !ahora.aiEnabled || ahora.aiState !== 'ATTENDING') return;
      let enviado = false;
      // Sin texto, el archivo es toda la respuesta: quitarlo dejaría al cliente sin nada.
      const elegidos = this.elegidos(turn.files, enviables);
      const archivos = turn.reply.trim() ? sinRepetidos(elegidos, history, turn.again) : elegidos;
      const texto = turn.reply.trim() || (archivos.length ? 'Te lo envío.' : '');
      const contesto = !!texto;
      const mensajes = mensajesDe(texto, promptCtx.natural ? turn.more?.map(withoutCrmContext) : null);
      // Si la calificación de este mismo turno ya movió al cliente, el movimiento pedido (pensado desde la etapa anterior) no se
      // hace: podría devolverlo atrás.
      const alDia = promptCtx.actions ? await this.accionesDe(accountId, cfg, conversation.personId) : undefined;
      const movido = alDia?.embudo?.actual?.id !== promptCtx.actions?.embudo?.actual?.id;
      const pedido: Accion[] = promptCtx.actions ? await this.actions.planear(accountId, conversationId, turn.actions, promptCtx.actions, clientTurns(history)) : [];
      const plan = movido ? pedido.filter((a) => a.tipo !== 'STAGE') : pedido;
      if (contesto) {
        // Modo entrenamiento: nada llega al cliente hasta que una persona envíe la propuesta (o la corrija).
        if (cfg.trainingMode) await this.suggestions.create(accountId, conversationId, { text: mensajes.join(SEPARADOR), model, source: 'TRAINING', ...(archivos.length ? { fileIds: archivos.map((f) => f.id) } : {}), ...(plan.length ? { actions: plan } : {}) });
        else {
          const delCliente = promptCtx.natural && turn.reaction ? history.findLast((m) => m.direction === 'INBOUND' && m.type !== 'NOTE') : undefined;
          if (delCliente) await this.inbox.reaccionarComoIa(accountId, conversationId, delCliente.id, turn.reaction!).catch((e) => this.logger.warn(`No se pudo reaccionar en el chat ${conversationId}: ${(e as Error).message}`));
          const salida = await this.inbox.sendAsAi(accountId, conversationId, mensajes[0], model);
          enviado = true;
          // Sin el texto no salen archivos sueltos: lo toma una persona.
          if (archivos.length && salida?.status === 'FAILED') {
            await this.routing.handoff(accountId, conversationId, { reason: 'No se pudo enviar la respuesta con sus archivos' });
            return { enviado, vistos: new Set(history.map((m) => m.id)) };
          }
          const resto = mensajes.length > 1 && salida?.status !== 'FAILED' ? await this.seguirEscribiendo(accountId, conversationId, salida?.id, mensajes.slice(1), model) : 'enviados';
          // Alguien tomó el chat: lo demás sobra. Si fue un envío fallido, lo que había que hacer se hace igual.
          if (resto === 'tomado') return { enviado, vistos: new Set(history.map((m) => m.id)) };
          if (resto === 'enviados' && !(await this.enviarArchivos(accountId, conversationId, archivos, model))) return { enviado, vistos: new Set(history.map((m) => m.id)) };
        }
      }
      // Solo en respuestas al cliente (aquí): en «analyze» atiende una persona y no hay nada que enseñarle a la IA.
      if (turn.notSure) {
        const asked = clientTurns(history).at(-1);
        if (asked) await this.questions.record(accountId, conversationId, withoutCrmContext(asked)).catch((err) => this.logger.warn(`No se pudo guardar la pregunta sin respuesta: ${(err as Error).message}`));
      }
      // Si además se asigna a alguien ahora mismo, ese paso ya lo entrega: no se reparte dos veces. Con «Con revisión» la
      // asignación espera a que envíen la propuesta, así que la entrega no la espera.
      if (turn.handoff && !(!cfg.trainingMode && plan.some((a) => a.tipo === 'ASSIGN'))) {
        await this.routing.handoff(accountId, conversationId, {
          reason: turn.handoffReason ?? 'Listo para atención personalizada',
          summary: turn.summary,
          toUserId: anunciado(turn, mensajes.join(' '), promptCtx.actions)?.userId,
        });
      }
      // En entrenamiento van dentro de la propuesta y se hacen solo si alguien la envía.
      if (!cfg.trainingMode && plan.length) await this.actions.ejecutar(accountId, conversationId, plan);
      return contesto ? { enviado, vistos: new Set(history.map((m) => m.id)) } : undefined;
    }
  }

  /** Lee los archivos del cliente posteriores a la última respuesta y los deja en el historial. Devuelve el motivo del primero que no se pueda leer. */
  private async leerArchivos(accountId: string, conversationId: string, history: MensajeDelHistorial[]): Promise<string | null> {
    // Solo contesta una persona o la IA: un mensaje automático o de un flujo no responde a lo que dice el archivo.
    const desde = history.findLastIndex((m) => m.direction === 'OUTBOUND' && m.type !== 'NOTE' && m.status !== 'FAILED' && (m.senderType === 'USER' || m.senderType === 'AI')) + 1;
    const pendientes = history.slice(desde).filter((m) => esArchivoDelCliente(m) && !m.attachment!.readText);
    if (pendientes.length > MAX_ARCHIVOS_POR_TURNO) return 'demasiados';
    for (const m of pendientes) {
      const lectura = await this.files.read(accountId, conversationId, m.id);
      if (!lectura.ok) return lectura.reason;
      m.attachment!.readText = lectura.text;
    }
    return null;
  }

  /** Lo que la IA necesita para escribirle al asesor: el contexto de la cuenta (con sus lecciones) y el chat. Quien pide debe poder ver el chat. */
  private async chatForAdvisor(accountId: string, conversationId: string) {
    // Un asesor solo ve lo suyo: esto también escribe una propuesta, así que se comprueba antes de leer nada.
    await this.inbox.get(conversationId);
    const conversation = await this.inbox.findForSystem(accountId, conversationId);
    if (!conversation) throw new NotFoundException('Conversación no encontrada');
    const history = await this.inbox.recentMessages(accountId, conversationId, 30);
    const [cfg, account, catalog, lessons] = await Promise.all([
      // Si el canal está en pruebas y el número no está registrado, el borrador que pide el asesor usa igual el agente del canal.
      this.agenteDe(accountId, conversation).then(async (a) => a ?? (await agenteDelCanal(this.prisma, accountId, conversation.channelId)) ?? this.principal(accountId)),
      this.prisma.account.findUniqueOrThrow({ where: { id: accountId }, select: { name: true } }),
      this.tags.catalog(accountId),
      this.lessons.activeForPrompt(accountId),
    ]);
    const enviables = await this.enviablesDe(accountId, cfg);
    const ctx = { config: cfg, accountName: account.name, personName: conversation.person.name, knownQualification: conversation.person.qualification, tagCatalog: catalog.map((t) => t.name), lessons, files: await this.archivosDe(accountId, cfg), sendables: enviables };
    return { ctx, enviables, history, messages: toChatHistory(history, buildPersonContext(ctx)) };
  }

  private async proponer(accountId: string, conversationId: string, ctx: Parameters<typeof buildAgentSystem>[0], messages: ReturnType<typeof toChatHistory>, enviables: Awaited<ReturnType<AgentService['enviablesDe']>> = [], history: Parameters<typeof sinRepetidos>[1] = []) {
    const system = `${buildAgentSystem(ctx)}\n\nEstás ayudando a un asesor humano: escribe SOLO el texto del próximo mensaje que él enviaría.`;
    const pedido = { accountId, conversationId, task: 'SUGGEST' as const };
    if (!enviables.length) {
      const result = await this.gateway.run(pedido, { system, messages, maxTokens: 800 });
      return { text: withoutCrmContext(result.text), fileIds: [] as string[], model: result.model, isFallback: result.isFallback };
    }
    const result = await this.gateway.run(pedido, { system, messages, schema: hayEnviados(history) ? propuestaSchema.extend(otraVez) : propuestaSchema, maxTokens: 800 });
    const data = result.data!;
    const archivos = sinRepetidos(this.elegidos(data.files, enviables), history, (data as Pick<AgentTurn, 'again'>).again);
    return { text: withoutCrmContext(data.reply) || (archivos.length ? 'Te lo envío.' : ''), fileIds: archivos.map((f) => f.id), model: result.model, isFallback: result.isFallback };
  }

  /** «Corregir»: la persona dice qué estuvo mal y la IA rehace la propuesta pendiente. No se envía nada al cliente. */
  async correct(conversationId: string, feedback: string, asLesson: boolean) {
    const { accountId, userId } = TenantContext.current();
    // Sin historial aquí: lo que el asesor pide al corregir manda, aunque el archivo ya hubiera salido.
    const { ctx, messages, enviables } = await this.chatForAdvisor(accountId, conversationId);
    const pending = await this.suggestions.pending(accountId, conversationId);
    if (!pending) throw new NotFoundException('No hay una propuesta para corregir');
    const nota = `Tu propuesta anterior fue: «${pending.text}».\nEl asesor la corrige así: «${feedback}».\nEscribe SOLO el nuevo mensaje corregido.`;
    // Muchos proveedores no aceptan dos turnos seguidos del mismo rol: si el último ya es del cliente, se une a él.
    const last = messages[messages.length - 1];
    if (last?.role === 'user') last.content = `${last.content}\n\n${nota}`;
    else messages.push({ role: 'user', content: nota });
    let result;
    try {
      result = await this.proponer(accountId, conversationId, ctx, messages, enviables);
    } catch (err) {
      if (err instanceof AiUnavailableError || err instanceof AiBudgetExceededError) {
        throw new ServiceUnavailableException('Redzy no está disponible o se alcanzó el tope de gasto: no se pudo corregir la propuesta.');
      }
      throw err;
    }
    const { text, fileIds } = result;
    if (!text.trim()) throw new ServiceUnavailableException('Redzy no devolvió una propuesta nueva; vuelve a intentarlo.');
    // La corrección queda en la propuesta que estaba mal (la que se reemplaza), no en la nueva: ahí está el error del que se aprende.
    await this.prisma.aiSuggestion.update({ where: { id: pending.id }, data: { correction: feedback } });
    const saved = await this.suggestions.create(accountId, conversationId, { text, model: result.model, source: pending.source, createdById: userId, ...(fileIds.length ? { fileIds } : {}), ...(pending.actions ? { actions: pending.actions as unknown as Accion[] } : {}) });
    const lesson = asLesson ? await this.lessons.addFromCorrection(accountId, userId, feedback, pending.id) : null;
    return { id: saved.id, text, model: result.model, isFallback: result.isFallback, lessonCreated: !!lesson };
  }

  /** Resumen, etiquetas (solo del catálogo), precalificación y puntaje en la ficha. */
  private async applyInsights(accountId: string, personId: string, conversationId: string, turn: AgentTurn, said: string[], criterios: unknown) {
    const person = await this.identity.findById(accountId, personId);
    const previous = (person && Array.isArray(person.qualification) ? person.qualification : []) as unknown as QualificationEntry[];
    const merged = mergeQualification(previous, turn.qualification, said);
    await this.identity.updateFromAi(personId, { summary: turn.summary, score: turn.score, qualification: merged });
    await this.inbox.updateForSystem(accountId, conversationId, { summary: turn.summary });
    await this.tags.tagPersonByNames(accountId, personId, turn.tags, 0.8, { kind: 'AI' });

    const criteria = (criterios as { key: string }[]) ?? [];
    const allAnswered = criteria.length > 0 && criteria.every((c) => merged.some((m) => m.key === c.key));
    if (turn.score >= QUALIFIED_SCORE && (allAnswered || turn.handoff)) {
      await this.pipeline.moveToQualified(accountId, personId, turn.score);
    }
    await this.events.publish(accountId, 'lead.scored', { personId, score: turn.score });
  }

  // ───────────── Acciones a pedido del asesor ─────────────

  /** Una acción a pedido de la persona: si no hay IA, se le dice con claridad qué pasó y qué hacer, no un error genérico. */
  private async conMensajeClaro<T>(accion: string, llamar: () => Promise<T>): Promise<T> {
    try {
      return await llamar();
    } catch (err) {
      if (err instanceof AiDailyCapExceededError) {
        throw new ServiceUnavailableException(`No se pudo ${accion}: Redzy agotó su tope de hoy. Conecta tu propia IA o vuelve mañana.`);
      }
      if (err instanceof AiBudgetExceededError) {
        throw new ServiceUnavailableException(`No se pudo ${accion}: se alcanzó el tope mensual de gasto en IA.`);
      }
      if (err instanceof AiUnavailableError) {
        throw new ServiceUnavailableException(`No se pudo ${accion}: esta cuenta no tiene IA disponible. Conecta tu propia IA en Redzy → Proveedores.`);
      }
      throw err;
    }
  }

  /** Sugerencia de respuesta para el asesor (no se envía sola). */
  async suggest(conversationId: string) {
    const { accountId, userId } = TenantContext.current();
    const { ctx, messages, enviables, history } = await this.chatForAdvisor(accountId, conversationId);
    if (!messages.length) return { text: '', model: null };
    if (messages.at(-1)?.role === 'assistant') messages.push({ role: 'user', content: '(La persona aún no responde. Sugiere un mensaje de seguimiento.)' });
    const result = await this.conMensajeClaro('sugerir una respuesta', () => this.proponer(accountId, conversationId, ctx, messages, enviables, history));
    // Se guarda para medir qué hizo la persona con ella; sin texto no hay nada que medir.
    const { text, fileIds } = result;
    const saved = text.trim() ? await this.suggestions.create(accountId, conversationId, { text, model: result.model, source: 'BUTTON', createdById: userId, ...(fileIds.length ? { fileIds } : {}) }) : null;
    return { id: saved?.id ?? null, text, model: result.model, isFallback: result.isFallback };
  }

  async summarize(conversationId: string) {
    const { accountId } = TenantContext.current();
    await this.inbox.get(conversationId); // un asesor solo resume lo que puede ver
    const conversation = await this.inbox.findForSystem(accountId, conversationId);
    if (!conversation) throw new NotFoundException('Conversación no encontrada');
    const history = await this.inbox.recentMessages(accountId, conversationId, 60);
    const transcript = history
      .filter((m) => textoParaLaIa(m))
      .map((m) => `${m.type === 'NOTE' ? 'NOTA' : m.direction === 'INBOUND' ? 'Cliente' : m.senderType === 'AI' ? 'Redzy' : 'Asesor'}: ${textoParaLaIa(m)}`)
      .join('\n');
    const result = await this.conMensajeClaro('resumir la conversación', () =>
      this.gateway.run(
        { accountId, conversationId, task: 'SUMMARIZE', humanAttended: atendidoPorPersona(conversation) },
        {
          system: INSTRUCCION_DEL_RESUMEN,
          messages: [{ role: 'user', content: transcript || '(sin mensajes)' }],
          maxTokens: 600,
        },
      ),
    );
    await this.inbox.updateForSystem(accountId, conversationId, { summary: result.text });
    return { summary: result.text, model: result.model };
  }

  // ───────────── Configuración ─────────────

  async getConfig() {
    const { accountId } = TenantContext.current();
    const guardada = await this.gateway.config(accountId);
    const agente = await agentePrincipal(this.prisma, accountId);
    const cfg = agente ? { ...guardada, ...ajustes(agente) } : guardada;
    const spend = await this.gateway.monthSpendUsd(accountId);
    // Las columnas viejas de principal/respaldo (y sus llaves cifradas) ya no se usan: no salen en la configuración.
    const { primaryApiKey, fallbackApiKey, primaryProvider, primaryModel, fallbackProvider, fallbackModel, ...visible } = cfg;
    void [primaryApiKey, fallbackApiKey, primaryProvider, primaryModel, fallbackProvider, fallbackModel];
    // Quien modifica el bot por permiso propio no ve el consumo.
    const sinConsumo = !!TenantContext.current().permisos;
    return {
      ...visible,
      monthlyBudgetUsd: sinConsumo || cfg.monthlyBudgetUsd === null ? null : Number(cfg.monthlyBudgetUsd),
      monthSpendUsd: sinConsumo ? 0 : spend,
      providers: SUGGESTED_MODELS,
    };
  }

  /** Lo que la pantalla necesita para mostrar el consumo en porcentaje del plan (solo de la cuenta activa). */
  dailyUse() {
    return this.gateway.dailyUse(TenantContext.current().accountId);
  }

  async updateConfig(input: UpdateAgentConfigInput) {
    const { accountId } = TenantContext.current();
    const data: Prisma.AiAgentConfigUpdateInput = {
      ...input,
      qualificationCriteria: input.qualificationCriteria as Prisma.InputJsonValue | undefined,
    };
    await this.prisma.aiAgentConfig.upsert({ where: { accountId }, create: { accountId }, update: {} });
    const agente = await agentePrincipal(this.prisma, accountId);
    if (agente) {
      // El tope mensual es de la cuenta; lo demás, del agente.
      const { monthlyBudgetUsd, ...delAgente } = data;
      await this.prisma.aiAgent.update({ where: { id: agente.id }, data: { ...(delAgente as Prisma.AiAgentUpdateInput), ...(input.trainingMode === undefined ? {} : { trainingBefore: null }) } });
      if (monthlyBudgetUsd !== undefined) await this.prisma.aiAgentConfig.update({ where: { accountId }, data: { monthlyBudgetUsd } });
    } else await this.prisma.aiAgentConfig.update({ where: { accountId }, data });
    return this.getConfig();
  }

  /**
   * Interruptor del entrenamiento, abierto a los cargos que atienden mientras se definen los roles. Solo toca estos campos
   * (nunca llaves ni instrucciones, que siguen reservadas a dueño y administrador), con dos límites:
   * - Encender: lo puede hacer cualquiera; solo dueño y administrador, además, encienden el agente (que otro cargo no
   *   reactive uno que el dueño apagó a propósito: gasta IA y manda los chats al proveedor).
   * - Apagar: si con eso la IA pasaría a responder sola a los clientes (agente y «Responde solo» encendidos), solo dueño
   *   o administrador; un asesor no decide eso.
   */
  async setTrainingMode(enabled: boolean) {
    const { accountId, role } = TenantContext.current();
    const decideElDueno = puede(TenantContext.current(), 'bot', role === 'OWNER' || role === 'ADMIN');
    await this.prisma.aiAgentConfig.upsert({ where: { accountId }, create: { accountId }, update: {} });
    const agentes = await this.prisma.aiAgent.findMany({ where: { accountId }, select: { enabled: true, autoReply: true, trainingMode: true, testOnly: true } });
    if (!enabled && !decideElDueno) {
      const actuales = agentes.length ? agentes : [{ ...(await this.gateway.config(accountId)), testOnly: false }];
      if (actuales.some((a) => a.trainingMode && a.enabled && a.autoReply && !a.testOnly)) {
        throw new ForbiddenException('Apagar el entrenamiento haría que Redzy responda solo a los clientes. Eso solo lo puede decidir un dueño o administrador.');
      }
    }
    // Encender solo despierta a los agentes si todos estaban apagados: el que el dueño apagó aparte se queda así.
    const despertar = enabled && decideElDueno && !agentes.some((a) => a.enabled);
    if (!agentes.length) {
      await this.prisma.aiAgentConfig.update({ where: { accountId }, data: enabled ? (decideElDueno ? { trainingMode: true, enabled: true } : { trainingMode: true }) : { trainingMode: false } });
      return this.trainingState();
    }
    // Los agentes en pruebas no entran: ya atienden solo a los números registrados.
    const donde = { accountId, testOnly: false };
    if (enabled) {
      if (agentes.every((a) => a.testOnly)) throw new BadRequestException('Tu agente está en pruebas: cambia su estado para entrenarlo con tus clientes.');
      // Se anota lo que tenía cada uno, solo la primera vez.
      for (const antes of [true, false]) await this.prisma.aiAgent.updateMany({ where: { ...donde, trainingBefore: null, trainingMode: antes }, data: { trainingBefore: antes } });
      await this.prisma.aiAgent.updateMany({ where: donde, data: { trainingMode: true, ...(despertar ? { enabled: true } : {}) } });
    } else if (await this.prisma.aiAgent.count({ where: { ...donde, trainingBefore: { not: null } } })) {
      for (const antes of [true, false]) await this.prisma.aiAgent.updateMany({ where: { ...donde, trainingBefore: antes }, data: { trainingMode: antes, trainingBefore: null } });
    } else await this.prisma.aiAgent.updateMany({ where: donde, data: { trainingMode: false } });
    return this.trainingState();
  }

  /**
   * Tres sí/no: lo único de la configuración que ven todos los cargos (nada de llaves ni instrucciones). El entrenamiento
   * está encendido solo si todos los agentes que atienden clientes pasan por revisión.
   */
  async trainingState() {
    const { accountId } = TenantContext.current();
    const agentes = await this.prisma.aiAgent.findMany({ where: { accountId }, select: { enabled: true, autoReply: true, trainingMode: true, testOnly: true } });
    const lista = agentes.length ? agentes.filter((a) => !a.testOnly) : [await this.gateway.config(accountId)];
    const atienden = lista.filter((a) => a.enabled);
    const base = atienden.length ? atienden : lista;
    return { trainingMode: !!base.length && base.every((a) => !!a.trainingMode), enabled: atienden.length > 0, autoReply: base.some((a) => !!a.autoReply) };
  }

  /** Prueba rápida del agente (sin enviar mensajes reales). */
  /** El archivo de una prueba: devuelve la línea que la IA vería en un chat real, o por qué pasaría a una persona. */
  async previewFile(agentId: string, tipo: string, data: Uint8Array) {
    const { accountId } = TenantContext.current();
    if (!(await this.prisma.aiAgent.count({ where: { id: agentId, accountId } }))) throw new NotFoundException('Agente no encontrado');
    const leido = await this.files.readLoose(accountId, tipo, data);
    if (!leido.ok) return { ok: false as const, reason: leido.reason };
    const content = textoParaLaIa({ type: 'DOCUMENT', direction: 'INBOUND', body: null, payload: null, attachment: { kind: claseDeArchivo(tipo), readText: leido.text } })!;
    return { ok: true as const, content };
  }

  async preview(entrada: string | { lat: number; lng: number }, agentId?: string, history: { role: 'user' | 'assistant'; content: string }[] = []) {
    // Una ubicación de prueba se le cuenta a la IA igual que la de un cliente.
    const message = typeof entrada === 'string' ? entrada : textoParaLaIa({ type: 'LOCATION', direction: 'INBOUND', body: null, payload: entrada })!;
    const { accountId } = TenantContext.current();
    const [cfg, account, catalog, lessons] = await Promise.all([
      agentId
        ? this.prisma.aiAgent.findFirst({ where: { id: agentId, accountId } }).then((a) => {
            if (!a) throw new NotFoundException('Agente no encontrado');
            return { ...ajustes(a), id: a.id, actions: a.actions };
          })
        : this.principal(accountId),
      this.prisma.account.findUniqueOrThrow({ where: { id: accountId }, select: { name: true } }),
      this.tags.catalog(accountId),
      this.lessons.activeForPrompt(accountId),
    ]);
    const enviables = await this.enviablesDe(accountId, cfg);
    const acciones = await this.accionesDe(accountId, cfg);
    const natural = esNatural(cfg);
    const ctx = { config: cfg, accountName: account.name, tagCatalog: catalog.map((t) => t.name), lessons, files: await this.archivosDe(accountId, cfg), sendables: enviables, actions: acciones, natural };
    const result = await this.conMensajeClaro('probar a Redzy', () =>
      this.gateway.run(
        { accountId, task: 'LAB' },
        { system: buildAgentSystem(ctx), messages: [...history, { role: 'user' as const, content: acciones ? `${momentoDeAcciones(acciones).join('\n')}\n\n${message}` : message }], schema: schemaDelTurno(!!acciones, natural), maxTokens: 2000 },
      ),
    );
    const files = this.elegidos(result.data?.files, enviables).map((f) => ({ name: f.name, kind: f.kind }));
    // En la prueba solo se dice lo que haría. No hay cliente: se toma como recién llegado a la primera etapa.
    const probado = result.data as AgentTurn | undefined;
    const nombrado = probado && anunciado(probado, [probado.reply, ...(probado.more ?? [])].join(' '), acciones);
    const pedida = nombrado ? { ...probado.actions, assignTo: nombrado.name } : probado?.actions;
    const simulado = acciones?.embudo ? { ...acciones, embudo: { ...acciones.embudo, opportunityId: 'prueba', actual: acciones.embudo.etapas[0] ?? null } } : acciones;
    const dicho = [...history.filter((h) => h.role === 'user').map((h) => h.content), message];
    const haria = simulado ? (await this.actions.planear(accountId, 'prueba', pedida, simulado, dicho)).map((a) => describir(a, false)) : [];
    return { ...result.data, reply: natural && probado?.reply ? mensajesDe(probado.reply, probado.more).join(SEPARADOR) : result.data?.reply, actions: haria, files, sent: message, model: result.model, isFallback: result.isFallback, costUsd: result.costUsd };
  }
}

/** La IA no atiende este chat: lo lleva una persona (o la IA está en pausa o ya lo entregó). */
function respondioUnaPersona(m: { direction: string; senderType?: string | null; status?: string | null }) {
  return m.direction === 'OUTBOUND' && m.senderType === 'USER' && m.status !== 'FAILED';
}

const esNatural = (cfg: object) => (cfg as { naturalConversation?: boolean }).naturalConversation !== false;

function atendidoPorPersona(c: { status: string; aiEnabled: boolean; aiState: string }) {
  return c.status !== 'BOT' || !c.aiEnabled || c.aiState !== 'ATTENDING';
}
