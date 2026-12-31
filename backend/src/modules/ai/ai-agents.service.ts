import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import { TenantContext } from '../../common/context/tenant-context.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { AiAgentFilesService } from './ai-agent-files.service.js';
import { ajustesDeEstado, estadoDe, soloDigitos, type EstadoAgente } from '../agents/agent-resolve.js';

export const MAX_AGENTES = 5;

export interface CambiosDeAgente {
  name?: string;
  state?: Exclude<EstadoAgente, 'ASSIST'>;
  testPhones?: string[];
  instructions?: string;
  tone?: string | null;
  knowledgeBase?: string;
  qualificationCriteria?: { key: string; question: string }[];
  replyDelaySeconds?: number;
  actions?: string[];
  pauseOnHumanReply?: boolean;
  naturalConversation?: boolean;
}

const CON_CANALES = { channels: { select: { channelId: true } }, _count: { select: { files: { where: { use: 'KNOWLEDGE', status: 'READY' } } } } } as const;
type Fila = Prisma.AiAgentGetPayload<{ include: typeof CON_CANALES }>;

const publico = (a: Fila) => ({
  id: a.id,
  name: a.name,
  state: estadoDe(a),
  channelIds: a.channels.map((c) => c.channelId),
  testPhones: a.testPhones,
  instructions: a.instructions,
  tone: a.tone,
  knowledgeBase: a.knowledgeBase,
  qualificationCriteria: a.qualificationCriteria,
  replyDelaySeconds: a.replyDelaySeconds,
  actions: a.actions,
  pauseOnHumanReply: a.pauseOnHumanReply,
  naturalConversation: a.naturalConversation,
  /** Archivos ya leídos: cuentan como «sabe algo» aunque no haya texto escrito. */
  readFiles: a._count?.files ?? 0,
});

/** Crear, editar y borrar los agentes de la cuenta activa. */
@Injectable()
export class AiAgentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly files: AiAgentFilesService,
  ) {}

  private get accountId() {
    return TenantContext.current().accountId;
  }

  /**
   * Antes de la primera vez, los ajustes de la cuenta se vuelven su primer agente, con todos sus canales: lo mismo que hace la
   * migración. Con identificador fijo para que dos peticiones a la vez no creen dos.
   */
  private async asegurar(accountId: string) {
    if (await this.prisma.aiAgent.count({ where: { accountId } })) return;
    const c = await this.prisma.aiAgentConfig.upsert({ where: { accountId }, create: { accountId }, update: {} });
    const id = `agt_${accountId}`;
    const canales = await this.prisma.channelConnection.findMany({ where: { accountId }, select: { id: true } });
    await this.prisma.$transaction([
      this.prisma.aiAgent.createMany({
        data: [
          {
            id,
            accountId,
            name: c.name,
            enabled: c.enabled,
            autoReply: c.autoReply,
            trainingMode: c.trainingMode,
            instructions: c.instructions,
            tone: c.tone,
            knowledgeBase: c.knowledgeBase,
            qualificationCriteria: c.qualificationCriteria as Prisma.InputJsonValue,
            replyDelaySeconds: c.replyDelaySeconds,
          },
        ],
        skipDuplicates: true,
      }),
      this.prisma.aiAgentChannel.createMany({ data: canales.map((ch) => ({ channelId: ch.id, agentId: id, accountId })), skipDuplicates: true }),
    ]);
  }

  private async fila(id: string): Promise<Fila> {
    const accountId = this.accountId;
    await this.asegurar(accountId);
    const agente = await this.prisma.aiAgent.findFirst({ where: { id, accountId }, include: CON_CANALES });
    if (!agente) throw new NotFoundException('Agente no encontrado');
    return agente;
  }

  async list() {
    const accountId = this.accountId;
    await this.asegurar(accountId);
    const agentes = await this.prisma.aiAgent.findMany({ where: { accountId }, include: CON_CANALES, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] });
    return agentes.map(publico);
  }

  async get(id: string) {
    return publico(await this.fila(id));
  }

  private async conCupo(accountId: string) {
    await this.asegurar(accountId);
    if ((await this.prisma.aiAgent.count({ where: { accountId } })) >= MAX_AGENTES) throw new BadRequestException(`Puedes tener hasta ${MAX_AGENTES} agentes`);
  }

  async create(name: string) {
    const accountId = this.accountId;
    await this.conCupo(accountId);
    const agente = await this.prisma.aiAgent.create({ data: { accountId, name, enabled: false }, include: CON_CANALES });
    await this.audit.log('ai.agent.created', 'AiAgent', agente.id, { name });
    return publico(agente);
  }

  async duplicate(id: string) {
    const origen = await this.fila(id);
    const accountId = this.accountId;
    await this.conCupo(accountId);
    const agente = await this.prisma.aiAgent.create({
      data: {
        accountId,
        name: `${origen.name} (copia)`.slice(0, 40),
        enabled: false,
        autoReply: origen.autoReply,
        trainingMode: origen.trainingMode,
        testOnly: origen.testOnly,
        testPhones: origen.testPhones,
        instructions: origen.instructions,
        tone: origen.tone,
        knowledgeBase: origen.knowledgeBase,
        qualificationCriteria: origen.qualificationCriteria as Prisma.InputJsonValue,
        replyDelaySeconds: origen.replyDelaySeconds,
        actions: origen.actions,
        pauseOnHumanReply: origen.pauseOnHumanReply,
        naturalConversation: origen.naturalConversation,
      },
      include: CON_CANALES,
    });
    await this.files.copy(accountId, id, agente.id);
    await this.audit.log('ai.agent.created', 'AiAgent', agente.id, { copyOf: id });
    return this.get(agente.id);
  }

  async update(id: string, cambios: CambiosDeAgente) {
    await this.fila(id);
    const { state, testPhones, qualificationCriteria, ...resto } = cambios;
    const agente = await this.prisma.aiAgent.update({
      where: { id },
      data: {
        ...resto,
        ...(state ? { ...ajustesDeEstado(state), trainingBefore: null } : {}),
        ...(testPhones ? { testPhones: [...new Set(testPhones.map(soloDigitos).filter(Boolean))] } : {}),
        ...(qualificationCriteria ? { qualificationCriteria: qualificationCriteria as Prisma.InputJsonValue } : {}),
      },
      include: CON_CANALES,
    });
    await this.audit.log('ai.agent.updated', 'AiAgent', id, { fields: Object.keys(cambios) });
    return publico(agente);
  }

  /** Deja al agente exactamente con esos canales; el que tenía otro agente se le quita. */
  async setChannels(id: string, channelIds: string[]) {
    await this.fila(id);
    const accountId = this.accountId;
    const ids = [...new Set(channelIds)];
    if ((await this.prisma.channelConnection.count({ where: { accountId, id: { in: ids } } })) !== ids.length) throw new NotFoundException('Canal no encontrado');
    await this.prisma.$transaction([
      this.prisma.aiAgentChannel.deleteMany({ where: { accountId, OR: [{ agentId: id }, { channelId: { in: ids } }] } }),
      this.prisma.aiAgentChannel.createMany({ data: ids.map((channelId) => ({ channelId, agentId: id, accountId })) }),
    ]);
    await this.audit.log('ai.agent.channels', 'AiAgent', id, { channelIds: ids });
    return this.get(id);
  }

  /** Sus canales quedan sin agente. El único no se borra: la cuenta volvería a los ajustes viejos (para eso está «apagado»). */
  async remove(id: string) {
    await this.fila(id);
    const accountId = this.accountId;
    if ((await this.prisma.aiAgent.count({ where: { accountId } })) === 1) throw new BadRequestException('Es tu único agente: apágalo en vez de borrarlo');
    const refs = await this.files.refs(accountId, id);
    await this.prisma.aiAgent.delete({ where: { id } });
    await this.files.cleanup(accountId, refs);
    await this.audit.log('ai.agent.deleted', 'AiAgent', id, {});
    return { deleted: true };
  }
}
