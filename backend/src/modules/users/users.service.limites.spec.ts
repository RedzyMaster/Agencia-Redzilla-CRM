import { ForbiddenException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { TenantContext } from '../../common/context/tenant-context.js';
import { UsersService } from './users.service.js';

/** A5 · Tope de personas: invitar y reactivar piden cupo; con el tope lleno no se crea nada. */
function montar(hayCupo: boolean) {
  const prisma = {
    invitation: { create: vi.fn(async () => ({})), count: vi.fn(async () => 0), updateMany: vi.fn(async () => ({ count: 0 })) },
    $transaction: vi.fn(),
    $executeRaw: vi.fn(async () => 0),
    membership: {
      findMany: vi.fn(async () => [{ user: { email: 'Juan.Perez@x.co' } }]),
      findFirst: vi.fn(async () => ({ id: 'm1', role: 'ADVISOR', isActive: false, userId: 'u2', canManageTemplates: false, canSendBroadcasts: false })),
      update: vi.fn(async () => ({})),
    },
    user: { findUnique: vi.fn(async () => ({ email: 'dueno@x.co' })) },
  };
  prisma.$transaction.mockImplementation(async (fn: (tx: unknown) => Promise<unknown>) => fn(prisma));
  const limits = {
    asegurarCupo: vi.fn(async () => {
      if (!hayCupo) throw new ForbiddenException({ code: 'PLAN_LIMIT', message: 'tope' });
    }),
    avisarSiToca: vi.fn(async () => undefined),
  };
  const tenancy = { isSelfService: vi.fn(async () => false) };
  const service = new UsersService(prisma as never, { randomToken: () => 't', sha256: (s: string) => s } as never, {} as never, { log: vi.fn() } as never, undefined, tenancy as never, undefined, limits as never);
  return { service, prisma, limits };
}
const ctx = { userId: 'u1', accountId: 'a1', role: 'OWNER' as const, isPlatformAdmin: false };

describe('equipo · tope de personas (A5)', () => {
  it('con el tope lleno no deja invitar y no crea la invitación', async () => {
    const { service, prisma, limits } = montar(false);
    await TenantContext.run(ctx, async () => {
      await expect(service.invite('nuevo@x.co', 'ADVISOR')).rejects.toBeInstanceOf(ForbiddenException);
    });
    expect(limits.asegurarCupo).toHaveBeenCalledWith('a1', 'users');
    expect(prisma.invitation.create).not.toHaveBeenCalled();
  });

  it('reenviar la invitación de un correo ya pendiente no pide cupo (no suma a nadie)', async () => {
    const { service, prisma, limits } = montar(false);
    prisma.invitation.count.mockResolvedValue(1);
    await TenantContext.run(ctx, () => service.invite('Ya@x.co', 'ADVISOR'));
    expect(limits.asegurarCupo).not.toHaveBeenCalled();
    expect(prisma.invitation.count).toHaveBeenCalledWith({ where: expect.objectContaining({ accountId: 'a1', email: 'ya@x.co', acceptedAt: null }) });
    expect(prisma.invitation.create).toHaveBeenCalledOnce();
  });

  it('con cupo crea la invitación y revisa el aviso del 80 %', async () => {
    const { service, prisma, limits } = montar(true);
    await TenantContext.run(ctx, () => service.invite('nuevo@x.co', 'ADVISOR'));
    expect(prisma.invitation.create).toHaveBeenCalledOnce();
    expect(limits.avisarSiToca).toHaveBeenCalledWith('a1', 'users');
  });

  it('PATCH isActive:true sobre alguien que ya está activo no pide cupo', async () => {
    const { service, prisma, limits } = montar(false);
    prisma.membership.findFirst.mockResolvedValue({ id: 'm1', role: 'ADVISOR', isActive: true, userId: 'u2', canManageTemplates: false, canSendBroadcasts: false });
    await TenantContext.run(ctx, () => service.updateMember('m1', { isActive: true }));
    expect(limits.asegurarCupo).not.toHaveBeenCalled();
    expect(prisma.membership.update).toHaveBeenCalledOnce();
  });

  it('volver a activar a alguien con el tope lleno se rechaza; desactivar o cambiar el cargo no pide cupo', async () => {
    const { service, prisma, limits } = montar(false);
    await TenantContext.run(ctx, async () => {
      await expect(service.updateMember('m1', { isActive: true })).rejects.toBeInstanceOf(ForbiddenException);
      expect(prisma.membership.update).not.toHaveBeenCalled();
      await service.updateMember('m1', { role: 'MANAGER' });
      expect(prisma.membership.update).toHaveBeenCalledOnce();
    });
    expect(limits.asegurarCupo).toHaveBeenCalledTimes(1);
  });
});

describe('equipo · invitaciones por correo de una cuenta registrada sola', () => {
  function porCorreo(delDia: number) {
    const m = montar(true);
    // Primero se cuentan las pendientes de ese correo, luego las de la cuenta en el día y por último las enviadas al destino.
    m.prisma.invitation.count.mockImplementation((async (args: { where: { createdAt?: unknown; accountId?: string } }) => (args.where.createdAt && args.where.accountId ? delDia : 0)) as never);
    const user = m.prisma.user as unknown as Record<string, unknown>;
    user.findUniqueOrThrow = vi.fn(async () => ({ email: 'dueno@x.co' }));
    const mail = { assertEnabled: vi.fn(), send: vi.fn() };
    const service = new UsersService(m.prisma as never, { randomToken: () => 't', sha256: (s: string) => s } as never, {} as never, { log: vi.fn() } as never, undefined, { isSelfService: vi.fn(async () => true) } as never, mail as never, m.limits as never);
    return { ...m, service, mail };
  }

  it('con 30 en el día (canceladas incluidas) responde 429 y no escribe a nadie', async () => {
    const { service, prisma, mail } = porCorreo(30);
    await expect(TenantContext.run(ctx, () => service.invite('otra@x.co', 'ADVISOR'))).rejects.toMatchObject({ status: 429 });
    expect(prisma.invitation.create).not.toHaveBeenCalled();
    expect(mail.send).not.toHaveBeenCalled();
    const conteo = (prisma.invitation.count.mock.calls as unknown as [{ where: Record<string, unknown> }][]).map((c) => c[0].where).find((w) => w.createdAt && w.accountId)!;
    // Sin filtrar por vigencia: cancelar no reinicia el tope.
    expect(Object.keys(conteo).sort()).toEqual(['accountId', 'createdAt']);
  });

  it('con 29 la envía, anula antes la pendiente de ese correo solo en su cuenta y devuelve el enlace para copiarlo', async () => {
    const { service, prisma, mail } = porCorreo(29);
    await expect(TenantContext.run(ctx, () => service.invite('Otra@x.co', 'ADVISOR'))).resolves.toEqual({ inviteUrl: expect.stringMatching(/\/invitacion\/t$/), sentTo: 'otra@x.co' });
    expect(prisma.invitation.updateMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ accountId: 'a1', email: 'otra@x.co' }) }));
    expect(mail.send).toHaveBeenCalledOnce();
  });
});

describe('equipo · el propietario no pierde ni comparte su rango', () => {
  it('no se le invita, sin importar mayúsculas; un correo parecido sí entra', async () => {
    const { service, prisma } = montar(true);
    await expect(TenantContext.run(ctx, () => service.invite('juan.perez@X.co', 'ADVISOR'))).rejects.toMatchObject({ status: 400 });
    expect(prisma.invitation.create).not.toHaveBeenCalled();
    await TenantContext.run(ctx, () => service.invite('juan_perez@x.co', 'ADVISOR'));
    expect(prisma.invitation.create).toHaveBeenCalledOnce();
  });

  it('nadie pasa a ser propietario cambiando su cargo', async () => {
    const { service, prisma } = montar(true);
    await expect(TenantContext.run(ctx, () => service.updateMember('m1', { role: 'OWNER' }))).rejects.toMatchObject({ status: 400 });
    expect(prisma.membership.update).not.toHaveBeenCalled();
  });
});
