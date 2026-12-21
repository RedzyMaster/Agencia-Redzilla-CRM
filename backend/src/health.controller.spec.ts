import { ServiceUnavailableException } from '@nestjs/common';
import { HealthController } from './health.controller.js';
import type { PrismaService } from './infrastructure/prisma/prisma.service.js';

function crear(opts: { db?: 'ok' | 'sin-migrar' | 'caida'; redis?: 'ok' | 'caido' }) {
  const query = vi.fn(async () => {
    if (opts.db === 'caida') throw new Error('connection refused');
    return [{ ok: opts.db !== 'sin-migrar' }];
  });
  const ping = vi.fn(async () => {
    if (opts.redis === 'caido') throw new Error('ECONNREFUSED');
  });
  const controller = new HealthController({ $queryRaw: query } as unknown as PrismaService, ping);
  return { controller, ping };
}

async function fallo(p: Promise<unknown>) {
  const error = await p.then(() => null, (e: unknown) => e);
  expect(error).toBeInstanceOf(ServiceUnavailableException);
  return (error as ServiceUnavailableException).getResponse() as Record<string, unknown>;
}

describe('HealthController', () => {
  it('con base y Redis bien responde 200 y dice qué revisó', async () => {
    const { controller } = crear({});
    expect(await controller.check()).toMatchObject({ status: 'ok', service: 'redzy-api', db: 'ok', redis: 'ok' });
  });

  it('con Redis caído responde 503 y señala Redis, no la base', async () => {
    const { controller } = crear({ redis: 'caido' });
    expect(await fallo(controller.check())).toMatchObject({ status: 'error', db: 'ok', redis: 'error' });
  });

  it('con la base sin migrar responde 503 con la instrucción', async () => {
    const { controller } = crear({ db: 'sin-migrar' });
    const body = await fallo(controller.check());
    expect(body).toMatchObject({ status: 'error', db: 'error', redis: 'ok' });
    expect(JSON.stringify(body)).toContain('pnpm db:setup');
  });

  it('con la base caída responde 503 en vez de un error 500 y no filtra el motivo', async () => {
    const { controller } = crear({ db: 'caida' });
    const body = await fallo(controller.check());
    expect(body).toMatchObject({ db: 'error' });
    expect(JSON.stringify(body)).not.toContain('refused');
  });

  it('con ambos caídos reporta los dos', async () => {
    const { controller } = crear({ db: 'caida', redis: 'caido' });
    expect(await fallo(controller.check())).toMatchObject({ db: 'error', redis: 'error' });
  });
});
