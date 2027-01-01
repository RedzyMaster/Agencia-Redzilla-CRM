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
export const CODIGO_INVALIDO = 'El código no es válido o ya venció. Pide uno nuevo.';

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

  /** Un código nuevo para `clave` (anula el anterior), o `null` si ese correo ya pidió demasiados. */
  async nuevo(clave: string, email: string): Promise<string | null> {
    const codigo = String(randomInt(0, 1_000_000)).padStart(6, '0');
    const ahora = Date.now();
    await this.prisma.accessCode.deleteMany({ where: { createdAt: { lt: new Date(ahora - DIA_MS) } } });
    // Los topes van por uso (entrar, invitación, registro): pedir muchos códigos de ingreso con el correo de otra persona no le quita la invitación.
    const uso = clave.slice(0, clave.indexOf(':') + 1);
    const creado = await deAUno(this.prisma, `codigo:${uso}${email}`, async (tx) => {
      const pedidos = (ms: number) => tx.accessCode.count({ where: { email, clave: { startsWith: uso }, createdAt: { gt: new Date(ahora - ms) } } });
      if ((await pedidos(VENTANA_DE_CORREOS_MS)) >= MAX_CORREOS_POR_VENTANA || (await pedidos(DIA_MS)) >= MAX_CODIGOS_AL_DIA) return false;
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
