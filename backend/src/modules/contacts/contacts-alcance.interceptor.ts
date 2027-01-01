import { Injectable, NotFoundException, type CallHandler, type ExecutionContext, type NestInterceptor } from '@nestjs/common';
import { TenantContext } from '../../common/context/tenant-context.js';
import { IdentityService } from '../identity/identity.service.js';

/** Rol «Personalizado»: nada de un contacto (`contacts/:id/...`) se lee ni se cambia si está fuera de lo que ve. */
@Injectable()
export class ContactsAlcanceInterceptor implements NestInterceptor {
  constructor(private readonly identity: IdentityService) {}

  async intercept(context: ExecutionContext, next: CallHandler) {
    const req = context.switchToHttp().getRequest<{ params?: { id?: string }; route?: { path?: string } }>();
    const id = req.params?.id;
    const scope = id ? TenantContext.current() : null;
    if (scope?.permisos && /contacts\/:id(\/|$)/.test(req.route?.path ?? '') && !(await this.identity.puedeVer(scope, id!))) {
      throw new NotFoundException('Contacto no encontrado');
    }
    return next.handle();
  }
}
