import { z } from 'zod';

/** La foto que la pantalla recorta y reduce antes de enviar: un JPEG pequeño dentro del propio dato. No se aceptan enlaces ni otros archivos. */
export const fotoSchema = z
  .string()
  .max(60_000, 'La foto es demasiado grande')
  .regex(/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+={0,2}$/, 'La foto debe ser una imagen JPEG');
