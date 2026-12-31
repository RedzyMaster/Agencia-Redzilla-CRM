import { HttpException } from '@nestjs/common';

/** El motivo que se le muestra al equipo: el de la regla que lo impidió, nunca un error interno (rutas, base de datos). */
export const motivoDeFallo = (err: unknown) => (err instanceof HttpException ? err.message : 'No se pudo leer o entregar el archivo');
