import { ForbiddenException, StandardSchemaValidationPipe, type INestApplication } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { TenantContext } from '../../common/context/tenant-context.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { AuditModule } from '../audit/audit.module.js';
import { RedzyConsultasService } from './redzy-consultas.service.js';
import { RedzyRegistroService } from './redzy-registro.service.js';
import { RedzyController } from './redzy.controller.js';
import { LECTURA_DE_SOPORTE, PERMITIDO_BLOQUEADA } from '../../common/decorators/auth.decorators.js';
import { RedzyModule } from './redzy.module.js';
import { RedzyService } from './redzy.service.js';
import type { ConsultaResuelta, RespuestaRedzy } from './redzy.schemas.js';

const SIN_PERMISO = 'Tu rol no permite ver esto.';
const NO_SE_PUDO = 'No pude consultarlo. Intenta de nuevo.';
const CONSULTA: ConsultaResuelta = { type: 'CONVERSATIONS', period: { kind: 'TODAY' } };
const RESPUESTA: RespuestaRedzy = { query: CONSULTA, sentence: 'Hoy no ha escrito nadie.', figures: [], chips: [] };

/** La petición de verdad (guardas, límite y validación), sin base de datos: la persona se llama como su rol. */
describe('POST /redzy/consultar', () => {
  let app: INestApplication<App>;
  /** Con qué cuenta y rol llegó cada llamada a `ejecutar`. */
  let visto: { accountId: string; role: string }[];
  const ejecutar = vi.fn<(q: ConsultaResuelta, cursor?: string) => Promise<RespuestaRedzy>>();
  const pedir = vi.fn();

  beforeEach(async () => {
    visto = [];
    pedir.mockReset();
    ejecutar.mockReset().mockImplementation(async () => {
      const { accountId, role } = TenantContext.current();
      visto.push({ accountId, role });
      return RESPUESTA;
    });
    const prisma = {
      // Solo se es miembro de `acc-1`.
      membership: { findUnique: async ({ where }: { where: { accountId_userId: { accountId: string; userId: string } } }) => (where.accountId_userId.accountId === 'acc-1' ? { role: where.accountId_userId.userId, isActive: true, account: { status: 'ACTIVE' } } : null) },
      account: { findUnique: async () => ({ planVenceEl: null }), count: async () => 0 },
      // El acceso mira los equipos del asesor.
      team: { findMany: async () => [] },
    };
    const modulo = await Test.createTestingModule({
      imports: [ThrottlerModule.forRoot([{ ttl: 60_000, limit: 300 }])],
      controllers: [RedzyController],
      providers: [
        { provide: RedzyService, useValue: { pedir } },
        { provide: RedzyRegistroService, useValue: {} },
        { provide: RedzyConsultasService, useValue: { ejecutar } },
        { provide: PrismaService, useValue: prisma },
        { provide: APP_GUARD, useClass: ThrottlerGuard },
      ],
    }).compile();
    app = modulo.createNestApplication();
    // Lo que en la aplicación hacen el middleware de cuenta y la guarda de sesión.
    app.use((req: { headers: Record<string, string>; user?: unknown }, _res: unknown, next: () => void) => {
      const rol = req.headers['x-rol-de-prueba'];
      req.user = { id: rol, email: `${rol}@redzy.test`, name: rol, isPlatformAdmin: false };
      TenantContext.open(next);
    });
    app.useGlobalPipes(new StandardSchemaValidationPipe());
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  const consultar = (cuerpo?: object, rol = 'OWNER', cuenta = 'acc-1') => {
    const peticion = request(app.getHttpServer()).post('/redzy/consultar').set('x-rol-de-prueba', rol).set('x-account-id', cuenta);
    return cuerpo ? peticion.send(cuerpo) : peticion;
  };

  it('entrega en `answer` lo que devuelve `ejecutar`, con la consulta y el cursor tal como llegaron', async () => {
    const res = await consultar({ query: CONSULTA, cursor: 'sigue' });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ answer: RESPUESTA });
    expect(ejecutar).toHaveBeenCalledExactlyOnceWith(CONSULTA, 'sigue');
    expect(pedir).not.toHaveBeenCalled();
  });

  it.each(['OWNER', 'ADMIN', 'MANAGER', 'ADVISOR'])('%s pasa a `ejecutar`, con la cuenta de la petición', async (rol) => {
    const res = await consultar({ query: CONSULTA }, rol);

    expect(res.status).toBe(200);
    expect(visto).toEqual([{ accountId: 'acc-1', role: rol }]);
  });

  it('el observador recibe 403 y no llega al servicio', async () => {
    const res = await consultar({ query: CONSULTA }, 'VIEWER');

    expect(res.status).toBe(403);
    expect(res.body.message).toBe(SIN_PERMISO);
    expect(ejecutar).not.toHaveBeenCalled();
  });

  it('quien no es de la cuenta recibe 403 y no llega al servicio', async () => {
    const res = await consultar({ query: CONSULTA }, 'OWNER', 'acc-2');

    expect(res.status).toBe(403);
    expect(ejecutar).not.toHaveBeenCalled();
  });

  it.each<[string, object | undefined]>([
    ['sin cuerpo', undefined],
    ['sin consulta', { cursor: 'sigue' }],
    ['un tema fuera de la lista', { query: { type: 'BORRAR_TODO' } }],
    ['la cuenta dentro de la consulta', { query: { ...CONSULTA, accountId: 'acc-2' } }],
    ['la cuenta junto a la consulta', { query: CONSULTA, accountId: 'acc-2' }],
    ['un cursor que no es texto', { query: CONSULTA, cursor: 5 }],
    ['un cursor de más de 200', { query: CONSULTA, cursor: 'a'.repeat(201) }],
    ['una fecha mala', { query: { type: 'REPORT', period: { kind: 'RANGE', from: 'ayer', to: 'hoy' } } }],
  ])('%s: 400 con el texto del plan y no llega al servicio', async (_caso, cuerpo) => {
    const res = await consultar(cuerpo);

    expect(res.status).toBe(400);
    expect(res.body.message).toEqual([NO_SE_PUDO]);
    expect(ejecutar).not.toHaveBeenCalled();
  });

  it('un rechazo de `ejecutar` llega con su código y su texto', async () => {
    ejecutar.mockRejectedValue(new ForbiddenException(SIN_PERMISO));

    const res = await consultar({ query: { ...CONSULTA, assigneeId: 'otro' } }, 'ADVISOR');

    expect(res.status).toBe(403);
    expect(res.body.message).toBe(SIN_PERMISO);
  });

  it('admite 60 por minuto y la siguiente recibe 429', async () => {
    const codigos: number[] = [];
    for (let i = 0; i < 61; i++) codigos.push((await consultar({ query: CONSULTA })).status);

    expect(codigos).toEqual([...Array<number>(60).fill(200), 429]);
  });

  it('la ventana del límite es de un minuto y la ruta no se abre a una cuenta bloqueada ni al soporte en solo lectura', () => {
    const { value: handler } = Object.getOwnPropertyDescriptor(RedzyController.prototype, 'consultar') as { value: object };
    expect(Reflect.getMetadata('THROTTLER:TTLdefault', handler)).toBe(60_000);
    expect(Reflect.getMetadata(PERMITIDO_BLOQUEADA, handler)).toBeUndefined();
    expect(Reflect.getMetadata(LECTURA_DE_SOPORTE, handler)).toBeUndefined();
  });

  it('el límite de `pedir` sigue en 20 por minuto', () => {
    const { value: handler } = Object.getOwnPropertyDescriptor(RedzyController.prototype, 'pedir') as { value: object };

    expect(Reflect.getMetadata('THROTTLER:LIMITdefault', handler)).toBe(20);
    expect(Reflect.getMetadata('THROTTLER:TTLdefault', handler)).toBe(60_000);
  });
});

/** Sin arrancar la aplicación: lo que piden las clases de Redzy debe estar en su módulo o exportado por uno que importe. */
describe('RedzyModule', () => {
  const lista = (clave: string, de: object): unknown[] => Reflect.getMetadata(clave, de) ?? [];
  const propios = lista('providers', RedzyModule);
  // `AuditModule` es global: no hace falta importarlo.
  const disponibles = [...propios, ...[...(lista('imports', RedzyModule) as object[]), AuditModule].flatMap((m) => lista('exports', m))];

  it('registra el servicio de consultas', () => {
    expect(propios).toContain(RedzyConsultasService);
  });

  it.each([RedzyController, RedzyConsultasService])('todo lo que pide $name se puede inyectar', (clase) => {
    const pedidos = lista('design:paramtypes', clase) as { name: string }[];
    const faltan = pedidos.filter((dep) => !disponibles.includes(dep)).map((dep) => dep?.name);

    expect(pedidos.length).toBeGreaterThan(0);
    expect(faltan).toEqual([]);
  });
});
