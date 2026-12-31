import { HttpException, Logger } from '@nestjs/common';

/** El motivo que se le muestra al equipo: el de la regla que lo impidió, nunca un error interno (rutas, base de datos). */
export const motivoDeFallo = (err: unknown) => {
  if (err instanceof HttpException) return err.message;
  // El detalle queda en el registro del servidor, para poder diagnosticarlo.
  new Logger('EnvioDelAgente').error(err instanceof Error ? (err.stack ?? err.message) : String(err));
  return 'No se pudo leer o entregar el archivo';
};
