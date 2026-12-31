import { Processor, WorkerHost } from '@nestjs/bullmq';
import type { Job } from 'bullmq';
import { RoutingService, SLA_QUEUE } from './routing.service.js';

@Processor(SLA_QUEUE)
export class SlaProcessor extends WorkerHost {
  constructor(private readonly routing: RoutingService) {
    super();
  }

  async process(job: Job<{ accountId: string; conversationId: string; awaitingSince: string; userId: string }>) {
    if (job.name === 'ausente') return this.routing.pasarPorAusencia(job.data.accountId, job.data.userId);
    await this.routing.checkSla(job.data.accountId, job.data.conversationId, job.data.awaitingSince);
  }
}
