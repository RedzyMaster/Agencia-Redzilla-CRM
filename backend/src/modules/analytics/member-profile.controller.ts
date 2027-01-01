import { Controller, Get, Param, Query } from '@nestjs/common';
import { z } from 'zod';
import { AccountScoped, Permiso } from '../../common/decorators/auth.decorators.js';
import { MemberProfileService } from './member-profile.service.js';

const rango = z
  .object({
    from: z.iso.datetime({ offset: true }),
    to: z.iso.datetime({ offset: true }),
    /** Filtro de las cifras: todo un tipo de canal, o un canal (número) concreto. */
    channelType: z.enum(['WHATSAPP', 'WEBCHAT', 'INSTAGRAM', 'MESSENGER', 'TELEGRAM', 'TIKTOK']).optional(),
    channelId: z.string().trim().min(1).max(64).optional(),
  })
  .refine((r) => new Date(r.from) <= new Date(r.to), 'La fecha inicial debe ser anterior a la final');

@Controller('members')
export class MemberProfileController {
  constructor(private readonly profiles: MemberProfileService) {}

  @AccountScoped('OWNER', 'ADMIN')
  @Permiso('verAsesores')
  @Get('workload')
  workload() {
    return this.profiles.workload();
  }

  @AccountScoped('OWNER', 'ADMIN')
  @Permiso('verAsesores')
  @Get(':id/profile')
  profile(@Param('id') id: string, @Query({ schema: rango }) q: z.infer<typeof rango>) {
    return this.profiles.profile(id, { from: new Date(q.from), to: new Date(q.to), channelType: q.channelType, channelId: q.channelId });
  }
}
