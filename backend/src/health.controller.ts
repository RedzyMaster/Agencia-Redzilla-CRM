import { Controller, Get, Inject, Injectable, Logger, type OnModuleDestroy, ServiceUnavailableException } from '@nestjs/common';
import { Redis } from 'ioredis';
import { Public } from './common/decorators/auth.decorators.js';
import { env } from './config/env.js';
import { PrismaService } from './infrastructure/prisma/prisma.service.js';

/** Función que responde si Redis contesta; lanza si no. Se inyecta para poder probar sin Redis. */
export const REDIS_PING = Symbol('REDIS_PING');
export type RedisPing = () => Promise<void>;

/** Tiempo máximo para que Redis conteste antes de darlo por caído. */
const REDIS_TIMEOUT_MS = 2000;

/** Conexión propia y barata para `PING`; no comparte la de las colas, así que un fallo aquí no las afecta. */
@Injectable()
export class RedisHealthClient implements OnModuleDestroy {
  private readonly client = new Redis(env().REDIS_URL, {
    lazyConnect: true,
    maxRetriesPerRequest: 0,
    enableOfflineQueue: false,
    commandTimeout: REDIS_TIMEOUT_MS,
    connectTimeout: REDIS_TIMEOUT_MS,
  });

  constructor() {
    this.client.on('error', () => undefined); // el fallo se reporta en cada PING, no como evento suelto
  }

  async ping(): Promise<void> {
    if (this.client.status === 'wait' || this.client.status === 'end') await this.client.connect();
    await this.client.ping();
  }

  onModuleDestroy() {
    this.client.disconnect();
  }
}

type Estado = 'ok' | 'error';

@Controller('health')
export class HealthController {
  private readonly logger = new Logger(HealthController.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(REDIS_PING) private readonly pingRedis: RedisPing,
  ) {}

  /**
   * 200 solo si la base responde y está migrada, y Redis contesta (colas y avisos dependen de él).
   * Si algo falla responde 503 con el estado de cada parte; el motivo técnico va al registro, no a la respuesta.
   */
  @Public()
  @Get()
  async check() {
    const [db, redis] = await Promise.all([this.checkDb(), this.checkRedis()]);
    if (db.estado === 'ok' && redis === 'ok') {
      return { status: 'ok', service: 'redzy-api', db: 'ok', redis: 'ok', time: new Date().toISOString() };
    }
    throw new ServiceUnavailableException({
      status: 'error',
      service: 'redzy-api',
      db: db.estado,
      redis,
      ...(db.mensaje ? { message: db.mensaje } : {}),
    });
  }

  private async checkDb(): Promise<{ estado: Estado; mensaje?: string }> {
    try {
      const [row] = await this.prisma.$queryRaw<{ ok: boolean }[]>`SELECT to_regclass('public."User"') IS NOT NULL AS ok`;
      if (row?.ok) return { estado: 'ok' };
      return { estado: 'error', mensaje: 'Base de datos sin migrar: ejecuta «pnpm db:setup» en backend/' };
    } catch (error) {
      this.logger.error(`La base no responde: ${error instanceof Error ? error.message : String(error)}`);
      return { estado: 'error' };
    }
  }

  private async checkRedis(): Promise<Estado> {
    try {
      await this.pingRedis();
      return 'ok';
    } catch (error) {
      this.logger.error(`Redis no responde: ${error instanceof Error ? error.message : String(error)}`);
      return 'error';
    }
  }
}
