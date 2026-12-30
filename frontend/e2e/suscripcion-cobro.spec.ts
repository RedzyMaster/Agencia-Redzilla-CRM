import type { Page } from "@playwright/test";
import { abrir, desplazamientoHorizontal, expect, sesionDe, test } from "./fixtures";

/**
 * A3 · Cobro con Bold: la pantalla «Suscripción» con el precio real, «Pagar», la vuelta de Bold y los comprobantes.
 * Corre en todos los anchos del proyecto, con el celular (375 px) y el computador (1366 px) como los que se revisan para el PR.
 * Bold no se llama de verdad: la API de cobro se simula en el navegador.
 */
const PAGO = {
  id: "pago-1",
  amountCop: 80_000,
  months: 1,
  periodStart: "2027-03-10T00:00:00.000Z",
  periodEnd: "2027-04-10T00:00:00.000Z",
  paidAt: "2027-03-10T15:00:00.000Z",
  createdAt: "2027-03-10T14:55:00.000Z",
  failureReason: null,
};

/** La web recibe una cuenta en prueba (o con el plan que se pida) sin tocar la base. */
async function conCuenta(page: Page, parche: Record<string, unknown>) {
  const sesion = JSON.parse(sesionDe("propietario"));
  sesion.user.isPlatformAdmin = false;
  sesion.user.accounts = sesion.user.accounts.map((c: object) => ({ ...c, ...parche }));
  await page.route("**/api/auth/refresh", (route) => route.fulfill({ json: sesion }));
}

const enUnaSemana = () => new Date(Date.now() + 2 * 86_400_000).toISOString();
/** Lo que el servidor cobraría hoy (P1): aquí, el mes completo. El desglose se prueba en `cobro-explicado.spec.ts`. */
const COBRO = { montoCop: 80_000, meses: 1, primerPago: false, planVenceEl: "2027-04-06T05:00:00.000Z", desglose: [{ concepto: "Marzo completo", montoCop: 80_000 }], explicacion: "Pagas marzo completo: $80.000. Tu plan queda activo hasta el 5 de abril.", motivo: null, activoHasta: "5 de abril", gracia: null };
const resumen = (pagos: object[] = []) => ({ precioMensualCop: 80_000, meses: 1, pagos, cobro: COBRO });
const boton = (page: Page) => page.getByRole("button", { name: /^Pagar/ });

test.describe("Suscripción: cobro con Bold", () => {
  test.use({ rol: "propietario" });

  test("muestra el precio real de 80.000 pesos al mes y el botón «Pagar» alcanza el toque (44 px)", async ({ app }) => {
    await conCuenta(app, { plan: "Demo", planVenceEl: enUnaSemana() });
    await app.route("**/api/billing/subscription", (r) => r.fulfill({ json: resumen() }));
    await abrir(app, "/suscripcion");
    await expect(app.getByTestId("precio-mensual")).toContainText("80.000");
    await expect(boton(app)).toBeVisible();
    await expect(boton(app)).toContainText("80.000");
    const caja = (await boton(app).boundingBox())!;
    expect(caja.height).toBeGreaterThanOrEqual(44);
    expect(await desplazamientoHorizontal(app)).toBeLessThanOrEqual(0);
    await expect(app.getByText("Precio por definir")).toHaveCount(0);
  });

  test("«Pagar» pide el pago y lleva a la página de Bold", async ({ app }) => {
    await conCuenta(app, { plan: "Demo", planVenceEl: enUnaSemana() });
    await app.route("**/api/billing/subscription", (r) => r.fulfill({ json: resumen() }));
    let pedido = 0;
    await app.route("**/api/billing/checkout", (r) => {
      pedido++;
      return r.fulfill({ status: 201, json: { id: "pago-1", url: "https://checkout.bold.co/payment/LNK_prueba" } });
    });
    await app.route("https://checkout.bold.co/**", (r) => r.fulfill({ contentType: "text/html", body: "<h1>Bold simulado</h1>" }));
    await abrir(app, "/suscripcion");
    await boton(app).click();
    // Primero se ve el detalle de lo que se cobra: todavía no se pidió nada a Bold.
    await expect(app.getByTestId("desglose-de-cobro")).toBeVisible();
    expect(pedido).toBe(0);
    await app.getByRole("button", { name: "Continuar a Bold" }).click();
    await expect(app).toHaveURL("https://checkout.bold.co/payment/LNK_prueba");
    expect(pedido).toBe(1);
  });

  test("si Bold no abre, avisa con palabras claras y deja reintentar", async ({ app }) => {
    await conCuenta(app, { plan: "Demo", planVenceEl: enUnaSemana() });
    await app.route("**/api/billing/subscription", (r) => r.fulfill({ json: resumen() }));
    await app.route("**/api/billing/checkout", (r) => r.fulfill({ status: 503, json: { message: "El pago en línea todavía no está disponible. Inténtalo más tarde." } }));
    await abrir(app, "/suscripcion");
    await boton(app).click();
    const continuar = app.getByRole("button", { name: "Continuar a Bold" });
    await continuar.click();
    await expect(app.getByRole("alert").filter({ hasText: "todavía no está disponible" })).toBeVisible();
    await expect(continuar).toBeEnabled();
  });

  test("al volver de Bold espera la confirmación y entonces muestra «Pago recibido» con su comprobante", async ({ app }) => {
    await conCuenta(app, { plan: "Demo", planVenceEl: enUnaSemana() });
    let consultas = 0;
    await app.route("**/api/billing/payments/pago-1", (r) => {
      consultas++;
      return r.fulfill({ json: { ...PAGO, status: consultas < 2 ? "PENDING" : "APPROVED" } });
    });
    await app.route("**/api/billing/subscription", (r) => r.fulfill({ json: resumen(consultas < 2 ? [] : [{ ...PAGO, status: "APPROVED" }]) }));
    await abrir(app, "/suscripcion?pago=pago-1");
    await expect(app.getByText("Confirmando tu pago con Bold")).toBeVisible();
    await expect(app.getByText("Pago recibido")).toBeVisible({ timeout: 15_000 });
    await expect(app.getByTestId("comprobante").first()).toContainText("80.000");
    await expect(app.getByTestId("comprobante").first()).toContainText("Pagado");
    expect(await desplazamientoHorizontal(app)).toBeLessThanOrEqual(0);
  });

  test("volver de Bold NO marca el pago como recibido mientras el aviso firmado no llegue", async ({ app }) => {
    await conCuenta(app, { plan: "Demo", planVenceEl: enUnaSemana() });
    await app.route("**/api/billing/payments/pago-1", (r) => r.fulfill({ json: { ...PAGO, status: "PENDING", paidAt: null, periodEnd: null } }));
    await app.route("**/api/billing/subscription", (r) => r.fulfill({ json: resumen() }));
    await abrir(app, "/suscripcion?pago=pago-1&bold-tx-status=approved");
    await expect(app.getByText("Confirmando tu pago con Bold")).toBeVisible();
    await expect(app.getByText("Pago recibido")).toHaveCount(0);
  });

  test("si Bold rechaza el cobro lo dice y deja pagar de nuevo", async ({ app }) => {
    await conCuenta(app, { plan: "Básico", planVenceEl: enUnaSemana() });
    await app.route("**/api/billing/payments/pago-1", (r) => r.fulfill({ json: { ...PAGO, status: "REJECTED", paidAt: null, periodEnd: null, failureReason: "Bold no pudo cobrar el pago" } }));
    await app.route("**/api/billing/subscription", (r) => r.fulfill({ json: resumen([{ ...PAGO, status: "REJECTED", paidAt: null, periodEnd: null, failureReason: "Bold no pudo cobrar el pago" }]) }));
    await abrir(app, "/suscripcion?pago=pago-1");
    await expect(app.getByRole("alert").first()).toContainText("Bold no pudo cobrar");
    await expect(boton(app)).toBeEnabled();
  });

  // S3 · Lo que se revisa en el pago real desde un celular: el botón se ve sin buscarlo y al volver de Bold queda el resultado.
  test("S3 · con la cuenta suspendida «Pagar» queda a la vista al abrir, sin desplazarse", async ({ app }, info) => {
    await conCuenta(app, { plan: "Demo", planVenceEl: new Date(Date.now() - 86_400_000).toISOString() });
    await app.route("**/api/billing/subscription", (r) => r.fulfill({ json: resumen() }));
    await abrir(app, "/suscripcion");
    await expect(boton(app)).toBeInViewport({ ratio: 1 });
    expect(await desplazamientoHorizontal(app)).toBeLessThanOrEqual(0);
    await app.screenshot({ path: `e2e/capturas/s3/${info.project.name}-pagar.png` });
  });

  test("S3 · al volver de Bold el resultado queda arriba, a la vista, con la fecha hasta la que cubre", async ({ app }, info) => {
    await conCuenta(app, { plan: "Básico", planVenceEl: "2027-02-06T05:00:00.000Z" });
    const pago = { ...PAGO, amountCop: 25_807, status: "APPROVED", periodEnd: "2027-02-06T05:00:00.000Z" };
    await app.route("**/api/billing/payments/pago-1", (r) => r.fulfill({ json: pago }));
    await app.route("**/api/billing/subscription", (r) => r.fulfill({ json: resumen([pago]) }));
    await abrir(app, "/suscripcion?pago=pago-1");
    const recibido = app.getByRole("status").filter({ hasText: "Pago recibido" });
    await expect(recibido).toBeInViewport({ ratio: 1 });
    await expect(recibido).toContainText("6 de febrero de 2027");
    await expect(app.getByTestId("comprobante").first()).toContainText("25.807");
    expect(await desplazamientoHorizontal(app)).toBeLessThanOrEqual(0);
    await app.screenshot({ path: `e2e/capturas/s3/${info.project.name}-pago-recibido.png` });
  });

  test("S3 · si el valor pagado no coincide lo dice, no muestra «Pago recibido» y el comprobante queda «En revisión»", async ({ app }, info) => {
    await conCuenta(app, { plan: "Demo", planVenceEl: enUnaSemana() });
    const pago = { ...PAGO, status: "MISMATCH", paidAt: null, periodEnd: null, failureReason: "El valor pagado no coincide" };
    await app.route("**/api/billing/payments/pago-1", (r) => r.fulfill({ json: pago }));
    await app.route("**/api/billing/subscription", (r) => r.fulfill({ json: resumen([pago]) }));
    await abrir(app, "/suscripcion?pago=pago-1");
    await expect(app.getByRole("alert").filter({ hasText: "el valor no coincide" })).toBeVisible();
    await expect(app.getByText("Pago recibido")).toHaveCount(0);
    await expect(app.getByTestId("comprobante").first()).toContainText("En revisión");
    expect(await desplazamientoHorizontal(app)).toBeLessThanOrEqual(0);
    await app.screenshot({ path: `e2e/capturas/s3/${info.project.name}-valor-distinto.png` });
  });

  test("los comprobantes son tarjetas: nada se desplaza de lado ni se corta", async ({ app }) => {
    await conCuenta(app, { plan: "Básico", planVenceEl: enUnaSemana() });
    const pagos = Array.from({ length: 4 }, (_, i) => ({ ...PAGO, id: `p${i}`, status: "APPROVED" }));
    await app.route("**/api/billing/subscription", (r) => r.fulfill({ json: resumen(pagos) }));
    await abrir(app, "/suscripcion");
    await expect(app.getByTestId("comprobante")).toHaveCount(4);
    expect(await desplazamientoHorizontal(app)).toBeLessThanOrEqual(0);
  });
});
