/**
 * Se ejecuta antes de cada archivo e2e (`setupFiles`): fija un prefijo de colas propio y único por archivo (`QUEUE_PREFIX`),
 * para que ningún proceso que comparta Redis (el servidor de desarrollo, otra corrida) recoja los trabajos de esta prueba ni
 * ella los de otro. La cola de difusiones lleva además su nombre propio. Al terminar el archivo borra solo las claves de su
 * prefijo, nunca todo Redis. Un archivo puede fijar su propio nombre de difusiones antes con `vi.hoisted`.
 */
import 'dotenv/config';
import { randomBytes } from 'node:crypto';
import { Redis } from 'ioredis';
import { uniqueQueueName } from './queue-name.js';

const prefix = `redzy-e2e-${Date.now().toString(36)}-${randomBytes(4).toString('hex')}`;
process.env.QUEUE_PREFIX = prefix;
process.env.BROADCASTS_QUEUE_NAME = uniqueQueueName();

afterAll(async () => {
  const redis = new Redis(process.env.REDIS_URL ?? 'redis://localhost:6380');
  try {
    let cursor = '0';
    do {
      const [next, keys] = await redis.scan(cursor, 'MATCH', `${prefix}:*`, 'COUNT', 500);
      cursor = next;
      if (keys.length) await redis.del(...keys);
    } while (cursor !== '0');
  } finally {
    await redis.quit().catch(() => undefined);
  }
}, 30_000);
