import { Processor, WorkerHost } from '@nestjs/bullmq';
import type { Job } from 'bullmq';
import { AgentService, AI_QUEUE } from './agent.service.js';

@Processor(AI_QUEUE, { concurrency: 4 })
export class AiProcessor extends WorkerHost {
  constructor(private readonly agent: AgentService) {
    super();
  }

  async process(job: Job<{ accountId: string; conversationId: string; descartes?: number; pendientes?: string[] }>) {
    await this.agent.runTurn(job.data.accountId, job.data.conversationId, job.name === 'reply' ? 'reply' : 'analyze', job.data.descartes, job.data.pendientes);
  }
}
