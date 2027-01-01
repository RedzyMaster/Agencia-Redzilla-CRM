import { randomInt } from 'node:crypto';
import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { CryptoService } from '../../infrastructure/crypto/crypto.service.js';
import { MailService } from '../../infrastructure/mail/mail.service.js';
import { env } from '../../config/env.js';
import { deAUno, MAX_CORREOS_POR_VENTANA, VENTANA_DE_CORREOS_MS } from '../../infrastructure/mail/con-tope.js';

const VIGENCIA_MS = 10 * 60_000;
const INTENTOS = 5;
const DIA_MS = 86_400_000;
/** Además del tope de cada 15 minutos: limita cuántas veces al día se puede probar suerte contra un correo. */
export const MAX_CODIGOS_AL_DIA = 20;
/**
 * Ingreso: los topes de arriba van por conexión, y estos por correo. Así quien pide códigos con el correo de otra persona
 * no le agota el cupo desde una sola conexión.
 */
export const MAX_INGRESO_POR_VENTANA = 10;
export const MAX_INGRESO_AL_DIA = 60;
export const CODIGO_INVALIDO = 'El código no es válido o ya venció. Pide uno nuevo.';

/**
 * Con IPv6 un solo aparato tiene millones de direcciones dentro de su red (/64): se cuenta la red, no la dirección.
 */
export function conexionDe(ip: string): string {
  if (!ip.includes(':') || ip.includes('.')) return ip;
  const [antes = '', despues] = ip.split('::');
  const grupos = antes.split(':').filter(Boolean);
  if (despues !== undefined) {
    const cola = despues.split(':').filter(Boolean);
    grupos.push(...Array<string>(Math.max(0, 8 - grupos.length - cola.length)).fill('0'), ...cola);
  }
  return grupos.slice(0, 4).map((g) => parseInt(g, 16).toString(16)).join(':');
}

/** Códigos de 6 números enviados al correo: de un solo uso, vencen en 10 minutos y se anulan a los 5 fallos. */
@Injectable()
export class CodigoService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly crypto: CryptoService,
    private readonly mail: MailService,
  ) {}

  get disponible(): boolean {
    return this.mail.enabled;
  }

  exigirCorreo() {
    this.mail.assertEnabled();
  }

  /**
   * La llave que acompaña a un código de ingreso: solo quien lo pidió la tiene, así otra petición no lo anula ni le gasta
   * intentos. Empieza por la huella de la conexión, que es como se cuentan sus pedidos.
   */
  solicitud(origen: string, anterior?: string): string {
    const prefijo = `${this.huella('origen', conexionDe(origen)).slice(0, 16)}.`;
    // Al reenviar se conserva (el código nuevo anula el anterior), solo si es de esta misma conexión: otra huella saltaría su tope.
    return anterior?.startsWith(prefijo) ? anterior : prefijo + this.crypto.randomToken();
  }

  /** Un código nuevo para `clave` (anula el anterior), o `null` si ese correo ya pidió demasiados. */
  async nuevo(clave: string, email: string, origen?: string): Promise<string | null> {
    const codigo = String(randomInt(0, 1_000_000)).padStart(6, '0');
    const ahora = Date.now();
    await this.prisma.accessCode.deleteMany({ where: { createdAt: { lt: new Date(ahora - DIA_MS) } } });
    // Los topes van por uso (entrar, invitación, registro): pedir muchos códigos de ingreso con el correo de otra persona no le quita la invitación.
    const uso = clave.slice(0, clave.indexOf(':') + 1);
    const creado = await deAUno(this.prisma, `codigo:${uso}${email}`, async (tx) => {
      const pedidos = (ms: number, desde?: string) =>
        tx.accessCode.count({ where: { email, createdAt: { gt: new Date(ahora - ms) }, AND: [{ clave: { startsWith: uso } }, ...(desde ? [{ clave: { contains: desde } }] : [])] } });
      const lleno = async (porVentana: number, alDia: number, desde?: string) => (await pedidos(VENTANA_DE_CORREOS_MS, desde)) >= porVentana || (await pedidos(DIA_MS, desde)) >= alDia;
      // `:<huella>.` es el comienzo de la solicitud dentro de la clave.
      const conexion = origen ? `:${this.huella('origen', conexionDe(origen)).slice(0, 16)}.` : undefined;
      if (await lleno(MAX_CORREOS_POR_VENTANA, MAX_CODIGOS_AL_DIA, conexion)) return false;
      if (conexion && (await lleno(MAX_INGRESO_POR_VENTANA, MAX_INGRESO_AL_DIA))) return false;
      await tx.accessCode.updateMany({ where: { clave, usedAt: null }, data: { usedAt: new Date() } });
      await tx.accessCode.create({ data: { clave, email, codeHash: this.huella(clave, codigo), expiresAt: new Date(ahora + VIGENCIA_MS) } });
      return true;
    });
    return creado ? codigo : null;
  }

  /** Gasta el código vigente de `clave`; cualquier otra cosa se rechaza con el mismo mensaje. */
  async gastar(clave: string, codigo: string): Promise<void> {
    const fila = await this.prisma.accessCode.findFirst({ where: { clave, usedAt: null, expiresAt: { gt: new Date() } }, orderBy: { createdAt: 'desc' } });
    if (!fila) throw new BadRequestException(CODIGO_INVALIDO);
    // El intento se cuenta antes de mirar el código, y en la base: probar muchos a la vez no se salta el tope.
    const intento = await this.prisma.accessCode.updateMany({ where: { id: fila.id, usedAt: null, attempts: { lt: INTENTOS } }, data: { attempts: { increment: 1 } } });
    if (intento.count !== 1 || !this.crypto.safeEqual(fila.codeHash, this.huella(clave, codigo))) throw new BadRequestException(CODIGO_INVALIDO);
    const usado = await this.prisma.accessCode.updateMany({ where: { id: fila.id, usedAt: null }, data: { usedAt: new Date() } });
    if (usado.count !== 1) throw new BadRequestException(CODIGO_INVALIDO);
  }

  /** El código va en el cuerpo, nunca en el asunto: el asunto queda en el registro si el envío falla. */
  enviar(email: string, codigo: string, asunto: string) {
    this.mail.send({
      to: email,
      subject: asunto,
      parrafos: ['Escribe este código en Redzy. Sirve una sola vez y vence en 10 minutos.', 'Si no lo pediste, ignora este correo.'],
      detalle: [{ etiqueta: 'Tu código', valor: codigo }],
    });
  }

  private huella(clave: string, codigo: string) {
    return this.crypto.hmacSha256Hex(env().ENCRYPTION_KEY, `${clave}:${codigo}`);
  }
}
