/**
 * Las pruebas no comparten colas con ningún otro servidor conectado al mismo Redis. Con la cola compartida, un Redzilla
 * encendido en el equipo se llevaba los mensajes de las pruebas y estas fallaban por tiempo de espera.
 */
import { INestApplication } from '@nestjs/common';
import { getQueueToken } from '@nestjs/bullmq';
import { Test } from '@nestjs/testing';
import { Queue } from 'bullmq';
import { AppModule } from '../src/app.module.js';
import { AI_QUEUE } from '../src/modules/ai/agent.service.js';
import { INBOUND_QUEUE } from '../src/modules/inbox/inbox.types.js';

describe('Colas propias de las pruebas', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('las colas de mensajes y de IA no son las del servidor normal', () => {
    for (const name of [INBOUND_QUEUE, AI_QUEUE]) {
      const queue = app.get<Queue>(getQueueToken(name), { strict: false });
      expect(queue.opts.prefix).toMatch(/^redzy-e2e-[a-z0-9-]+$/);
    }
  });
});
