import { leerReglas } from '../routing/reglas-de-reparto.js';
import type { PersonFilter } from '../identity/person-filter.js';
import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { z } from 'zod';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { TenantContext } from '../../common/context/tenant-context.js';
import { atiendeChats } from '../../common/context/permisos.js';
import { fotoSchema } from '../users/foto.js';
import { Prisma } from '../../generated/prisma/client.js';

export const equipoSchema = z.object({
  name: z.string().trim().min(1, 'Ponle un nombre al equipo').max(40),
  description: z.string().trim().max(120).nullable().default(null),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#e52228'),
  /** Sin mandarla se conserva la que había; `null` la quita. */
  image: fotoSchema.nullable().optional(),
  userIds: z.array(z.string().min(1).max(60)).max(200).default([]),
  channelIds: z.array(z.string().min(1).max(60)).max(50).default([]),
});

export type DatosDeEquipo = z.infer<typeof equipoSchema>;

/** Más equipos que estos no ordenan nada. */
const MAXIMO_DE_EQUIPOS = 30;

/** Lo que filtra «por equipo»: los equipos pedidos y la gente que hay en ellos. */
export interface FiltroDeEquipos {
  ids: string[];
  userIds: string[];
}

@Injectable()
export class TeamsService {
  constructor(private readonly prisma: PrismaService) {}

  async list() {
    const { accountId, role } = TenantContext.current();
    // Las reglas (quién no recibe, tope, horario) solo las ve quien puede cambiarlas.
    const veReglas = role === 'OWNER' || role === 'ADMIN';
    const equipos = await this.prisma.team.findMany({
      where: { accountId },
      orderBy: { createdAt: 'asc' },
      include: { members: { select: { membership: { select: { userId: true } } } } },
    });
    return equipos.map(({ members, accountId: _cuenta, lastAssignedUserId: _turno, routingRules, ...e }) => ({ ...e, routingRules: veReglas && routingRules ? leerReglas(routingRules) : null, userIds: members.map((m) => m.membership.userId) }));
  }

  async crear(datos: DatosDeEquipo) {
    const { accountId } = TenantContext.current();
    if ((await this.prisma.team.count({ where: { accountId } })) >= MAXIMO_DE_EQUIPOS) throw new BadRequestException('Ya tienes el máximo de equipos');
    return this.guardar(accountId, null, datos);
  }

  async editar(teamId: string, datos: DatosDeEquipo) {
    const { accountId } = TenantContext.current();
    await this.exigir(accountId, teamId);
    return this.guardar(accountId, teamId, datos);
  }

  async borrar(teamId: string) {
    const { accountId } = TenantContext.current();
    await this.exigir(accountId, teamId);
    await this.prisma.team.delete({ where: { id: teamId, accountId } });
  }

  private async guardar(accountId: string, teamId: string | null, { userIds, channelIds, ...datos }: DatosDeEquipo) {
    // Solo entran personas de esta cuenta que puedan atender.
    const miembros = await this.prisma.membership.findMany({ where: { accountId, userId: { in: userIds }, role: { not: 'VIEWER' } }, select: { id: true } });
    if (miembros.length !== new Set(userIds).size) throw new BadRequestException('Alguna de esas personas no puede estar en un equipo');
    const canales = [...new Set(channelIds)];
    try {
      return await this.prisma.$transaction(async (tx) => {
        const data = { ...datos, channelIds: canales };
        const equipo = teamId ? await tx.team.update({ where: { id: teamId, accountId }, data }) : await tx.team.create({ data: { ...data, accountId } });
        await tx.teamMember.deleteMany({ where: { teamId: equipo.id, accountId } });
        await tx.teamMember.createMany({ data: miembros.map((m) => ({ teamId: equipo.id, membershipId: m.id, accountId })) });
        // Un canal es de un solo equipo: se le quita a los demás.
        const otros = await tx.team.findMany({ where: { accountId, id: { not: equipo.id }, channelIds: { hasSome: canales } }, select: { id: true, channelIds: true } });
        for (const o of otros) await tx.team.update({ where: { id: o.id, accountId }, data: { channelIds: o.channelIds.filter((c) => !canales.includes(c)) } });
        return { id: equipo.id };
      });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') throw new ConflictException('Ya tienes un equipo con ese nombre');
      throw e;
    }
  }

  /** El equipo de esta cuenta, o 404 (así no se distingue el de otra de uno que no existe). */
  async exigir(accountId: string, teamId: string) {
    const equipo = await this.deLaCuenta(accountId, teamId);
    if (!equipo) throw new NotFoundException('Ese equipo no existe');
    return equipo;
  }

  deLaCuenta(accountId: string, teamId: string) {
    return this.prisma.team.findFirst({ where: { id: teamId, accountId } });
  }

  deCanal(accountId: string, channelId: string) {
    return this.prisma.team.findFirst({ where: { accountId, channelIds: { has: channelId } } });
  }

  async guardarReglas(accountId: string, teamId: string, reglas: Prisma.InputJsonValue | null) {
    await this.exigir(accountId, teamId);
    await this.prisma.team.update({ where: { id: teamId, accountId }, data: { routingRules: reglas ?? Prisma.DbNull } });
  }

  /** Ningún equipo se queda con un respaldo que ya no existe. */
  async quitarRespaldo(accountId: string, borradoId: string) {
    const equipos = await this.prisma.team.findMany({ where: { accountId }, select: { id: true, routingRules: true } });
    for (const e of equipos) {
      const reglas = e.routingRules ? leerReglas(e.routingRules) : null;
      if (reglas?.siNadie === borradoId) await this.prisma.team.update({ where: { id: e.id, accountId }, data: { routingRules: { ...reglas, siNadie: null } } });
    }
  }

  async anotarTurno(accountId: string, teamId: string, userId: string) {
    await this.prisma.team.update({ where: { id: teamId, accountId }, data: { lastAssignedUserId: userId } });
  }

  /** Quienes pueden recibir un chat del equipo. */
  async candidatos(accountId: string, teamId: string) {
    const gente = await this.prisma.membership.findMany({
      where: { accountId, isActive: true, role: { not: 'VIEWER' }, teams: { some: { teamId } } },
      select: { userId: true, presence: true, attentionScore: true, role: true, permisos: true, channelIds: true },
    });
    return gente.filter(atiendeChats);
  }

  async delUsuario(accountId: string, userId: string) {
    return this.prisma.team.findMany({ where: { accountId, members: { some: { membership: { userId } } } }, select: { id: true, routingRules: true } });
  }

  /** El filtro de contactos con sus equipos ya traducidos a personas. */
  async resolver(accountId: string, filtro: PersonFilter): Promise<PersonFilter> {
    return filtro.teamIds?.length ? { ...filtro, equipo: await this.filtro(accountId, filtro.teamIds) } : filtro;
  }

  /** De los equipos pedidos, los que son de esta cuenta y quién está en ellos. */
  async filtro(accountId: string, teamIds: string[]): Promise<FiltroDeEquipos> {
    const equipos = await this.prisma.team.findMany({
      where: { accountId, id: { in: teamIds } },
      select: { id: true, members: { select: { membership: { select: { userId: true } } } } },
    });
    return { ids: equipos.map((e) => e.id), userIds: [...new Set(equipos.flatMap((e) => e.members.map((m) => m.membership.userId)))] };
  }
}
