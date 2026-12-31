/**
 * Qué agente de IA atiende un chat. Funciones sueltas sobre Prisma (como `estaBloqueada`): las usan la bandeja y la IA sin
 * depender una de otra. Mientras una cuenta no tenga agentes guardados, valen sus ajustes de siempre para todos los canales.
 */
import type { PrismaService } from '../../infrastructure/prisma/prisma.service.js';

export type EstadoAgente = 'OFF' | 'TEST' | 'REVIEW' | 'ACTIVE' | 'ASSIST';
type Interruptores = { enabled: boolean; autoReply: boolean; trainingMode: boolean; testOnly: boolean };

export const soloDigitos = (telefono: string) => telefono.replace(/\D/g, '');

export function estadoDe(a: Interruptores): EstadoAgente {
  if (!a.enabled) return 'OFF';
  if (a.testOnly) return 'TEST';
  if (a.trainingMode) return 'REVIEW';
  return a.autoReply ? 'ACTIVE' : 'ASSIST';
}

/** Lo que cambia al elegir un estado. ASSIST no se elige: solo lo conservan las cuentas que ya lo tenían. */
export function ajustesDeEstado(estado: Exclude<EstadoAgente, 'ASSIST'>): Partial<Interruptores> {
  if (estado === 'OFF') return { enabled: false };
  if (estado === 'TEST') return { enabled: true, testOnly: true, trainingMode: false, autoReply: true };
  if (estado === 'REVIEW') return { enabled: true, testOnly: false, trainingMode: true };
  return { enabled: true, testOnly: false, trainingMode: false, autoReply: true };
}

/** `null`: nadie de la IA atiende este chat. `sinAgentes` se usa solo si la cuenta no tiene ningún agente guardado. */
export async function agenteDelChat<T>(prisma: PrismaService, accountId: string, chat: { channelId: string; personId: string }, sinAgentes: () => Promise<T>) {
  const link = await prisma.aiAgentChannel.findFirst({ where: { channelId: chat.channelId, accountId }, include: { agent: true } });
  const agente = link?.agent;
  if (!agente) return (await prisma.aiAgent.count({ where: { accountId } })) ? null : sinAgentes();
  if (!agente.testOnly) return agente;
  const persona = await prisma.person.findFirst({ where: { id: chat.personId, accountId }, select: { identifiers: { where: { type: 'PHONE' }, select: { value: true } } } });
  return persona?.identifiers.some((i) => agente.testPhones.includes(soloDigitos(i.value))) ? agente : null;
}

/** El primer agente de la cuenta (el que edita la pantalla de siempre), si tiene alguno. */
export function agentePrincipal(prisma: PrismaService, accountId: string) {
  return prisma.aiAgent.findFirst({ where: { accountId }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] });
}

/** Un canal recién conectado queda con el agente de la cuenta si solo hay uno; con varios, lo elige la persona. */
export async function asignarCanalNuevo(prisma: PrismaService, accountId: string, channelId: string): Promise<void> {
  const agentes = await prisma.aiAgent.findMany({ where: { accountId }, select: { id: true }, take: 2 });
  if (agentes.length === 1) await prisma.aiAgentChannel.createMany({ data: [{ channelId, agentId: agentes[0].id, accountId }], skipDuplicates: true });
}

/** El agente enlazado a un canal, sin mirar el estado ni los números de prueba. */
export async function agenteDelCanal(prisma: PrismaService, accountId: string, channelId: string) {
  const enlace = await prisma.aiAgentChannel.findFirst({ where: { accountId, channelId }, include: { agent: true } });
  return enlace?.agent ?? null;
}
