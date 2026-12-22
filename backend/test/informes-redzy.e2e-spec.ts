/**
 * S9 · «Tareas hechas por Redzy» en Informes, contra la base de pruebas: cuenta las acciones de la cuenta activa dentro del
 * periodo, sin las deshechas; otra cuenta no las ve (regla 7) y una cuenta sin acciones muestra cero.
 */
import { Test } from '@nestjs/testing';
import { StandardSchemaValidationPipe, type INestApplication } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service.js';

interface Sesion { token: string; accountId: string; userId: string }
const DIA = 86_400_000;

describe('Informes · tareas hechas por Redzy (HTTP)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let duena: Sesion;
  let asesor: Sesion;
  let otraEmpresa: Sesion;
  const creadas: string[] = [];

  const login = async (email: string): Promise<Sesion> => {
    const res = await request(app.getHttpServer()).post('/api/auth/login').send({ email, password: 'Redzy2026!' }).expect(200);
    return { token: res.body.accessToken as string, accountId: res.body.user.accounts[0].id as string, userId: res.body.user.id as string };
  };
  const informe = (s: Sesion, period: string, cuenta = s.accountId) =>
    request(app.getHttpServer()).get(`/api/analytics/overview?period=${period}`).set('authorization', `Bearer ${s.token}`).set('x-account-id', cuenta);
  const tareas = async (s: Sesion, period: string) => (await informe(s, period).expect(200)).body.redzy.tasksDone as number;
  const anotar = async (s: Sesion, haceDias: number, status: 'DONE' | 'UNDONE' = 'DONE') => {
    const fila = await prisma.redzyAction.create({
      data: { accountId: s.accountId, type: 'TAG_CONTACTS', title: 'S9', affected: 50, approvedById: s.userId, status, createdAt: new Date(Date.now() - haceDias * DIA - 1000) },
    });
    creadas.push(fila.id);
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication({ rawBody: true });
    app.setGlobalPrefix('api');
    app.use(cookieParser());
    app.useGlobalPipes(new StandardSchemaValidationPipe());
    await app.init();
    prisma = moduleRef.get(PrismaService);
    duena = await login('daniel@redzilla.co');
    asesor = await login('asesor1@redzilla.co');
    otraEmpresa = await login('dueno@sonrisa.co');
    await prisma.redzyAction.deleteMany({ where: { accountId: { in: [duena.accountId, otraEmpresa.accountId] } } });
  });

  afterAll(async () => {
    await prisma.redzyAction.deleteMany({ where: { id: { in: creadas } } });
    await app.close();
  });

  it('sin acciones muestra cero', async () => {
    for (const period of ['today', '7d', '30d']) expect(await tareas(duena, period)).toBe(0);
  });

  it('respeta el periodo, no suma las deshechas y cada orden cuenta una vez', async () => {
    await anotar(duena, 0);
    await anotar(duena, 0, 'UNDONE');
    await anotar(duena, 3);
    await anotar(duena, 20);
    await anotar(duena, 45);
    expect(await tareas(duena, 'today')).toBe(1);
    expect(await tareas(duena, '7d')).toBe(2);
    expect(await tareas(duena, '30d')).toBe(3);
  });

  it('otra cuenta no ve esas tareas ni puede pedir las de esta', async () => {
    expect(await tareas(otraEmpresa, '30d')).toBe(0);
    await informe(otraEmpresa, '30d', duena.accountId).expect(403);
  });

  it('el asesor no recibe el bloque', async () => {
    expect((await informe(asesor, '30d').expect(200)).body.redzy).toBeNull();
  });
});
