import { leerPermisos } from '../../common/context/permisos.js';
import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { TenantContext } from '../../common/context/tenant-context.js';
import { UsersService } from '../users/users.service.js';

/** La ficha de una persona del equipo: con qué entra, qué tiene entre manos y cuándo estuvo conectada. Siempre de la cuenta activa. */
@Injectable()
export class MemberProfileService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly users: UsersService,
  ) {}

  /** Chats abiertos y sin responder de cada persona, para la lista del equipo. */
  async workload() {
    const { accountId } = TenantContext.current();
    const abiertos = { accountId, assigneeId: { not: null }, status: { not: 'RESOLVED' as const } };
    const [todos, sinResponder] = await Promise.all([
      this.prisma.conversation.groupBy({ by: ['assigneeId'], where: abiertos, _count: { _all: true } }),
      this.prisma.conversation.groupBy({ by: ['assigneeId'], where: { ...abiertos, awaitingSince: { not: null }, person: { blockedAt: null } }, _count: { _all: true } }),
    ]);
    const esperando = new Map(sinResponder.map((c) => [c.assigneeId, c._count._all]));
    return todos.map((c) => ({ userId: c.assigneeId!, open: c._count._all, waiting: esperando.get(c.assigneeId) ?? 0 }));
  }

  async profile(membershipId: string, { from, to }: { from: Date; to: Date }) {
    const { accountId } = TenantContext.current();
    const yo = TenantContext.current();
    const member = await this.prisma.membership.findFirst({
      where: { id: membershipId, accountId },
      include: { user: { select: { id: true, name: true, email: true, avatarUrl: true, passwordHash: true, identities: { select: { provider: true, email: true } } } } },
    });
    if (!member) throw new NotFoundException('Esa persona no es de este equipo');
    const userId = member.userId;
    const abiertos = { accountId, assigneeId: userId, status: { not: 'RESOLVED' as const } };
    const rango = { gte: from, lte: to };

    const [devices, porCanal, waiting, contestados, asignados, antes, changes, nameEditable] = await Promise.all([
      this.prisma.pushSubscription.count({ where: { accountId, userId } }),
      this.prisma.conversation.groupBy({ by: ['channelId'], where: abiertos, _count: { _all: true } }),
      this.prisma.conversation.count({ where: { ...abiertos, awaitingSince: { not: null }, person: { blockedAt: null } } }),
      this.prisma.message.findMany({ where: { accountId, senderUserId: userId, direction: 'OUTBOUND', type: { not: 'NOTE' }, createdAt: rango }, distinct: ['conversationId'], select: { conversationId: true } }),
      this.prisma.conversation.findMany({ where: { accountId, assigneeId: userId, createdAt: rango, firstResponseAt: { not: null } }, select: { createdAt: true, firstResponseAt: true } }),
      // Cómo estaba al empezar el rango: el último cambio de antes.
      this.prisma.presenceLog.findFirst({ where: { accountId, userId, createdAt: { lt: from } }, orderBy: { createdAt: 'desc' }, select: { presence: true } }),
      this.prisma.presenceLog.findMany({ where: { accountId, userId, createdAt: rango }, orderBy: { createdAt: 'desc' }, take: 500, select: { presence: true, createdAt: true } }),
      this.users.nombreEditable(userId),
    ]);
    const canales = await this.prisma.channelConnection.findMany({ where: { accountId, id: { in: porCanal.map((c) => c.channelId) } }, select: { id: true, type: true } });
    const tipo = new Map(canales.map((c) => [c.id, c.type]));
    const channels = new Map<string, number>();
    for (const c of porCanal) {
      const t = tipo.get(c.channelId) ?? 'OTRO';
      channels.set(t, (channels.get(t) ?? 0) + c._count._all);
    }
    const minutos = asignados.map((c) => (c.firstResponseAt!.getTime() - c.createdAt.getTime()) / 60_000);
    const identidad = (provider: string) => member.user.identities.find((i) => i.provider === provider)?.email ?? null;

    return {
      member: {
        id: member.id,
        userId,
        name: member.user.name,
        email: member.user.email,
        avatarUrl: member.user.avatarUrl,
        role: member.role,
        isActive: member.isActive,
        presence: member.presence,
        lastSeenAt: member.lastSeenAt,
        canManageTemplates: member.canManageTemplates,
        canSendBroadcasts: member.canSendBroadcasts,
        // La ficha la ve quien puede «ver asesores»; los interruptores, solo quien los cambia o la propia persona.
        permisos: member.role === 'ADVISOR' && (yo.role === 'OWNER' || yo.role === 'ADMIN' || yo.userId === member.userId) ? leerPermisos(member.permisos) : null,
      },
      // Solo «con qué entra»: la contraseña y su huella nunca salen del servidor.
      access: { password: Boolean(member.user.passwordHash), google: identidad('google'), facebook: identidad('facebook') },
      devices,
      nameEditable,
      figures: {
        open: porCanal.reduce((s, c) => s + c._count._all, 0),
        waiting,
        answered: contestados.length,
        responseMinutes: minutos.length ? Math.round(minutos.reduce((s, m) => s + m, 0) / minutos.length) : null,
      },
      channels: [...channels].map(([type, count]) => ({ type, count })).sort((a, b) => b.count - a.count),
      connections: { before: antes?.presence ?? null, changes: changes.reverse().map((c) => ({ presence: c.presence, at: c.createdAt })) },
    };
  }
}
