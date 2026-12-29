/**
 * A3 · Cobro de la suscripción con Bold: aviso firmado de punta a punta contra la base de pruebas, idempotencia,
 * activación de la demo y aislamiento entre cuentas (reglas 7, 9 y 11 de la constitución).
 */
import { Test } from '@nestjs/testing';
import { StandardSchemaValidationPipe, type INestApplication } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { createHmac } from 'node:crypto';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service.js';
import { BoldClient } from '../src/modules/billing/bold.client.js';
import { calcularCobro } from '../src/modules/tenancy/cobro-calendario.js';

interface Session { token: string; accountId: string }

describe('Cobro con Bold', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let owner: Session;
  let advisor: Session;
  let manager: Session;
  let other: Session;
  let operador: Session;
  /** La dirección que devuelve Bold al crear el enlace; cada prueba puede poner la suya. */
  let enlaceDeBold = 'https://checkout.bold.co/payment/LNK_prueba';
  const creados: string[] = [];

  async function login(email: string): Promise<Session> {
    const res = await request(app.getHttpServer()).post('/api/auth/login').send({ email, password: 'Redzy2026!' }).expect(200);
    return { token: res.body.accessToken as string, accountId: res.body.user.accounts[0].id as string };
  }
  const as = (method: 'get' | 'post', url: string, s: Session, accountId = s.accountId) =>
    request(app.getHttpServer())[method](url).set('authorization', `Bearer ${s.token}`).set('x-account-id', accountId);

  /** Bold firma con secreto vacío en pruebas (BOLD_SANDBOX=true): HMAC-SHA256 del cuerpo en base64. */
  const firmar = (cuerpo: string, secreto = '') => createHmac('sha256', secreto).update(Buffer.from(cuerpo).toString('base64')).digest('hex');
  const aviso = (type: string, id: string, reference: string, total = 80_000) => JSON.stringify({ id, type, data: { payment_id: `bp-${id}`, amount: { currency: 'COP', total }, metadata: { reference } } });
  const enviar = (cuerpo: string, firma?: string) => {
    const r = request(app.getHttpServer()).post('/api/webhooks/bold').set('content-type', 'application/json');
    if (firma !== undefined) r.set('x-bold-signature', firma);
    return r.send(cuerpo);
  };
  async function pendiente(accountId: string) {
    const p = await prisma.subscriptionPayment.create({ data: { accountId, reference: `test-${Math.random().toString(36).slice(2)}`, amountCop: 80_000 } });
    creados.push(p.id);
    return p;
  }

  // Se deja la cuenta de demostración como estaba: otras pruebas cuentan con su plan.
  let planInicial: { plan: string; planVenceEl: Date | null };

  beforeAll(async () => {
    process.env.BOLD_SANDBOX = 'true';
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(BoldClient)
      .useValue({ crearLink: async () => enlaceDeBold })
      .compile();
    app = moduleRef.createNestApplication({ rawBody: true });
    app.setGlobalPrefix('api');
    app.use(cookieParser());
    app.useGlobalPipes(new StandardSchemaValidationPipe());
    await app.init();
    prisma = moduleRef.get(PrismaService);
    owner = await login('daniel@redzilla.co');
    advisor = await login('asesor1@redzilla.co');
    manager = await login('gerente@redzilla.co');
    other = await login('dueno@sonrisa.co');
    operador = await login('operador@redzy.app');
    planInicial = await prisma.account.findUniqueOrThrow({ where: { id: owner.accountId }, select: { plan: true, planVenceEl: true } });
  });

  afterAll(async () => {
    await prisma.subscriptionPayment.deleteMany({ where: { accountId: { in: [owner.accountId, other.accountId] } } });
    await prisma.account.update({ where: { id: owner.accountId }, data: planInicial });
    await app.close();
  });

  it('rechaza un aviso sin firma, con firma mala o alterado, y no activa nada', async () => {
    const p = await pendiente(owner.accountId);
    const cuerpo = aviso('SALE_APPROVED', `e-${p.id}`, p.reference);
    await enviar(cuerpo).expect(401);
    await enviar(cuerpo, firmar(cuerpo, 'otro')).expect(401);
    await enviar(cuerpo, 'no-es-hex').expect(401);
    await enviar(cuerpo.replace('80000', '1'), firmar(cuerpo)).expect(401);
    expect((await prisma.subscriptionPayment.findUniqueOrThrow({ where: { id: p.id } })).status).toBe('PENDING');
  });

  it('un aviso firmado activa la demo como Básico hasta el corte del calendario; repetirlo no suma más tiempo', async () => {
    await prisma.account.update({ where: { id: owner.accountId }, data: { plan: 'Demo', planVenceEl: new Date(Date.now() + 86_400_000) } });
    const p = await pendiente(owner.accountId);
    // P1: el cobro es por mes calendario; un pago sin fecha fijada se activa hasta el corte que toque según el día de hoy.
    const corte = calcularCobro({ ahora: new Date(), planVenceEl: null, precioMensualCop: 80_000, esDemo: true }).planVenceEl;
    const cuerpo = aviso('SALE_APPROVED', `ok-${p.id}`, p.reference);
    await enviar(cuerpo, firmar(cuerpo)).expect(200);
    const tras = await prisma.account.findUniqueOrThrow({ where: { id: owner.accountId } });
    expect(tras.plan).toBe('Básico');
    expect(tras.planVenceEl).toEqual(corte);
    expect(corte.getTime()).toBeGreaterThan(Date.now());
    const pago = await prisma.subscriptionPayment.findUniqueOrThrow({ where: { id: p.id } });
    expect(pago.status).toBe('APPROVED');
    expect(pago.boldEventId).toBe(`ok-${p.id}`);

    await enviar(cuerpo, firmar(cuerpo)).expect(200);
    await enviar(cuerpo, firmar(cuerpo)).expect(200);
    const repetido = await prisma.account.findUniqueOrThrow({ where: { id: owner.accountId } });
    expect(repetido.planVenceEl!.getTime()).toBe(tras.planVenceEl!.getTime());
  });

  it('un monto distinto no activa la cuenta', async () => {
    const antes = (await prisma.account.findUniqueOrThrow({ where: { id: owner.accountId } })).planVenceEl;
    const p = await pendiente(owner.accountId);
    const cuerpo = aviso('SALE_APPROVED', `mm-${p.id}`, p.reference, 5_000);
    await enviar(cuerpo, firmar(cuerpo)).expect(200);
    expect((await prisma.subscriptionPayment.findUniqueOrThrow({ where: { id: p.id } })).status).toBe('MISMATCH');
    expect((await prisma.account.findUniqueOrThrow({ where: { id: owner.accountId } })).planVenceEl).toEqual(antes);
  });

  it('S3 · un monto distinto queda a la vista del equipo con su motivo, y un aviso posterior con el valor correcto no lo activa solo', async () => {
    const antes = await prisma.account.findUniqueOrThrow({ where: { id: owner.accountId } });
    const p = await pendiente(owner.accountId);
    const malo = aviso('SALE_APPROVED', `mm1-${p.id}`, p.reference, 79_999);
    await enviar(malo, firmar(malo)).expect(200);
    const pagosDe = (s: Session) => request(app.getHttpServer()).get(`/api/admin/accounts/${owner.accountId}/pagos`).set('authorization', `Bearer ${s.token}`);
    const res = await pagosDe(operador).expect(200);
    const fila = (res.body.items as { id: string }[]).find((x) => x.id === p.id);
    expect(fila).toMatchObject({ status: 'MISMATCH', failureReason: 'El valor pagado no coincide', boldPaymentId: `bp-mm1-${p.id}`, amountCop: 80_000 });
    // Esa lista es solo del equipo: ni el dueño de la cuenta ni otra cuenta la ven.
    await pagosDe(owner).expect(403);
    await pagosDe(other).expect(403);

    const bueno = aviso('SALE_APPROVED', `mm2-${p.id}`, p.reference);
    await enviar(bueno, firmar(bueno)).expect(200);
    const pago = await prisma.subscriptionPayment.findUniqueOrThrow({ where: { id: p.id } });
    expect(pago).toMatchObject({ status: 'MISMATCH', paidAt: null, receiptSentAt: null });
    const tras = await prisma.account.findUniqueOrThrow({ where: { id: owner.accountId } });
    expect({ plan: tras.plan, planVenceEl: tras.planVenceEl }).toEqual({ plan: antes.plan, planVenceEl: antes.planVenceEl });
  });

  it('S3 · «Pagar» con monto proporcional y su aviso activan la cuenta hasta el día 6 a las 00:00 de Colombia; un segundo aviso del mismo pago no activa dos veces', async () => {
    await prisma.account.update({ where: { id: owner.accountId }, data: { plan: 'Demo', planVenceEl: new Date(Date.now() + 86_400_000) } });
    const esperado = calcularCobro({ ahora: new Date(), planVenceEl: null, precioMensualCop: 80_000, esDemo: true });
    const ok = await as('post', '/api/billing/checkout', owner).expect(201);
    expect(ok.body.cobro.montoCop).toBe(esperado.montoCop);
    const p = await prisma.subscriptionPayment.findUniqueOrThrow({ where: { id: ok.body.id } });
    expect(p).toMatchObject({ status: 'PENDING', amountCop: esperado.montoCop, periodEnd: esperado.planVenceEl });

    // Un peso menos que el valor del enlace no activa: tiene que ser exactamente el mismo.
    const corto = aviso('SALE_APPROVED', `pp0-${p.id}`, p.reference, esperado.montoCop - 1);
    await enviar(corto, firmar(corto)).expect(200);
    expect((await prisma.account.findUniqueOrThrow({ where: { id: owner.accountId } })).plan).toBe('Demo');
    await prisma.subscriptionPayment.update({ where: { id: p.id }, data: { status: 'PENDING', failureReason: null, boldPaymentId: null } });

    const cuerpo = aviso('SALE_APPROVED', `pp1-${p.id}`, p.reference, esperado.montoCop);
    await enviar(cuerpo, firmar(cuerpo)).expect(200);
    const tras = await prisma.account.findUniqueOrThrow({ where: { id: owner.accountId } });
    expect(tras.plan).toBe('Básico');
    expect(tras.planVenceEl).toEqual(esperado.planVenceEl);
    // Día 6 a las 00:00 de Colombia = día 6 a las 05:00 UTC, y siempre a futuro.
    expect(tras.planVenceEl!.toISOString()).toMatch(/-06T05:00:00\.000Z$/);
    expect(tras.planVenceEl!.getTime()).toBeGreaterThan(Date.now());
    const comprobante = await as('get', `/api/billing/payments/${p.id}`, owner).expect(200);
    expect(comprobante.body).toMatchObject({ status: 'APPROVED', amountCop: esperado.montoCop, periodEnd: esperado.planVenceEl.toISOString() });

    // Bold reintenta o manda otro aviso del mismo pago con otro identificador: no suma tiempo ni cambia el pago.
    const otro = aviso('SALE_APPROVED', `pp2-${p.id}`, p.reference, esperado.montoCop);
    await enviar(otro, firmar(otro)).expect(200);
    await enviar(cuerpo, firmar(cuerpo)).expect(200);
    const fin = await prisma.account.findUniqueOrThrow({ where: { id: owner.accountId } });
    expect(fin.planVenceEl).toEqual(tras.planVenceEl);
    const pago = await prisma.subscriptionPayment.findUniqueOrThrow({ where: { id: p.id } });
    expect(pago).toMatchObject({ status: 'APPROVED', boldEventId: `pp1-${p.id}` });

    // Un aviso posterior por otro valor tampoco daña un pago que ya quedó aprobado.
    const tarde = aviso('SALE_APPROVED', `pp3-${p.id}`, p.reference, esperado.montoCop + 500);
    await enviar(tarde, firmar(tarde)).expect(200);
    const intacto = await prisma.subscriptionPayment.findUniqueOrThrow({ where: { id: p.id } });
    expect(intacto).toMatchObject({ status: 'APPROVED', boldEventId: `pp1-${p.id}`, boldPaymentId: `bp-pp1-${p.id}`, failureReason: null });
    expect((await prisma.account.findUniqueOrThrow({ where: { id: owner.accountId } })).planVenceEl).toEqual(tras.planVenceEl);
  });

  it('S3 · si Bold avisa con el código del enlace (LNK_…) en vez de nuestra referencia, el pago se reconoce igual; con firma mala o monto distinto, no', async () => {
    await prisma.account.update({ where: { id: owner.accountId }, data: { plan: 'Demo', planVenceEl: new Date(Date.now() + 86_400_000) } });
    const codigo = `LNK_${Math.random().toString(36).slice(2, 10).toUpperCase().padEnd(8, 'X')}`;
    enlaceDeBold = `https://checkout.bold.co/${codigo}`;
    const ok = await as('post', '/api/billing/checkout', owner).expect(201);
    enlaceDeBold = 'https://checkout.bold.co/payment/LNK_prueba';
    const p = await prisma.subscriptionPayment.findUniqueOrThrow({ where: { id: ok.body.id } });

    const cuerpo = aviso('SALE_APPROVED', `lk-${p.id}`, codigo, p.amountCop);
    await enviar(cuerpo, firmar(cuerpo, 'otro')).expect(401);
    const malo = aviso('SALE_APPROVED', `lk0-${p.id}`, codigo, p.amountCop + 1);
    await enviar(malo, firmar(malo)).expect(200);
    expect((await prisma.account.findUniqueOrThrow({ where: { id: owner.accountId } })).plan).toBe('Demo');
    await prisma.subscriptionPayment.update({ where: { id: p.id }, data: { status: 'PENDING', failureReason: null, boldPaymentId: null } });

    // Un código parecido (el mismo con una letra menos) no es el de este enlace.
    const parecido = aviso('SALE_APPROVED', `lk1-${p.id}`, codigo.slice(0, -1), p.amountCop);
    await enviar(parecido, firmar(parecido)).expect(200);
    expect((await prisma.subscriptionPayment.findUniqueOrThrow({ where: { id: p.id } })).status).toBe('PENDING');

    await enviar(cuerpo, firmar(cuerpo)).expect(200);
    expect((await prisma.subscriptionPayment.findUniqueOrThrow({ where: { id: p.id } })).status).toBe('APPROVED');
    const tras = await prisma.account.findUniqueOrThrow({ where: { id: owner.accountId } });
    expect(tras.plan).toBe('Básico');
    expect(tras.planVenceEl).toEqual(p.periodEnd);
  });

  it('un cobro rechazado queda anotado y no cambia la cuenta', async () => {
    const antes = (await prisma.account.findUniqueOrThrow({ where: { id: owner.accountId } })).planVenceEl;
    const p = await pendiente(owner.accountId);
    const cuerpo = aviso('SALE_REJECTED', `rj-${p.id}`, p.reference);
    await enviar(cuerpo, firmar(cuerpo)).expect(200);
    expect((await prisma.subscriptionPayment.findUniqueOrThrow({ where: { id: p.id } })).status).toBe('REJECTED');
    expect((await prisma.account.findUniqueOrThrow({ where: { id: owner.accountId } })).planVenceEl).toEqual(antes);
  });

  it('la ruta del aviso no pide sesión y una referencia desconocida responde 200 sin hacer nada', async () => {
    const cuerpo = aviso('SALE_APPROVED', 'x-desconocido', 'rz-no-existe');
    await enviar(cuerpo, firmar(cuerpo)).expect(200);
  });

  it('resumen y comprobante: sin sesión 401; otra cuenta no ve los pagos ni el comprobante ajeno', async () => {
    await request(app.getHttpServer()).get('/api/billing/subscription').expect(401);
    const mio = await prisma.subscriptionPayment.findFirstOrThrow({ where: { accountId: owner.accountId, status: 'APPROVED' } });
    const res = await as('get', '/api/billing/subscription', owner).expect(200);
    expect(res.body.precioMensualCop).toBe(80_000);
    expect(res.body.pagos.map((x: { id: string }) => x.id)).toContain(mio.id);
    const ajeno = await as('get', '/api/billing/subscription', other).expect(200);
    expect(ajeno.body.pagos).toEqual([]);
    await as('get', `/api/billing/payments/${mio.id}`, owner).expect(200);
    await as('get', `/api/billing/payments/${mio.id}`, other).expect(404);
    await as('get', '/api/billing/subscription', other, owner.accountId).expect(403);
  });

  it('«Pagar»: lo hace el dueño o el administrador, un asesor no, y entrega la dirección de Bold', async () => {
    const ok = await as('post', '/api/billing/checkout', owner).expect(201);
    expect(ok.body.url).toBe('https://checkout.bold.co/payment/LNK_prueba');
    const fila = await prisma.subscriptionPayment.findUniqueOrThrow({ where: { id: ok.body.id } });
    expect(fila).toMatchObject({ accountId: owner.accountId, status: 'PENDING', amountCop: 80_000 });
    await as('post', '/api/billing/checkout', advisor).expect(403);
    await as('post', '/api/billing/checkout', manager).expect(403);
    await request(app.getHttpServer()).post('/api/billing/checkout').expect(401);
  });
});
