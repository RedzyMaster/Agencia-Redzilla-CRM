import { BadRequestException, Controller, HttpCode, NotFoundException, Param, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AccountScoped } from '../../common/decorators/auth.decorators.js';
import { TenantContext } from '../../common/context/tenant-context.js';
import { UsersService } from '../users/users.service.js';
import { PasswordResetService } from './password-reset.service.js';
import { claveEnUso, SIN_CLAVE } from './clave-en-uso.js';

/** Quien gestiona el equipo puede pedir que a una persona le llegue el enlace para cambiar su contraseña. Nunca la ve ni la escribe. */
@Controller('members')
export class MemberAccessController {
  constructor(
    private readonly users: UsersService,
    private readonly resets: PasswordResetService,
  ) {}

  @AccountScoped('OWNER', 'ADMIN')
  @Throttle({ default: { limit: 10, ttl: 3_600_000 } })
  @Post(':id/password-reset')
  @HttpCode(204)
  async send(@Param('id') id: string) {
    if (!claveEnUso()) throw new BadRequestException(SIN_CLAVE);
    const email = await this.users.correoDeMiembro(TenantContext.current().accountId, id);
    if (!email) throw new NotFoundException('Esa persona no es de este equipo');
    await this.resets.forgot(email);
    await this.users.anotarEnlaceDeClave(id);
  }
}
