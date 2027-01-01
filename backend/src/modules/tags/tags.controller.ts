import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post } from '@nestjs/common';
import { puede } from '../../common/context/permisos.js';
import { z } from 'zod';
import { AccountScoped, Permiso } from '../../common/decorators/auth.decorators.js';
import { TenantContext } from '../../common/context/tenant-context.js';
import { AuditService } from '../audit/audit.service.js';
import { crearSchema, tagSchema } from './tags.schemas.js';
import { TagsService } from './tags.service.js';

@Controller('tags')
export class TagsController {
  constructor(
    private readonly tags: TagsService,
    private readonly audit: AuditService,
  ) {}

  @AccountScoped()
  @Get()
  list() {
    // Cuántos contactos hay en toda la cuenta no lo ve quien solo ve los suyos (asesor) ni el observador.
    const { role } = TenantContext.current();
    const administra = puede(TenantContext.current(), 'etiquetas', role !== 'ADVISOR' && role !== 'VIEWER');
    return administra ? this.tags.listWithCounts() : this.tags.list();
  }

  @AccountScoped('OWNER', 'ADMIN', 'MANAGER')
  @Permiso('etiquetas')
  @Post()
  create(@Body({ schema: crearSchema }) body: z.infer<typeof crearSchema>) {
    return this.tags.create(body);
  }

  @AccountScoped('OWNER', 'ADMIN', 'MANAGER')
  @Permiso('etiquetas')
  @Patch(':id')
  update(@Param('id') id: string, @Body({ schema: tagSchema.partial() }) body: Partial<z.infer<typeof tagSchema>>) {
    return this.tags.update(id, body);
  }

  @AccountScoped('OWNER', 'ADMIN', 'MANAGER')
  @Permiso('etiquetas')
  @Post(':id/restaurar')
  @HttpCode(200)
  restore(@Param('id') id: string) {
    return this.tags.restore(id);
  }

  @AccountScoped('OWNER', 'ADMIN', 'MANAGER')
  @Permiso('etiquetas')
  @Delete(':id')
  @HttpCode(204)
  remove(@Param('id') id: string) {
    return this.tags.remove(id);
  }

  @AccountScoped('OWNER', 'ADMIN', 'MANAGER', 'ADVISOR')
  @Permiso('etiquetas')
  @Post('persons/:personId/:tagId')
  @HttpCode(200)
  async tag(@Param('personId') personId: string, @Param('tagId') tagId: string) {
    const { accountId, userId } = TenantContext.current();
    const tag = await this.tags.tagPerson(accountId, personId, tagId, 'MANUAL', { userId });
    await this.audit.log('person.tag.added', 'Person', personId, { tag: tag.name });
    return tag;
  }

  @AccountScoped('OWNER', 'ADMIN', 'MANAGER', 'ADVISOR')
  @Permiso('etiquetas')
  @Delete('persons/:personId/:tagId')
  @HttpCode(204)
  async untag(@Param('personId') personId: string, @Param('tagId') tagId: string) {
    const quitada = await this.tags.untagPerson(personId, tagId);
    if (quitada) await this.audit.log('person.tag.removed', 'Person', personId, { tag: quitada });
  }
}
