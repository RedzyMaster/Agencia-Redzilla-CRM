import { ChannelsModule } from '../channels/channels.module.js';
import { TeamsModule } from '../teams/teams.module.js';
import { TeamsController } from './teams.controller.js';
import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { InboxModule } from '../inbox/inbox.module.js';
import { UsersModule } from '../users/users.module.js';
import { IdentityModule } from '../identity/identity.module.js';
import { PipelineModule } from '../pipeline/pipeline.module.js';
import { TasksModule } from '../tasks/tasks.module.js';
import { RoutingController } from './routing.controller.js';
import { RoutingService, SLA_QUEUE } from './routing.service.js';
import { SlaProcessor } from './sla.processor.js';

@Module({
  imports: [InboxModule, TeamsModule, ChannelsModule, UsersModule, IdentityModule, PipelineModule, TasksModule, BullModule.registerQueue({ name: SLA_QUEUE })],
  controllers: [RoutingController, TeamsController],
  providers: [RoutingService, SlaProcessor],
  exports: [RoutingService],
})
export class RoutingModule {}
