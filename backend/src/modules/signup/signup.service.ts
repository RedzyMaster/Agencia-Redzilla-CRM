import { BadRequestException, Injectable } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { CryptoService } from '../../infrastructure/crypto/crypto.service.js';
import { MailService } from '../../infrastructure/mail/mail.service.js';
import { CodigoService, CODIGO_INVALIDO } from '../auth/codigo.service.js';
import { env } from '../../config/env.js';
import { AuthService } from '../auth/auth.service.js';
import { PasswordService } from '../auth/password.service.js';
import { deAUno, MAX_CORREOS_POR_VENTANA, VENTANA_DE_CORREOS_MS } from '../../infrastructure/mail/con-tope.js';
import { PasswordResetService } from '../auth/password-reset.service.js';
import { TenancyService } from '../tenancy/tenancy.service.js';
import type { RegisterInput, VerifyInput } from './signup.schemas.js';

const VIGENCIA_MS = 24 * 60 * 60_000;
const ENLACE_INVALIDO = 'El enlace no es válido o ya venció. Crea tu cuenta otra vez para recibir uno nuevo.';

/**
 * Registro público. La cuenta no existe hasta que se abre el enlace: cada registro pendiente guarda su propio nombre y
 * contraseña, así que un segundo registro con el mismo correo no pisa lo que la persona escribió en el primero.
 */
@Injectable()
export class SignupService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly crypto: CryptoService,
    private readonly passwords: PasswordService,
    private readonly mail: MailService,
    private readonly auth: AuthService,
    private readonly resets: PasswordResetService,
    private readonly tenancy: TenancyService,
    private readonly codigos: CodigoService,
  ) {}

  /**
   * La respuesta es la misma exista o no el correo. Devuelve la llave del registro, que solo tiene quien lo pidió: con ella y el
   * código del correo se crea la cuenta.
   */
  async register(input: RegisterInput): Promise<string> {
    this.codigos.exigirCorreo();
    const token = this.crypto.randomToken();
    const existing = await this.resets.findByEmail(input.email);
    if (existing) {
      await this.resets.sendAccountExists(existing);
      return token;
    }

    const ahora = Date.now();
    await this.prisma.pendingSignup.deleteMany({ where: { expiresAt: { lt: new Date(ahora) } } });
    const creado = await deAUno(this.prisma, `registro:${input.email}`, async (tx) => {
      const recientes = await tx.pendingSignup.count({ where: { email: input.email, createdAt: { gt: new Date(ahora - VENTANA_DE_CORREOS_MS) } } });
      if (recientes >= MAX_CORREOS_POR_VENTANA) return null;
      return tx.pendingSignup.create({
        data: { email: input.email, businessName: input.businessName, tokenHash: this.crypto.sha256(token), expiresAt: new Date(ahora + VIGENCIA_MS), termsVersion: input.termsVersion, termsAcceptedAt: new Date(ahora) },
      });
    });
    if (creado) await this.mandarCodigo(creado);
    return token;
  }

  /** «Reenviar código» del registro. Una llave que no es de ningún registro no hace nada, sin decirlo. */
  async reenviar(token: string) {
    this.codigos.exigirCorreo();
    const pending = await this.prisma.pendingSignup.findFirst({ where: { tokenHash: this.crypto.sha256(token), expiresAt: { gt: new Date() } } });
    if (pending && !pending.passwordHash) await this.mandarCodigo(pending);
  }

  private async mandarCodigo(pending: { id: string; email: string }) {
    const codigo = await this.codigos.nuevo(`registro:${pending.id}`, pending.email);
    // Sin nada escrito por quien pide: el correo llega a una dirección que todavía no demostró ser suya.
    if (codigo) this.codigos.enviar(pending.email, codigo, 'Para crear tu cuenta en Redzy');
  }

  /** A8 · Alguien demostró el correo entrando con Google: sus registros pendientes de ese correo ya no valen. */
  async descartarPendientes(tx: Prisma.TransactionClient, email: string) {
    await tx.pendingSignup.deleteMany({ where: { email } });
  }

  /** El código prueba que el buzón es suyo; la llave del registro, que es quien pidió la cuenta. */
  async verify(input: VerifyInput) {
    const pending = await this.prisma.pendingSignup.findFirst({ where: { tokenHash: this.crypto.sha256(input.token), expiresAt: { gt: new Date() } } });
    // Sin aceptación guardada (registro de antes de S8) no se crea la cuenta: hay que registrarse otra vez.
    // Sin registro se responde lo mismo que con un código malo: así no se sabe si el correo ya tenía cuenta.
    if (!pending?.termsVersion || !pending.termsAcceptedAt) throw new BadRequestException(input.password ? ENLACE_INVALIDO : CODIGO_INVALIDO);
    if (pending.passwordHash) {
      // Enlaces enviados antes del código.
      if (!input.password || !(await this.passwords.verify(input.password, pending.passwordHash))) {
        throw new BadRequestException('Esa no es la contraseña que elegiste al crear la cuenta. Si no la recuerdas, pide otro enlace.');
      }
    } else {
      // Igual que con un correo que ya tenía cuenta: una contraseña solo la traen los enlaces antiguos.
      if (input.password) throw new BadRequestException(ENLACE_INVALIDO);
      if (!input.codigo) throw new BadRequestException(CODIGO_INVALIDO);
      await this.codigos.gastar(`registro:${pending.id}`, input.codigo);
    }
    if (await this.resets.findByEmail(pending.email)) throw new BadRequestException('Ya tienes una cuenta con este correo. Entra como siempre.');

    const userId = await this.tenancy.createSelfServiceAccount(
      {
        email: pending.email,
        businessName: pending.businessName,
        passwordHash: pending.passwordHash,
        aceptacion: { version: pending.termsVersion, via: 'correo', acceptedAt: pending.termsAcceptedAt },
      },
      // Se gasta el enlace en la misma transacción que crea la cuenta: solo una petición gana.
      async (tx) => {
        const spent = await tx.pendingSignup.deleteMany({ where: { id: pending.id } });
        if (spent.count !== 1) throw new BadRequestException(ENLACE_INVALIDO);
        await tx.pendingSignup.deleteMany({ where: { email: pending.email } });
      },
    );
    return this.auth.openSession(userId);
  }
}
