import { Injectable } from '@nestjs/common';
import { isAdvisorScoped, type TenantScope } from '../../common/context/tenant-context.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { AuditService } from '../audit/audit.service.js';
import { IdentityService } from '../identity/identity.service.js';
import { InboxService } from '../inbox/inbox.service.js';
import { BroadcastsService } from './broadcasts.service.js';
import { percentOf } from './counters.view.js';
import { toCsv } from './csv.js';
import { failureLabel } from './failure-reason.js';
import { estimateCost } from './pricing.js';

const DAY = 86_400_000;
export const PERIOD_DAYS = 30;
export const PAGE_SIZE = 50;

export type RecipientState = 'PENDING' | 'SENT' | 'DELIVERED' | 'READ' | 'REPLIED' | 'FAILED' | 'CANCELED';
export type RecipientFilter = 'ALL' | 'REPLIED' | 'UNREAD' | 'FAILED';

const STATE_LABEL: Record<RecipientState, string> = { PENDING: 'Por salir', SENT: 'Enviado', DELIVERED: 'Llegó', READ: 'Leyó', REPLIED: 'Respondió', FAILED: 'No llegó', CANCELED: 'Cancelado' };

const FILTERS: Record<RecipientFilter, Prisma.BroadcastRecipientWhereInput> = {
  ALL: {},
  REPLIED: { repliedAt: { not: null } },
  UNREAD: { sentAt: { not: null }, readAt: null, repliedAt: null, failedAt: null },
  FAILED: { failedAt: { not: null } },
};

interface Row {
  id: string;
  personId: string;
  conversationId: string | null;
  status: string;
  metaCode: number | null;
  reason: string | null;
  sentAt: Date | null;
  deliveredAt: Date | null;
  readAt: Date | null;
  failedAt: Date | null;
  repliedAt: Date | null;
}

const rowSelect = { id: true, personId: true, conversationId: true, status: true, metaCode: true, reason: true, sentAt: true, deliveredAt: true, readAt: true, failedAt: true, repliedAt: true } as const;

export function stateOf(r: Pick<Row, 'status' | 'sentAt' | 'deliveredAt' | 'readAt' | 'failedAt' | 'repliedAt'>): RecipientState {
  if (r.failedAt) return 'FAILED';
  if (r.repliedAt) return 'REPLIED';
  if (r.readAt) return 'READ';
  if (r.deliveredAt) return 'DELIVERED';
  if (r.sentAt) return 'SENT';
  return r.status === 'CANCELED' ? 'CANCELED' : 'PENDING';
}

/** Lo que se lee de las difusiones: resumen de 30 días, informe de una, sus destinatarios y la descarga. Nada se escribe. */
/** Con espacios, para que Excel lo lea como texto. */
const telefono = (digits: string | null | undefined) => (digits ? digits.replace(/^(\d{2})(\d{3})(\d{3})(\d+)$/, '$1 $2 $3 $4') : '');

@Injectable()
export class BroadcastReportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly broadcasts: BroadcastsService,
    private readonly identity: IdentityService,
    private readonly inbox: InboxService,
    private readonly audit: AuditService,
  ) {}

  /**
   * Las cifras de un periodo (días de Colombia; sin fechas, los últimos 30) y las del periodo anterior del mismo largo
   * (`null` si entonces no salió nada), lo gastado en cada difusión y cuántos esperan seguimiento.
   */
  async overview(scope: TenantScope, query: { from?: string; to?: string; channelId?: string } = {}, now = new Date()) {
    const until = query.to ? new Date(new Date(`${query.to}T00:00:00-05:00`).getTime() + DAY) : now;
    const since = query.from ? new Date(`${query.from}T00:00:00-05:00`) : new Date(until.getTime() - PERIOD_DAYS * DAY);
    const before = new Date(2 * since.getTime() - until.getTime());
    const rows = await this.prisma.broadcast.findMany({
      where: { ...this.broadcasts.visibleWhere(scope), ...(query.channelId ? { channelId: query.channelId } : {}), startedAt: { gte: before, ...(query.to ? { lt: until } : {}) } },
      select: { id: true, channelId: true, templateName: true, templateLanguage: true, startedAt: true, sentCount: true, readCount: true, repliedCount: true },
    });
    const costs: Record<string, number> = {};
    const period = async (list: typeof rows) => {
      const sum = (k: 'sentCount' | 'readCount' | 'repliedCount') => list.reduce((n, b) => n + b[k], 0);
      let usd = 0;
      let unpriced = 0;
      for (const b of list) {
        const cost = await this.costOf(scope.accountId, b);
        costs[b.id] = cost.usd;
        usd += cost.usd;
        unpriced += cost.unpriced;
      }
      return { broadcasts: list.length, sent: sum('sentCount'), readPct: percentOf(sum('readCount'), sum('sentCount')), replied: sum('repliedCount'), costUsd: Math.round(usd * 100) / 100, unpriced };
    };
    const current = rows.filter((b) => b.startedAt! >= since);
    const previous = rows.filter((b) => b.startedAt! < since);
    return { current: await period(current), previous: previous.length ? await period(previous) : null, costs, followUp: await this.followUpCount(scope) };
  }

  /** Cuántos contactos (visibles) esperan un seguimiento según la IA. */
  private async followUpCount(scope: TenantScope) {
    const ids = await this.inbox.personIdsWithFollowUp(scope.accountId);
    if (!isAdvisorScoped(scope)) return ids.length;
    const mine = new Set(await this.identity.findPersonIds(scope.accountId, { restrictOwnerId: scope.userId }));
    return ids.filter((id) => mine.has(id)).length;
  }

  async report(id: string, scope: TenantScope) {
    const broadcast = await this.broadcasts.findVisible(id, scope);
    const rows = await this.visibleRows(id, scope);
    const failures = new Map<string, number>();
    const replies = { firstHour: 0, firstDay: 0, later: 0 };
    let unread = 0;
    let unanswered = 0;
    for (const r of rows) {
      const state = stateOf(r);
      if (state === 'FAILED') {
        const label = failureLabel(r.metaCode, r.reason);
        failures.set(label, (failures.get(label) ?? 0) + 1);
      }
      if (state === 'SENT' || state === 'DELIVERED') unread++;
      if (state === 'READ') unanswered++;
      if (r.repliedAt && r.sentAt) {
        const elapsed = r.repliedAt.getTime() - r.sentAt.getTime();
        replies[elapsed <= DAY / 24 ? 'firstHour' : elapsed <= DAY ? 'firstDay' : 'later']++;
      }
    }
    const message = await this.inbox.templatePreview(scope.accountId, broadcast.channelId, broadcast.templateName, broadcast.templateLanguage);
    return {
      ...this.broadcasts.view(broadcast),
      message,
      cost: await this.costOf(scope.accountId, broadcast),
      failures: [...failures].map(([reason, count]) => ({ reason, count })).sort((a, b) => b.count - a.count),
      replies,
      groups: { unread, unanswered, replied: rows.filter((r) => r.repliedAt && !r.failedAt).length, failed: rows.filter((r) => r.failedAt).length },
      total: rows.length,
    };
  }

  async recipients(id: string, scope: TenantScope, filter: RecipientFilter, cursor?: string) {
    await this.broadcasts.findVisible(id, scope);
    const mine = await this.ownPeople(scope);
    const page = await this.prisma.broadcastRecipient.findMany({
      where: { accountId: scope.accountId, broadcastId: id, ...FILTERS[filter], ...(mine ? { personId: { in: mine } } : {}), ...(cursor ? { id: { gt: cursor } } : {}) },
      orderBy: { id: 'asc' },
      take: PAGE_SIZE + 1,
      select: rowSelect,
    });
    const shown = page.slice(0, PAGE_SIZE);
    const names = await this.namesOf(scope.accountId, shown);
    return {
      recipients: shown.map((r) => {
        const state = stateOf(r);
        return {
          id: r.id,
          personId: r.personId,
          conversationId: r.conversationId,
          name: names.get(r.personId) ?? 'Sin nombre',
          state,
          at: r.failedAt ?? r.repliedAt ?? r.readAt ?? r.deliveredAt ?? r.sentAt,
          failure: state === 'FAILED' ? failureLabel(r.metaCode, r.reason) : null,
        };
      }),
      nextCursor: page.length > PAGE_SIZE ? shown.at(-1)!.id : null,
    };
  }

  /** Una fila por destinatario visible, para abrir en Excel. */
  async csv(id: string, scope: TenantScope): Promise<{ name: string; content: string }> {
    const broadcast = await this.broadcasts.findVisible(id, scope);
    const rows = await this.visibleRows(id, scope);
    const names = await this.namesOf(scope.accountId, rows);
    const phones = await this.identity.phonesFor(scope.accountId, rows.map((r) => r.personId));
    const when = (d: Date | null) => (d ? new Intl.DateTimeFormat('es-CO', { timeZone: 'America/Bogota', dateStyle: 'short', timeStyle: 'short' }).format(d) : '');
    const table = [
      ['Nombre', 'Teléfono', 'Estado', 'Enviado', 'Llegó', 'Leyó', 'Respondió', 'Motivo'],
      ...rows.map((r) => {
        const state = stateOf(r);
        return [names.get(r.personId) ?? '', telefono(phones.get(r.personId)), STATE_LABEL[state], when(r.sentAt), when(r.deliveredAt), when(r.readAt), when(r.repliedAt), state === 'FAILED' ? failureLabel(r.metaCode, r.reason) : ''];
      }),
    ];
    await this.audit.log('broadcast.exported', 'Broadcast', id, { rows: rows.length });
    return { name: broadcast.name, content: toCsv(table) };
  }

  /** Para un asesor, solo sus contactos; `null`: ve todos los de la difusión. */
  private async ownPeople(scope: TenantScope): Promise<string[] | null> {
    return isAdvisorScoped(scope) ? this.identity.findPersonIds(scope.accountId, { restrictOwnerId: scope.userId }) : null;
  }

  private async visibleRows(broadcastId: string, scope: TenantScope): Promise<Row[]> {
    const mine = await this.ownPeople(scope);
    return this.prisma.broadcastRecipient.findMany({ where: { accountId: scope.accountId, broadcastId, ...(mine ? { personId: { in: mine } } : {}) }, orderBy: { id: 'asc' }, select: rowSelect });
  }

  private async namesOf(accountId: string, rows: { personId: string }[]) {
    const fields = await this.identity.fieldsFor(accountId, rows.map((r) => r.personId));
    return new Map(fields.map((f) => [f.personId, f.name ?? f.firstName ?? '']));
  }

  /** Costo estimado de lo que ya salió de una difusión. */
  private async costOf(accountId: string, b: { id: string; channelId: string; templateName: string; templateLanguage: string; startedAt: Date | null }) {
    const sent = await this.prisma.broadcastRecipient.findMany({ where: { accountId, broadcastId: b.id, sentAt: { not: null }, failedAt: null }, select: { personId: true } });
    if (!sent.length) return estimateCost(null, []);
    const template = await this.inbox.templatePreview(accountId, b.channelId, b.templateName, b.templateLanguage);
    const phones = await this.identity.phonesFor(accountId, sent.map((r) => r.personId));
    return estimateCost(template?.category, sent.map((r) => phones.get(r.personId) ?? null), b.startedAt ?? new Date());
  }
}
