import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { CryptoService } from '../../infrastructure/crypto/crypto.service.js';
import { TenantContext } from '../../common/context/tenant-context.js';
import { UsersService } from '../users/users.service.js';
import { WebPushClient, type PushPayload } from './web-push.client.js';

export interface SubscribeInput {
  endpoint: string;
  keys: { p256dh: string; auth: string };
  userAgent?: string;
}

interface StoredKeys {
  p256dh: string;
  auth: string;
}

/** Códigos con los que el servicio push avisa que el dispositivo ya no existe. */
const GONE = new Set([404, 410]);

/**
 * J5 · El aviso de quien tiene varias cuentas: el título es la cuenta, para que no haya duda; al tocarlo se abre en ella, y no
 * reemplaza al aviso igual de otra. Sin número sobre el icono: el que llega cuenta solo lo de una cuenta.
 */
function conLaCuenta({ badge: _badge, ...aviso }: PushPayload, cuenta: { accountId: string; name: string }): PushPayload {
  return {
    ...aviso,
    title: `Cuenta: ${cuenta.name}`,
    body: `${aviso.title}\n${aviso.body}`,
    url: `${aviso.url}${aviso.url.includes('?') ? '&' : '?'}cuenta=${encodeURIComponent(cuenta.accountId)}`,
    tag: `${cuenta.accountId}:${aviso.tag}`,
  };
}

@Injectable()
export class PushService {
  private readonly logger = new Logger(PushService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly crypto: CryptoService,
    private readonly client: WebPushClient,
    private readonly users: UsersService,
  ) {}

  /** Clave pública que el navegador necesita para suscribirse. `null` = los avisos están apagados. */
  publicKey() {
    return { enabled: this.client.enabled, publicKey: this.client.enabled ? this.client.publicKey : null };
  }

  /**
   * Guarda el dispositivo del usuario en la cuenta activa. El `endpoint` es único: si el mismo navegador
   * se vuelve a suscribir (otro usuario en un equipo compartido, o renovación), la fila cambia de dueño.
   */
  async subscribe(input: SubscribeInput) {
    const { accountId, userId } = TenantContext.current();
    const keysEncrypted = this.crypto.encrypt(JSON.stringify(input.keys satisfies StoredKeys));
    const row = await this.prisma.pushSubscription.upsert({
      where: { endpoint: input.endpoint },
      create: { accountId, userId, endpoint: input.endpoint, keysEncrypted, userAgent: input.userAgent },
      update: { accountId, userId, keysEncrypted, userAgent: input.userAgent },
      select: { id: true },
    });
    return { id: row.id };
  }

  /** Quita un dispositivo propio. Idempotente: borrar uno que no existe (o ajeno) no falla ni revela nada. */
  async unsubscribe(endpoint: string) {
    const { userId } = TenantContext.current();
    // J5 · El dispositivo es de la persona, no de la cuenta que tenga abierta: se busca por persona. Nadie toca el de otra.
    await this.prisma.pushSubscription.deleteMany({ where: { endpoint, userId } });
  }

  /**
   * Quién tiene avisos activados en la cuenta activa: cuántos dispositivos y la última entrega lograda.
   * Solo cuenta y fechas; el endpoint y las claves del dispositivo nunca salen del servicio.
   */
  async membersStatus() {
    const { accountId } = TenantContext.current();
    // J5 · Un dispositivo recibe los avisos de todas las cuentas de su dueño, se haya guardado desde la que sea.
    const equipo = await this.users.activeMembers(accountId);
    const rows = await this.prisma.pushSubscription.groupBy({
      by: ['userId'],
      where: { userId: { in: equipo.map((m) => m.userId) } },
      _count: { _all: true },
      _max: { lastSuccessAt: true },
    });
    return {
      enabled: this.client.enabled,
      members: rows.map((row) => ({ userId: row.userId, devices: row._count._all, lastSuccessAt: row._max.lastSuccessAt })),
    };
  }

  /**
   * Avisa de algo de una cuenta a todos los dispositivos de una persona, tengan abierta la cuenta que tengan (J5). Solo si sigue
   * activa en esa cuenta; con varias, el aviso dice de cuál es y al tocarlo la abre. Nunca lanza: un aviso que falla no debe romper
   * el flujo de negocio que lo originó (asignar, vencer el SLA).
   */
  async sendToUser(accountId: string, userId: string, payload: PushPayload): Promise<{ sent: number; removed: number }> {
    if (!this.client.enabled) return { sent: 0, removed: 0 };
    const cuentas = await this.users.accountsOfUser(userId);
    const cuenta = cuentas.find((c) => c.accountId === accountId);
    if (!cuenta) return { sent: 0, removed: 0 };
    return this.deliver({ userId }, cuentas.length > 1 ? conLaCuenta(payload, cuenta) : payload);
  }

  /**
   * A7 · Avisa a todos los dispositivos de una persona, estén suscritos desde la cuenta que sea. Es para el equipo de la
   * plataforma, que atiende todas las cuentas y activa los avisos desde la que tenga abierta. Nunca para datos de una cuenta.
   */
  async sendToUserEverywhere(userId: string, payload: PushPayload): Promise<{ sent: number; removed: number }> {
    if (!this.client.enabled) return { sent: 0, removed: 0 };
    return this.deliver({ userId }, payload);
  }

  private async deliver(where: { userId: string }, payload: PushPayload): Promise<{ sent: number; removed: number }> {
    const subscriptions = await this.prisma.pushSubscription.findMany({ where });
    let sent = 0;
    const gone: string[] = [];
    await Promise.all(
      subscriptions.map(async (subscription) => {
        try {
          const keys = JSON.parse(this.crypto.decrypt(subscription.keysEncrypted)) as StoredKeys;
          await this.client.send({ endpoint: subscription.endpoint, keys }, payload);
          sent += 1;
          await this.prisma.pushSubscription.update({ where: { id: subscription.id }, data: { lastSuccessAt: new Date() } });
        } catch (error) {
          const status = (error as { statusCode?: number }).statusCode;
          if (status !== undefined && GONE.has(status)) {
            gone.push(subscription.id);
            return;
          }
          // Solo el id: el endpoint es una dirección secreta del dispositivo y no va a los registros.
          this.logger.warn(`Aviso push no entregado (suscripción ${subscription.id}, estado ${status ?? 'desconocido'})`);
        }
      }),
    );
    if (gone.length > 0) await this.prisma.pushSubscription.deleteMany({ where: { id: { in: gone } } });
    return { sent, removed: gone.length };
  }
}
