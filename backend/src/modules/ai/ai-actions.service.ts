import { ConflictException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { TenantContext } from '../../common/context/tenant-context.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { IdentityService } from '../identity/identity.service.js';
import { InboxService } from '../inbox/inbox.service.js';
import { PipelineService } from '../pipeline/pipeline.service.js';
import { RoutingService } from '../routing/routing.service.js';
import { UsersService } from '../users/users.service.js';
import { TasksService } from '../tasks/tasks.service.js';
import { buscarPersona } from './buscar-persona.js';
import { aInstante, describir, type Accion, type AccionPedida, type ClaveDeAccion, type ContextoDeAcciones } from './agent-actions.js';

const DIAS_MAXIMOS = 90;

/** Entero, no como trozo de otra palabra: «Cali» no está en «calidad» ni «ana@x.co» en «mariana@x.co». */
export const aparece = (valor: string, texto: string) => new RegExp(`(?<![\\p{L}\\p{N}._+-])${valor.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}_-]|\\.[\\p{L}\\p{N}])`, 'iu').test(texto);

/**
 * Lo que el agente hace en el CRM. El modelo solo pide: aquí se comprueba cada cosa contra lo que hay (etapas abiertas,
 * campos vacíos, fechas futuras) antes de hacerla, y queda anotada en el chat con lo necesario para deshacerla.
 */
@Injectable()
export class AiActionsService {
  private readonly logger = new Logger(AiActionsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly inbox: InboxService,
    private readonly pipeline: PipelineService,
    private readonly identity: IdentityService,
    private readonly tasks: TasksService,
    private readonly routing: RoutingService,
    private readonly users: UsersService,
  ) {}

  /** Lo que el modelo necesita saber para pedir acciones. Sin cliente (chat de prueba), las etapas del embudo principal. */
  async contexto(accountId: string, activas: ClaveDeAccion[], personId?: string): Promise<ContextoDeAcciones> {
    const [cuenta, embudo, equipo] = await Promise.all([
      this.prisma.account.findUniqueOrThrow({ where: { id: accountId }, select: { timezone: true } }),
      activas.includes('STAGE') ? this.pipeline.etapasParaIa(accountId, personId) : null,
      activas.includes('ASSIGN') ? this.users.quienesRecibenChats(accountId) : undefined,
    ]);
    return { activas, zona: cuenta.timezone, ahora: new Date(), embudo, equipo };
  }

  /** De lo que pidió el modelo, solo lo encendido y lo que tiene sentido ahora. */
  async planear(accountId: string, conversationId: string, pedida: AccionPedida | null | undefined, ctx: ContextoDeAcciones, dicho: string[]): Promise<Accion[]> {
    if (!pedida || !ctx.activas.length) return [];
    const plan: Accion[] = [];
    const pedido = pedida.assignTo?.trim().slice(0, 80);
    // Primero la asignación: lo que venga después (un recordatorio) ya es de quien atiende.
    if (ctx.activas.includes('ASSIGN') && pedido) {
      const quien = buscarPersona(pedido, ctx.equipo ?? []);
      plan.push({ tipo: 'ASSIGN', userId: quien?.userId ?? null, nombre: quien?.name ?? pedido });
    } else if (ctx.activas.includes('OFF') && pedida.turnOff) plan.push({ tipo: 'OFF' });
    const nombre = pedida.stage?.trim().toLowerCase();
    if (ctx.activas.includes('STAGE') && ctx.embudo && nombre) {
      const destino = ctx.embudo.etapas.find((e) => e.name.trim().toLowerCase() === nombre);
      const actual = ctx.embudo.actual;
      if (destino && actual && destino.id !== actual.id && ctx.embudo.opportunityId) plan.push({ tipo: 'STAGE', opportunityId: ctx.embudo.opportunityId, de: actual, a: destino });
    }
    const titulo = pedida.reminder?.title?.trim().slice(0, 120);
    if (ctx.activas.includes('REMINDER') && titulo) {
      const cuando = aInstante(pedida.reminder!.date ?? '', ctx.zona);
      const enPlazo = cuando && cuando > ctx.ahora && cuando.getTime() - ctx.ahora.getTime() <= DIAS_MAXIMOS * 86_400_000;
      // Uno pendiente por chat: si no, cada mensaje del cliente crearía otro.
      if (enPlazo && !(await this.tasks.recordatorioDeIaPendiente(accountId, conversationId))) plan.push({ tipo: 'REMINDER', titulo, cuando: cuando.toISOString(), zona: ctx.zona });
    }
    if (ctx.activas.includes('DATA')) {
      // Solo lo que el cliente escribió tal cual.
      const escrito = dicho.join('\n');
      const yaAnotados = await this.anotados(accountId, conversationId);
      const datos: [campo: 'name' | 'email' | 'city', valor: string | null | undefined][] = [
        ['name', pedida.name],
        ['email', pedida.email],
        ['city', pedida.city],
      ];
      for (const [campo, crudo] of datos) {
        const valor = crudo?.trim().slice(0, 120);
        if (!valor || !aparece(valor, escrito) || yaAnotados.has(`${campo}:${valor.toLowerCase()}`)) continue;
        if (campo === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(valor)) continue;
        plan.push({ tipo: 'DATA', campo, valor });
      }
    }
    return plan;
  }

  /**
   * Datos que Redzy ya anotó alguna vez de este cliente, según sus notas. No se repiten: si una persona lo quitó (a mano o con
   * «Deshacer»), no vuelve solo porque siga escrito en el chat.
   */
  private async anotados(accountId: string, conversationId: string): Promise<Set<string>> {
    const notas = await this.prisma.message.findMany({
      where: { accountId, type: 'NOTE', senderType: 'AI', conversation: { person: { conversations: { some: { id: conversationId } } } } },
      select: { payload: true },
    });
    return new Set(
      notas.flatMap((n) => {
        const accion = (n.payload as { action?: Accion } | null)?.action;
        return accion?.tipo === 'DATA' ? [`${accion.campo}:${accion.valor.toLowerCase()}`] : [];
      }),
    );
  }

  /** Hace lo planeado y anota cada cosa. Una que falle no detiene las demás ni la conversación. */
  async ejecutar(accountId: string, conversationId: string, plan: Accion[]): Promise<void> {
    if (!plan.length) return;
    const chat = await this.inbox.findForSystem(accountId, conversationId);
    if (!chat) return;
    let actual = chat;
    for (const accion of plan) {
      try {
        const hecha = await this.hacer(accountId, actual, accion);
        if (hecha?.tipo === 'ASSIGN') actual = (await this.inbox.findForSystem(accountId, conversationId)) ?? actual;
        if (hecha) await this.inbox.addSystemNote(accountId, conversationId, `🤖 ${describir(hecha, true)}`, 'AI', { kind: 'ai-action', action: hecha as unknown as Record<string, string>, undone: false });
      } catch (e) {
        this.logger.warn(`No se pudo hacer una acción (${accion.tipo}) en el chat ${conversationId}: ${(e as Error).message}`);
      }
    }
  }

  private async hacer(accountId: string, chat: { id: string; personId: string; assigneeId: string | null; person: { ownerId: string | null } }, accion: Accion): Promise<Accion | null> {
    if (accion.tipo === 'STAGE') return (await this.pipeline.moveByAi(accountId, accion.opportunityId, accion.de.id, accion.a.id)) ? accion : null;
    if (accion.tipo === 'OFF') {
      // Si ya se entregó a una persona, la entrega se queda como está.
      const actual = await this.inbox.findForSystem(accountId, chat.id);
      await this.inbox.updateForSystem(accountId, chat.id, { aiEnabled: false, ...(actual?.aiState === 'HANDED_OFF' ? {} : { aiState: 'PAUSED' as const }) });
      return accion;
    }
    if (accion.tipo === 'ASSIGN') {
      // Pudo dejar el equipo mientras la propuesta esperaba.
      const sigue = !!accion.userId && (await this.users.puedeRecibirTareas(accountId, accion.userId));
      const antes = await this.inbox.findForSystem(accountId, chat.id);
      const hecha = { ...accion, userId: sigue ? accion.userId : null, antes: chat.assigneeId, duenoAntes: chat.person.ownerId, duenoDelTrato: (await this.prisma.opportunity.findFirst({ where: { accountId, conversationId: chat.id, closedAt: null }, select: { ownerId: true } }))?.ownerId ?? null, esperaba: antes?.awaitingSince?.toISOString() ?? null };
      const entrega = await this.routing.handoff(accountId, chat.id, { reason: describir(hecha, true), ...(hecha.userId ? { toUserId: hecha.userId } : {}) });
      return { ...hecha, tareaId: entrega?.tareaId ?? null };
    }
    if (accion.tipo === 'DATA') {
      // El correo se guarda en minúsculas: así se reconoce al deshacer.
      const valor = accion.campo === 'email' ? accion.valor.toLowerCase() : accion.valor;
      return (await this.identity.llenarSiVacio(accountId, chat.personId, accion.campo, valor)) ? { ...accion, valor } : null;
    }
    const responsable =
      chat.assigneeId ??
      chat.person.ownerId ??
      (await this.prisma.membership.findFirst({ where: { accountId, role: 'OWNER', isActive: true }, orderBy: { createdAt: 'asc' }, select: { userId: true } }))?.userId;
    if (!responsable || (await this.tasks.recordatorioDeIaPendiente(accountId, chat.id))) return null;
    const tarea = await this.tasks.createForSystem(accountId, { title: accion.titulo, dueAt: accion.cuando, conversationId: chat.id, personId: chat.personId, assigneeId: responsable, isReminder: true, suggestedByAi: true, reason: 'Lo anotó Redzy en el chat' });
    return { ...accion, taskId: tarea.id };
  }

  /** ¿Alguien del equipo escribió o reasignó el chat después de lo que hizo Redzy? */
  private async tocadoDespues(accountId: string, conversationId: string, desde: Date): Promise<boolean> {
    const [respuesta, reparto] = await Promise.all([
      this.prisma.message.findFirst({ where: { accountId, conversationId, direction: 'OUTBOUND', senderType: 'USER', type: { not: 'NOTE' }, createdAt: { gt: desde } }, select: { id: true } }),
      this.prisma.assignmentLog.findFirst({ where: { accountId, conversationId, createdAt: { gt: desde } }, select: { id: true } }),
    ]);
    return !!respuesta || !!reparto;
  }

  /** Devuelve las cosas como estaban, salvo que alguien las haya cambiado después. */
  async deshacer(conversationId: string, messageId: string) {
    const { accountId, role, userId } = TenantContext.current();
    if (role === 'VIEWER') throw new ForbiddenException('El observador no puede deshacer');
    await this.inbox.get(conversationId); // un asesor solo toca sus chats
    const nota = await this.inbox.messageForSystem(accountId, messageId);
    const datos = nota?.payload as { kind?: string; action?: Accion; undone?: boolean } | null | undefined;
    if (!nota || nota.conversationId !== conversationId || nota.type !== 'NOTE' || datos?.kind !== 'ai-action' || !datos.action) throw new NotFoundException('Eso ya no está');
    const accion = datos.action;
    // Se marca primero: dos toques a la vez no lo deshacen dos veces.
    if (!(await this.inbox.marcarAccion(accountId, messageId, { kind: 'ai-action', action: accion as unknown as Record<string, string>, undone: true, undoneBy: userId }, false))) throw new ConflictException('Eso ya se deshizo');
    let listo = false;
    try {
      if (accion.tipo === 'STAGE') listo = await this.pipeline.moveByAi(accountId, accion.opportunityId, accion.a.id, accion.de.id, userId);
      else if (accion.tipo === 'REMINDER') listo = !!accion.taskId && (await this.tasks.undoCreated(accion.taskId, { title: accion.titulo, dueAt: accion.cuando }));
      else {
        const chat = await this.inbox.findForSystem(accountId, conversationId);
        if (accion.tipo === 'DATA') listo = !!chat && (await this.identity.vaciarSiSigue(accountId, chat.personId, accion.campo, accion.valor));
        else if (chat && chat.status !== 'RESOLVED' && !(await this.tocadoDespues(accountId, conversationId, nota.createdAt))) {
          if (accion.tipo === 'OFF') {
            // Solo si sigue apagada. Una entrega a una persona no se deshace con esto.
            if (!chat.aiEnabled) {
              await this.inbox.updateForSystem(accountId, conversationId, { aiEnabled: true, ...(chat.aiState === 'PAUSED' ? { aiState: 'ATTENDING' as const, status: 'BOT' as const, slaDueAt: null } : {}) });
              listo = true;
            }
          } else if (chat.aiState === 'HANDED_OFF' && (!accion.userId || chat.assigneeId === accion.userId)) {
            if (chat.assigneeId !== (accion.antes ?? null)) await this.routing.assign(accountId, conversationId, accion.antes ?? null, 'MANUAL', { fromUserId: chat.assigneeId });
            await this.identity.setOwner(chat.personId, accion.duenoAntes ?? null);
            await this.pipeline.setOwnerForConversation(accountId, conversationId, accion.duenoDelTrato ?? null);
            if (accion.tareaId) await this.tasks.undoCreated(accion.tareaId);
            // Si el cliente escribió después y nadie le contestó, sigue esperando.
            const escribio = await this.prisma.message.findFirst({ where: { accountId, conversationId, direction: 'INBOUND', createdAt: { gt: nota.createdAt } }, select: { id: true } });
            await this.inbox.updateForSystem(accountId, conversationId, { aiEnabled: true, aiState: 'ATTENDING', status: 'BOT', slaDueAt: null, awaitingSince: escribio ? chat.awaitingSince : accion.esperaba ? new Date(accion.esperaba) : null });
            listo = true;
          }
        }
      }
    } finally {
      if (!listo) await this.inbox.marcarAccion(accountId, messageId, { kind: 'ai-action', action: accion as unknown as Record<string, string>, undone: false }, true);
    }
    if (!listo) throw new ConflictException('No se deshizo: alguien lo cambió después');
    return { undone: true };
  }
}
