import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put } from '@nestjs/common';
import { z } from 'zod';
import { permisosSchema } from '../../common/context/permisos.js';
import { AccountScoped, Permiso, CurrentUser, PermitidoBloqueada, type AuthUser } from '../../common/decorators/auth.decorators.js';
import { fotoSchema } from './foto.js';
import { UsersService } from './users.service.js';
import { whatsappDuenoSchema, type WhatsappDuenoInput } from './whatsapp-dueno.js';

const roleEnum = z.enum(['OWNER', 'ADMIN', 'MANAGER', 'ADVISOR', 'VIEWER']);
const canales = z.array(z.string().max(40)).max(50);
const inviteSchema = z.object({ email: z.string().trim().toLowerCase().email(), role: roleEnum, canManageTemplates: z.boolean().optional(), canSendBroadcasts: z.boolean().optional(), permisos: permisosSchema.optional(), channelIds: canales.optional() });
const updateMemberSchema = z.object({ role: roleEnum.optional(), isActive: z.boolean().optional(), canManageTemplates: z.boolean().optional(), canSendBroadcasts: z.boolean().optional(), permisos: permisosSchema.optional(), channelIds: canales.optional() });
const viewSchema = z.object({ ficha: z.boolean().nullable().optional(), menuCompacto: z.boolean().nullable().optional() });
const nombreSchema = z.object({ name: z.string().trim().min(2).max(80) });
const fotoBody = z.object({ photo: fotoSchema.nullable() });
const presenceSchema = z.object({ presence: z.enum(['ONLINE', 'BUSY', 'OFFLINE']) });

@Controller('members')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @AccountScoped()
  @Get()
  list() {
    return this.users.listMembers();
  }

  @AccountScoped('OWNER', 'ADMIN', 'MANAGER')
  @Permiso('invitar')
  @Post('invite')
  invite(@Body({ schema: inviteSchema }) body: z.infer<typeof inviteSchema>) {
    return this.users.invite(body.email, body.role, body);
  }

  @AccountScoped('OWNER', 'ADMIN', 'MANAGER')
  @Permiso('invitar')
  @Delete('invitations/:id')
  @HttpCode(204)
  cancelInvitation(@Param('id') id: string) {
    return this.users.cancelInvitation(id);
  }

  @AccountScoped('OWNER', 'ADMIN')
  @Patch(':id')
  update(@Param('id') id: string, @Body({ schema: updateMemberSchema }) body: z.infer<typeof updateMemberSchema>) {
    return this.users.updateMember(id, body);
  }

  @AccountScoped('OWNER', 'ADMIN')
  @Delete(':id')
  @HttpCode(204)
  remove(@Param('id') id: string) {
    return this.users.removeMember(id);
  }

  @AccountScoped('OWNER', 'ADMIN')
  @Patch(':id/name')
  rename(@Param('id') id: string, @Body({ schema: nombreSchema }) body: z.infer<typeof nombreSchema>) {
    return this.users.renameMember(id, body.name);
  }

  @AccountScoped()
  @Get('me/view')
  viewPreferences() {
    return this.users.getViewPreferences();
  }

  @AccountScoped()
  @Put('me/view')
  setViewPreferences(@Body({ schema: viewSchema }) body: z.infer<typeof viewSchema>) {
    return this.users.setViewPreferences(body);
  }

  @AccountScoped()
  @Patch('me/presence')
  presence(@Body({ schema: presenceSchema }) body: z.infer<typeof presenceSchema>) {
    return this.users.setPresence(body.presence);
  }
}

/** P4 · Lo que es de la persona y no de una cuenta: su nombre y su WhatsApp. Sin X-Account-Id, y solo toca su propia fila. Sigue abierto con la cuenta bloqueada. */
@PermitidoBloqueada()
@Controller('perfil')
export class PerfilController {
  constructor(private readonly users: UsersService) {}

  @Patch('nombre')
  nombre(@CurrentUser() user: AuthUser, @Body({ schema: nombreSchema }) body: z.infer<typeof nombreSchema>) {
    return this.users.guardarNombre(user.id, body.name);
  }

  @Patch('foto')
  foto(@CurrentUser() user: AuthUser, @Body({ schema: fotoBody }) body: z.infer<typeof fotoBody>) {
    return this.users.guardarFoto(user.id, body.photo);
  }

  @Patch('whatsapp')
  whatsapp(@CurrentUser() user: AuthUser, @Body({ schema: whatsappDuenoSchema }) body: WhatsappDuenoInput) {
    return this.users.guardarWhatsapp(user.id, body.whatsapp);
  }
}
