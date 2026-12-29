/**
 * R1 · Bajar al Básico y volver a un plan completo, contra la base de demo: lo que quedó a medias se cancela y no sale
 * ningún mensaje atrasado; lo programado para más adelante y lo nuevo siguen funcionando.
 */
import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service.js';
import { RemindersService } from '../src/modules/reminders/reminders.service.js';
import { SequencesRunner } from '../src/modules/sequences/sequences.runner.js';
import { TasksService } from '../src/modules/tasks/tasks.service.js';
import { TenancyService } from '../src/modules/tenancy/tenancy.service.js';

const HORA = 3_600_000;

describe('Volver de Básico a un plan completo (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let accountId = '';
  let userId = '';
  let planInicial = '';
  const ids = { sequence: '', tag: '', automation: '', run: '', task: '', reminders: [] as string[] };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);
    const user = await prisma.user.findFirstOrThrow({ where: { email: 'daniel@redzilla.co' }, include: { memberships: true } });
    userId = user.id;
    accountId = user.memberships[0]!.accountId;
    planInicial = (await prisma.account.findUniqueOrThrow({ where: { id: accountId } })).plan;
  });

  afterAll(async () => {
    await prisma.scheduledReminder.deleteMany({ where: { id: { in: ids.reminders } } });
    await prisma.task.deleteMany({ where: { id: ids.task } });
    await prisma.automation.deleteMany({ where: { id: ids.automation } });
    await prisma.sequence.deleteMany({ where: { id: ids.sequence } });
    await prisma.tag.deleteMany({ where: { id: ids.tag } });
    await prisma.account.update({ where: { id: accountId }, data: { plan: planInicial } });
    await app.close();
  });

  it('no sale nada atrasado, lo futuro se respeta y lo nuevo vuelve a funcionar', async () => {
    const antes = new Date(Date.now() - 48 * HORA);
    const conversation = await prisma.conversation.findFirstOrThrow({ where: { accountId } });
    const [aMedias, etiquetado] = await prisma.person.findMany({ where: { accountId, mergedIntoId: null }, take: 2, orderBy: { createdAt: 'asc' } });
    ids.tag = (await prisma.tag.create({ data: { accountId, name: `volver-${Date.now()}` } })).id;
    ids.sequence = (
      await prisma.sequence.create({
        data: { accountId, name: 'Volver e2e', isActive: true, tagId: ids.tag, activatedAt: antes, steps: { create: [{ accountId, position: 0, text: 'Hola', templateName: 'seguimiento' }] } },
      })
    ).id;
    await prisma.sequenceEnrollment.create({ data: { accountId, sequenceId: ids.sequence, personId: aMedias!.id, source: 'MANUAL', nextRunAt: antes, startedAt: antes } });
    // Etiquetado mientras estaba en Básico.
    await prisma.personTag.create({ data: { accountId, tagId: ids.tag, personId: etiquetado!.id, createdAt: new Date(Date.now() - 24 * HORA) } });
    ids.automation = (await prisma.automation.create({ data: { accountId, name: `Volver e2e ${Date.now()}`, isActive: true, trigger: { type: 'TAG_ADDED' }, graph: { nodes: [], edges: [] } } })).id;
    ids.run = (await prisma.automationRun.create({ data: { accountId, automationId: ids.automation, conversationId: conversation.id, status: 'WAITING' } })).id;
    const programado = { accountId, conversationId: conversation.id, createdById: userId, kind: 'FLOW' as const, automationId: ids.automation, label: 'e2e' };
    const vencido = await prisma.scheduledReminder.create({ data: { ...programado, runAt: antes } });
    const futuro = await prisma.scheduledReminder.create({ data: { ...programado, runAt: new Date(Date.now() + 48 * HORA) } });
    ids.reminders = [vencido.id, futuro.id];
    ids.task = (await prisma.task.create({ data: { accountId, assigneeId: userId, title: 'Volver e2e', dueAt: antes, isReminder: true } })).id;

    await prisma.account.update({ where: { id: accountId }, data: { plan: 'Básico' } });
    const mensajes = () => prisma.message.count({ where: { accountId, direction: 'OUTBOUND' } });
    const salientes = await mensajes();

    await app.get(TenancyService).setAccountPlan(accountId, 'Profesional', userId);
    const runner = app.get(SequencesRunner);
    await runner.tick(new Date(), [accountId], [ids.sequence]);
    await app.get(RemindersService).runDue();

    expect(await mensajes()).toBe(salientes);
    const enrollments = await prisma.sequenceEnrollment.findMany({ where: { sequenceId: ids.sequence } });
    expect(enrollments.map((e) => [e.personId, e.status])).toEqual([[aMedias!.id, 'STOPPED']]);
    expect((await prisma.automationRun.findUniqueOrThrow({ where: { id: ids.run } })).status).toBe('FAILED');
    expect((await prisma.scheduledReminder.findUniqueOrThrow({ where: { id: vencido.id } })).status).toBe('CANCELED');
    expect((await prisma.scheduledReminder.findUniqueOrThrow({ where: { id: futuro.id } })).status).toBe('PENDING');
    const task = await prisma.task.findUniqueOrThrow({ where: { id: ids.task } });
    expect([task.status, task.remindedAt !== null]).toEqual(['OPEN', true]);
    expect((await app.get(TasksService).dueReminders(new Date(), 500)).map((t) => t.id)).not.toContain(ids.task);

    // Lo nuevo sí entra: quien recibe la etiqueta a partir de ahora.
    await prisma.personTag.deleteMany({ where: { tagId: ids.tag, personId: etiquetado!.id } });
    await prisma.personTag.create({ data: { accountId, tagId: ids.tag, personId: etiquetado!.id, createdAt: new Date() } });
    await runner.tick(new Date(Date.now() - HORA), [accountId], [ids.sequence]);
    expect(await prisma.sequenceEnrollment.count({ where: { sequenceId: ids.sequence, personId: etiquetado!.id } })).toBe(1);
  });
});
