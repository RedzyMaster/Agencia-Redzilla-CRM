import { Module } from '@nestjs/common';
import { AiModule } from '../ai/ai.module.js';
import { AnalyticsModule } from '../analytics/analytics.module.js';
import { ChannelsModule } from '../channels/channels.module.js';
import { ContactsModule } from '../contacts/contacts.controller.js';
import { IdentityModule } from '../identity/identity.module.js';
import { InboxModule } from '../inbox/inbox.module.js';
import { RemindersModule } from '../reminders/reminders.module.js';
import { PipelineModule } from '../pipeline/pipeline.module.js';
import { TagsModule } from '../tags/tags.module.js';
import { TasksModule } from '../tasks/tasks.module.js';
import { TenancyModule } from '../tenancy/tenancy.module.js';
import { UsersModule } from '../users/users.module.js';
import { RedzyConsultasService } from './redzy-consultas.service.js';
import { RedzyController } from './redzy.controller.js';
import { RedzyRegistroService } from './redzy-registro.service.js';
import { RedzyService } from './redzy.service.js';

@Module({
  imports: [AiModule, AnalyticsModule, ChannelsModule, ContactsModule, IdentityModule, InboxModule, PipelineModule, RemindersModule, TagsModule, TasksModule, TenancyModule, UsersModule],
  controllers: [RedzyController],
  providers: [RedzyService, RedzyRegistroService, RedzyConsultasService],
})
export class RedzyModule {}
