import type { INestApplication } from '@nestjs/common';
import { CodigoService } from '../src/modules/auth/codigo.service.js';

/**
 * Para las pruebas que aceptan invitaciones y prueban otra cosa: el código de la invitación se da por bueno. El código en sí se
 * prueba en `ingreso-con-codigo.e2e-spec.ts`.
 */
export function sinCodigoDeInvitacion(app: INestApplication) {
  const codigos = app.get(CodigoService, { strict: false });
  const gastar = codigos.gastar.bind(codigos);
  vi.spyOn(codigos, 'gastar').mockImplementation(async (clave, codigo) => (clave.startsWith('invitacion:') ? undefined : gastar(clave, codigo)));
}
