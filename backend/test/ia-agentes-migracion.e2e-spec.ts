/**
 * La migración de «varios agentes» deja a cada cuenta respondiendo igual que antes. Corre sus INSERT reales, limitados a una
 * cuenta creada para la prueba, dentro de una transacción que al final se deshace.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { estadoDe } from '../src/modules/agents/agent-resolve.js';

const sql = readFileSync(join(import.meta.dirname, '../prisma/migrations/20270112090000_ia_varios_agentes/migration.sql'), 'utf8');
const inserts = sql.replace(/^--.*$/gm, '').split(';').map((s) => s.trim()).filter((s) => s.startsWith('INSERT'));
/** Cada INSERT, solo para una cuenta. */
const soloDe = (insert: string) => `${insert} WHERE ${insert.includes('"ChannelConnection" ch') ? 'ch."accountId"' : 'a."id"'} = $1`;

const DATOS = { name: 'Ana', instructions: 'Vende', tone: 'Cercano', knowledgeBase: 'Plan A 100', qualificationCriteria: [{ key: 'ciudad', question: '¿Ciudad?' }], replyDelaySeconds: 3 };

class Deshacer extends Error {}

describe('Migración a varios agentes', () => {
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
  afterAll(() => prisma.$disconnect());

  it.each([
    [{ enabled: false, autoReply: true, trainingMode: false }, 'OFF'],
    [{ enabled: true, autoReply: true, trainingMode: true }, 'REVIEW'],
    [{ enabled: true, autoReply: true, trainingMode: false }, 'ACTIVE'],
    [{ enabled: true, autoReply: false, trainingMode: false }, 'ASSIST'],
    [null, 'ACTIVE'],
  ])('ajustes %j: queda un agente %s con lo mismo y todos sus canales', async (ajustes, estado) => {
    expect(inserts).toHaveLength(2);
    await expect(
      prisma.$transaction(async (tx) => {
        const { agencyId } = await tx.account.findFirstOrThrow({ select: { agencyId: true } });
        const { id: accountId } = await tx.account.create({ data: { agencyId, name: 'Migración', slug: `migracion-${Date.now()}` }, select: { id: true } });
        await tx.channelConnection.create({ data: { accountId, type: 'WEBCHAT', name: 'Chat web', externalId: `${accountId}-1` } });
        await tx.channelConnection.create({ data: { accountId, type: 'WEBCHAT', name: 'Chat web 2', externalId: `${accountId}-2` } });
        if (ajustes) await tx.aiAgentConfig.create({ data: { accountId, ...ajustes, ...DATOS, qualificationCriteria: DATOS.qualificationCriteria } });
        for (const insert of inserts) await tx.$executeRawUnsafe(soloDe(insert), accountId);

        const agentes = await tx.aiAgent.findMany({ where: { accountId }, include: { channels: true } });
        expect(agentes).toHaveLength(1);
        expect(estadoDe(agentes[0])).toBe(estado);
        expect(agentes[0]).toMatchObject(ajustes ? { ...ajustes, ...DATOS } : { name: 'Redzy', replyDelaySeconds: 8 });
        expect(agentes[0].channels).toHaveLength(2);
        throw new Deshacer();
      }),
    ).rejects.toThrow(Deshacer);
  });
});
