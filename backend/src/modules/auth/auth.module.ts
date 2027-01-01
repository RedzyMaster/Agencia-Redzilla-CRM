import { Global, Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { ChannelsModule } from '../channels/channels.module.js';
import { SoporteModule } from '../soporte/soporte.module.js';
import { UsersModule } from '../users/users.module.js';
import { AdminAuthController } from './admin-auth.controller.js';
import { AuthController } from './auth.controller.js';
import { MemberAccessController } from './member-access.controller.js';
import { AuthService } from './auth.service.js';
import { CodigoService } from './codigo.service.js';
import { OperadoresController } from './operadores.controller.js';
import { SegundoFactorService } from './segundo-factor.service.js';
import { PasswordService } from './password.service.js';
import { PasswordResetService } from './password-reset.service.js';

@Global()
@Module({
  imports: [JwtModule.register({}), UsersModule, ChannelsModule, SoporteModule],
  controllers: [AuthController, AdminAuthController, OperadoresController, MemberAccessController],
  providers: [AuthService, CodigoService, PasswordService, PasswordResetService, SegundoFactorService],
  exports: [AuthService, CodigoService, PasswordService, PasswordResetService, JwtModule],
})
export class AuthModule {}
