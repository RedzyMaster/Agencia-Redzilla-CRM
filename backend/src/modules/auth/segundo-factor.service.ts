import { ForbiddenException, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { randomBytes } from 'node:crypto';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { CryptoService } from '../../infrastructure/crypto/crypto.service.js';
import { AuditService } from '../audit/audit.service.js';
import { env } from '../../config/env.js';
import { borrarSegundoFactor } from './reiniciar-segundo-factor.js';
import { generarSecreto, pasoDelCodigo, urlParaLaAplicacion } from './totp.js';

const MAX_INTENTOS = 5;
const MINUTOS_DE_BLOQUEO = 15;
const CUANTOS_CODIGOS = 10;
/** Sin 0, O, 1, I ni L: el código se copia a mano de un papel. */
const LETRAS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const CODIGO_MALO = 'El código no es correcto. Revisa la hora de tu teléfono y escribe el que se ve ahora.';
const PASO_VENCIDO = 'Este paso venció. Escribe tu correo y contraseña de nuevo.';
const BLOQUEADO = 'Demasiados intentos. Intenta de nuevo en unos minutos.';

export type InicioDeSegundoFactor = { paso: 'codigo'; desafio: string } | { paso: 'activar'; desafio: string; secreto: string; url: string };

/** El comprobante de «la contraseña ya la dio» se firma con otra llave: no sirve como sesión en ninguna puerta. */
const llaveDelDesafio = () => `${env().JWT_ACCESS_SECRET}:segundo-factor`;

const normalizar = (codigo: string) => codigo.toUpperCase().replace(/[^A-Z0-9]/g, '');

function codigoDeRecuperacion(): string {
  // 248 es el mayor múltiplo de 31 que cabe en un byte: se descarta lo de arriba para no favorecer letras.
  let texto = '';
  while (texto.length < 10) for (const b of randomBytes(16)) if (b < 248 && texto.length < 10) texto += LETRAS[b % LETRAS.length];
  return `${texto.slice(0, 5)}-${texto.slice(5)}`;
}

/** X7 · Segundo factor de los operadores de la plataforma. */
@Injectable()
export class SegundoFactorService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly crypto: CryptoService,
    private readonly audit: AuditService,
  ) {}

  /** Tras la contraseña buena: pide el código, o entrega la clave para activarlo por primera vez. */
  async iniciar(userId: string): Promise<InicioDeSegundoFactor> {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { email: true, totpActivadoAt: true } });
    if (user.totpActivadoAt) return { paso: 'codigo', desafio: await this.desafio(userId, 'codigo') };
    const secreto = generarSecreto();
    await this.prisma.user.update({ where: { id: userId }, data: { totpSecreto: this.crypto.encrypt(secreto), totpUltimoPaso: null } });
    return { paso: 'activar', desafio: await this.desafio(userId, 'activar'), secreto, url: urlParaLaAplicacion(secreto, user.email) };
  }

  /** Primera vez: el código de la aplicación confirma que quedó bien puesta. Devuelve los códigos de recuperación. */
  async activar(desafio: string, codigo: string) {
    const userId = await this.leerDesafio(desafio, 'activar');
    const user = await this.operador(userId);
    if (user.totpActivadoAt || !user.totpSecreto) throw new UnauthorizedException(PASO_VENCIDO);
    const ultimoIntento = await this.gastarIntento(userId);
    const paso = pasoDelCodigo(this.crypto.decrypt(user.totpSecreto), codigo.trim(), Date.now());
    if (paso === null) return this.rechazar(userId, ultimoIntento);

    const codigos = Array.from({ length: CUANTOS_CODIGOS }, codigoDeRecuperacion);
    await this.prisma.$transaction(async (tx) => {
      // Si entre tanto se pidió otra clave o ya se activó, este intento no vale.
      const hecho = await tx.user.updateMany({
        where: { id: userId, totpActivadoAt: null, totpSecreto: user.totpSecreto },
        data: { totpActivadoAt: new Date(), totpUltimoPaso: paso, totpIntentos: 0, totpBloqueadoHasta: null },
      });
      if (hecho.count !== 1) throw new UnauthorizedException(PASO_VENCIDO);
      await tx.codigoDeRecuperacion.deleteMany({ where: { userId } });
      // Las sesiones de administrador de antes (abiertas solo con contraseña) no reviven al activar.
      await tx.refreshToken.deleteMany({ where: { userId, audience: 'admin' } });
      await tx.codigoDeRecuperacion.createMany({ data: codigos.map((c) => ({ userId, codeHash: this.crypto.sha256(normalizar(c)) })) });
    });
    await this.audit.logPlatform(userId, 'operador.2fa_activado', 'User', userId);
    return { userId, codigos };
  }

  /** Ingreso de cada día: el código de la aplicación o uno de recuperación. */
  async comprobar(desafio: string, codigo: string) {
    const userId = await this.leerDesafio(desafio, 'codigo');
    const { codigosRestantes } = await this.gastarCodigo(userId, codigo);
    if (codigosRestantes === undefined) await this.audit.logPlatform(userId, 'operador.2fa_ingreso', 'User', userId);
    else await this.audit.logPlatform(userId, 'operador.2fa_recuperacion', 'User', userId, undefined, { quedan: codigosRestantes });
    return { userId, codigosRestantes };
  }

  /** La propia persona cambia de teléfono: demuestra con un código que sigue siendo ella y activa otra vez. */
  async cambiarTelefono(userId: string, codigo: string) {
    await this.gastarCodigo(userId, codigo);
    await borrarSegundoFactor(this.prisma, userId, { actorId: userId, motivo: 'Cambió de teléfono' });
    return this.iniciar(userId);
  }

  async operadores(yo: string) {
    const filas = await this.prisma.user.findMany({
      where: { isPlatformAdmin: true },
      select: { id: true, name: true, email: true, totpActivadoAt: true, lastLoginAt: true },
      orderBy: { name: 'asc' },
    });
    return filas.map((u) => ({ id: u.id, name: u.name, email: u.email, segundoFactor: u.totpActivadoAt !== null, ultimoIngreso: u.lastLoginAt, soyYo: u.id === yo }));
  }

  /** Otro operador ayuda a quien perdió el teléfono y los códigos. Nunca a uno mismo: para eso hace falta un código. */
  async reiniciar(actorId: string, objetivoId: string, motivo: string) {
    if (actorId === objetivoId) throw new ForbiddenException('El tuyo no lo reinicias aquí: usa «Cambiar de teléfono» o pídeselo a otro operador.');
    const objetivo = await this.prisma.user.findFirst({ where: { id: objetivoId, isPlatformAdmin: true }, select: { id: true } });
    if (!objetivo) throw new NotFoundException('Ese operador no existe');
    await borrarSegundoFactor(this.prisma, objetivoId, { actorId, motivo });
    return { ok: true };
  }

  private desafio(userId: string, paso: 'codigo' | 'activar') {
    return this.jwt.signAsync({ sub: userId, paso }, { secret: llaveDelDesafio(), expiresIn: paso === 'codigo' ? 300 : 900 });
  }

  private async leerDesafio(desafio: string, paso: 'codigo' | 'activar') {
    try {
      const p = await this.jwt.verifyAsync<{ sub: string; paso: string }>(desafio, { secret: llaveDelDesafio() });
      if (p.paso === paso) return p.sub;
    } catch {
      /* vencido o alterado: mismo mensaje */
    }
    throw new UnauthorizedException(PASO_VENCIDO);
  }

  private async operador(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { isPlatformAdmin: true, totpSecreto: true, totpActivadoAt: true } });
    if (!user?.isPlatformAdmin) throw new UnauthorizedException(PASO_VENCIDO);
    return user;
  }

  /**
   * El intento se cuenta ANTES de mirar el código: así varias peticiones a la vez no prueban más de la cuenta.
   * Devuelve si este era el último permitido.
   */
  private async gastarIntento(userId: string): Promise<boolean> {
    const ahora = new Date();
    const libre = await this.prisma.user.updateMany({
      where: { id: userId, OR: [{ totpBloqueadoHasta: null }, { totpBloqueadoHasta: { lte: ahora } }] },
      data: { totpIntentos: { increment: 1 }, totpBloqueadoHasta: null },
    });
    if (libre.count !== 1) throw new UnauthorizedException(BLOQUEADO);
    const { totpIntentos } = await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { totpIntentos: true } });
    if (totpIntentos > MAX_INTENTOS) return this.bloquear(userId);
    return totpIntentos === MAX_INTENTOS;
  }

  private async bloquear(userId: string): Promise<never> {
    await this.prisma.user.update({ where: { id: userId }, data: { totpIntentos: 0, totpBloqueadoHasta: new Date(Date.now() + MINUTOS_DE_BLOQUEO * 60_000) } });
    throw new UnauthorizedException(BLOQUEADO);
  }

  private async rechazar(userId: string, ultimoIntento: boolean): Promise<never> {
    if (ultimoIntento) await this.prisma.user.update({ where: { id: userId }, data: { totpIntentos: 0, totpBloqueadoHasta: new Date(Date.now() + MINUTOS_DE_BLOQUEO * 60_000) } });
    throw new UnauthorizedException(CODIGO_MALO);
  }

  /** Gasta un código (de la aplicación o de recuperación) de alguien con el segundo factor activado. */
  private async gastarCodigo(userId: string, codigo: string): Promise<{ codigosRestantes?: number }> {
    const user = await this.operador(userId);
    if (!user.totpActivadoAt || !user.totpSecreto) throw new UnauthorizedException(PASO_VENCIDO);
    const ultimoIntento = await this.gastarIntento(userId);
    const limpio = normalizar(codigo);
    const exito = { totpIntentos: 0, totpBloqueadoHasta: null };

    if (/^\d{6}$/.test(limpio)) {
      const paso = pasoDelCodigo(this.crypto.decrypt(user.totpSecreto), limpio, Date.now());
      if (paso !== null) {
        // Solo avanza: el mismo código (o uno anterior) no vuelve a servir, ni con dos peticiones a la vez.
        const nuevo = await this.prisma.user.updateMany({ where: { id: userId, OR: [{ totpUltimoPaso: null }, { totpUltimoPaso: { lt: paso } }] }, data: { ...exito, totpUltimoPaso: paso } });
        if (nuevo.count === 1) return {};
      }
      return this.rechazar(userId, ultimoIntento);
    }

    const gastado = await this.prisma.codigoDeRecuperacion.updateMany({ where: { userId, codeHash: this.crypto.sha256(limpio), usedAt: null }, data: { usedAt: new Date() } });
    if (gastado.count !== 1) return this.rechazar(userId, ultimoIntento);
    await this.prisma.user.update({ where: { id: userId }, data: exito });
    return { codigosRestantes: await this.prisma.codigoDeRecuperacion.count({ where: { userId, usedAt: null } }) };
  }
}
