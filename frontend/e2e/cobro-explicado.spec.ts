import type { Page } from "@playwright/test";
import { abrir, desplazamientoHorizontal, expect, sesionDe, test } from "./fixtures";

/**
 * P3 · Pantallas de pago y cuenta bloqueada explicadas: el desglose antes de ir a Bold, el aviso fijo de los días de gracia y la
 * cuenta cortada que dice cuánto pagar para volver. Corre en todos los anchos; el celular (375 px) y el computador (1366 px) son
 * los que se revisan para el PR. El cobro lo calcula el servidor (backend/src/modules/tenancy/cobro-calendario.spec.ts): aquí se
 * simula su respuesta y se comprueba que la pantalla la muestra tal cual, sin calcular nada.
 */
const hace = (horas: number) => new Date(Date.now() - horas * 3_600_000).toISOString();
const dentroDe = (dias: number) => new Date(Date.now() + dias * 86_400_000).toISOString();
const CANAL = { id: "c1", type: "WHATSAPP", name: "Ventas", externalId: "123", displayIdentifier: "+57 300 000 0000", status: "CONNECTED", settings: {}, lastMessageAt: null, hasCredentials: true, hasServiceWindow: false };

/** Pago del 25 de diciembre: los 7 días que faltan más enero completo. */
const COBRO_DOS_MESES = {
  montoCop: 98_065,
  meses: 2,
  primerPago: true,
  planVenceEl: "2027-02-06T05:00:00.000Z",
  desglose: [
    { concepto: "7 días de diciembre", montoCop: 18_065 },
    { concepto: "Enero completo", montoCop: 80_000 },
  ],
  explicacion: "Pagas 7 días de diciembre ($18.065) más enero completo ($80.000) = $98.065. Tu plan queda activo hasta el 5 de febrero.",
  motivo: "Como faltan 7 días o menos para terminar diciembre, este pago incluye enero completo.",
  activoHasta: "5 de febrero",
  gracia: null,
};

/** Día 3 del mes con el mes sin pagar: la cuenta sigue activa y le quedan 3 días. */
const COBRO_EN_GRACIA = {
  montoCop: 80_000,
  meses: 1,
  primerPago: false,
  planVenceEl: "2027-03-06T05:00:00.000Z",
  desglose: [{ concepto: "Febrero completo", montoCop: 80_000 }],
  explicacion: "Pagas febrero completo: $80.000. Tu plan queda activo hasta el 5 de marzo.",
  motivo: null,
  activoHasta: "5 de marzo",
  gracia: { diasQueQuedan: 3, texto: "Ya empezó tu mes. Paga antes del 5 para no perder el servicio.", quedan: "Te quedan 3 días." },
};

async function conCuenta(page: Page, parche: Record<string, unknown>) {
  const sesion = JSON.parse(sesionDe("propietario"));
  sesion.user.isPlatformAdmin = false;
  sesion.user.accounts = sesion.user.accounts.map((c: object) => ({ ...c, ...parche }));
  await page.route("**/api/auth/refresh", (route) => route.fulfill({ json: sesion }));
}

const conCobro = (page: Page, cobro: object | null) => page.route("**/api/billing/subscription", (r) => r.fulfill({ json: { precioMensualCop: 80_000, meses: 1, pagos: [], cobro } }));
const conCanales = (page: Page) => page.route("**/api/channels", (r) => r.fulfill({ json: [CANAL] }));
const pagar = (page: Page) => page.getByRole("button", { name: /^Pagar/ });
const celular = (page: Page) => (page.viewportSize()?.width ?? 1280) < 768;
/** En Suscripción «Pagar» abre primero el detalle de lo que se cobra; desde ahí se sigue a Bold. */
const verDetalle = (page: Page) => pagar(page).click();
const continuar = (page: Page) => page.getByRole("button", { name: "Continuar a Bold" });
/** ¿Algún texto de la caja se corta o se sale? (el contenido mide más que su caja) */
const seCorta = (page: Page, testId: string) =>
  page.getByTestId(testId).first().evaluate((caja) => [caja, ...caja.querySelectorAll("*")].some((e) => e.scrollWidth > e.clientWidth + 1));

test.describe("Pago explicado: cuánto, por qué y hasta cuándo", () => {
  test.use({ rol: "propietario" });

  test("Suscripción muestra el desglose, el total y hasta cuándo queda activo antes del botón de pagar", async ({ app }) => {
    await conCuenta(app, { plan: "Demo", planVenceEl: dentroDe(2) });
    await conCobro(app, COBRO_DOS_MESES);
    await abrir(app, "/suscripcion");
    const desglose = app.getByTestId("desglose-de-cobro");
    // El botón cobra el total real, no el precio del mes.
    await expect(pagar(app)).toContainText("98.065");
    expect((await pagar(app).boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await expect(desglose).toHaveCount(0);
    await verDetalle(app);
    await expect(desglose).toBeVisible();
    await expect(desglose.getByTestId("renglon-de-cobro")).toHaveCount(2);
    await expect(desglose.getByTestId("renglon-de-cobro").nth(0)).toContainText("7 días de diciembre");
    await expect(desglose.getByTestId("renglon-de-cobro").nth(0)).toContainText("18.065");
    await expect(desglose.getByTestId("renglon-de-cobro").nth(1)).toContainText("Enero completo");
    await expect(desglose.getByTestId("renglon-de-cobro").nth(1)).toContainText("80.000");
    await expect(desglose.getByTestId("total-a-pagar")).toContainText("98.065");
    await expect(desglose).toContainText("Como faltan 7 días o menos para terminar diciembre, este pago incluye enero completo.");
    await expect(desglose.getByTestId("activo-hasta")).toHaveText("Tu plan queda activo hasta el 5 de febrero.");
    // El desglose va antes del botón que lleva a Bold.
    await continuar(app).scrollIntoViewIfNeeded();
    const cajaBoton = (await continuar(app).boundingBox())!;
    const cajaDesglose = (await desglose.boundingBox())!;
    expect(cajaDesglose.y + cajaDesglose.height).toBeLessThanOrEqual(cajaBoton.y);
    expect(cajaBoton.height).toBeGreaterThanOrEqual(44);
    expect(await desplazamientoHorizontal(app)).toBeLessThanOrEqual(0);
    expect(await seCorta(app, "desglose-de-cobro")).toBe(false);
    // Palabras sencillas: nada de «prorrateo» ni de la cuenta con signos.
    for (const zona of [app.locator("main"), app.getByRole("dialog")]) {
      await expect(zona).not.toContainText(/prorrat/i);
      await expect(zona).not.toContainText(/[×÷]/);
      // Los textos del cobro de 30 días ya no salen.
      await expect(zona).not.toContainText("por un mes");
      await expect(zona).not.toContainText("Bold vuelve a cobrar");
    }
    await expect(app.getByRole("dialog")).toContainText("Es un pago de una sola vez: cada mes pagas desde aquí, del 1 al 5.");
  });

  test("mientras el cobro no ha llegado el botón dice «Pagar» sin valor: nunca un total que no sea el del servidor", async ({ app }) => {
    await conCuenta(app, { plan: "Básico", planVenceEl: dentroDe(20) });
    let soltar = () => {};
    const espera = new Promise<void>((ok) => (soltar = ok));
    await app.route("**/api/billing/subscription", async (r) => {
      await espera;
      return r.fulfill({ json: { precioMensualCop: 80_000, meses: 1, pagos: [], cobro: COBRO_DOS_MESES } });
    });
    await abrir(app, "/suscripcion");
    await expect(pagar(app)).toHaveText("Pagar");
    await expect(app.getByTestId("desglose-de-cobro")).toHaveCount(0);
    soltar();
    await expect(pagar(app)).toContainText("98.065");
  });

  test("la fecha se llama «Fecha de corte si no pagas» y, fuera de la gracia, el aviso de «vence» sigue saliendo", async ({ app }) => {
    await conCuenta(app, { plan: "Básico", planVenceEl: dentroDe(2) });
    await conCobro(app, { ...COBRO_EN_GRACIA, gracia: null });
    await abrir(app, "/suscripcion");
    await expect(app.getByText("Fecha de corte si no pagas")).toBeVisible();
    await expect(app.getByText("Fecha de renovación")).toHaveCount(0);
    await expect(app.getByText(/Tu plan vence .* Paga a tiempo para no perder el servicio\./)).toBeVisible();
  });

  test("al volver de Bold con el pago aprobado dice hasta cuándo va el próximo pago, no «por un mes»", async ({ app }) => {
    await conCuenta(app, { plan: "Básico", planVenceEl: dentroDe(20) });
    const pago = { id: "pago-1", status: "APPROVED", amountCop: 98_065, months: 2, periodStart: "2026-12-25T13:00:00.000Z", periodEnd: "2027-02-06T05:00:00.000Z", paidAt: "2026-12-25T13:05:00.000Z", createdAt: "2026-12-25T13:00:00.000Z", failureReason: null };
    await app.route("**/api/billing/payments/pago-1", (r) => r.fulfill({ json: pago }));
    await app.route("**/api/billing/subscription", (r) => r.fulfill({ json: { precioMensualCop: 80_000, meses: 1, pagos: [pago], cobro: { ...COBRO_EN_GRACIA, gracia: null } } }));
    await abrir(app, "/suscripcion?pago=pago-1");
    await expect(app.getByText("Pago recibido")).toBeVisible();
    await expect(app.getByText("Tu cuenta quedó activa. Tu próximo pago va antes del 6 de febrero de 2027.")).toBeVisible();
    await expect(app.getByTestId("comprobante").first()).toContainText("activo hasta antes del 6 de febrero de 2027");
    await expect(app.locator("main")).not.toContainText("por un mes");
  });

  test("la pantalla no calcula: muestra el total que manda el servidor aunque no coincida con la suma", async ({ app }) => {
    await conCuenta(app, { plan: "Básico", planVenceEl: dentroDe(20) });
    await conCobro(app, { ...COBRO_DOS_MESES, montoCop: 91_234, activoHasta: "5 de un mes inventado" });
    await abrir(app, "/suscripcion");
    await expect(pagar(app)).toContainText("91.234");
    await verDetalle(app);
    await expect(app.getByTestId("total-a-pagar")).toContainText("91.234");
    await expect(app.getByTestId("activo-hasta")).toContainText("5 de un mes inventado");
  });

  test("quien ya está al día lo lee primero: no debe nada y el pago es para adelantar el mes siguiente", async ({ app }) => {
    await conCuenta(app, { plan: "Básico", planVenceEl: dentroDe(20) });
    await conCobro(app, { ...COBRO_EN_GRACIA, gracia: null, alDia: "Ya estás al día: tienes pagado hasta enero. Si pagas ahora, adelantas febrero." });
    await abrir(app, "/suscripcion");
    const desglose = app.getByTestId("desglose-de-cobro");
    await expect(pagar(app)).toContainText("80.000");
    await verDetalle(app);
    await expect(desglose.getByTestId("al-dia")).toHaveText("Ya estás al día: tienes pagado hasta enero. Si pagas ahora, adelantas febrero.");
    await expect(desglose.getByRole("heading", { name: "Si pagas ahora" })).toBeVisible();
    await expect(desglose.getByRole("heading", { name: "Lo que pagas hoy" })).toHaveCount(0);
    // La frase va antes de los renglones.
    const frase = (await desglose.getByTestId("al-dia").boundingBox())!;
    const renglon = (await desglose.getByTestId("renglon-de-cobro").first().boundingBox())!;
    expect(frase.y + frase.height).toBeLessThanOrEqual(renglon.y);
    expect(await desplazamientoHorizontal(app)).toBeLessThanOrEqual(0);
    expect(await seCorta(app, "desglose-de-cobro")).toBe(false);
  });

  test("quien sí debe no ve «ya estás al día» y el título sigue siendo «Lo que pagas hoy»", async ({ app }) => {
    await conCuenta(app, { plan: "Demo", planVenceEl: dentroDe(2) });
    await conCobro(app, { ...COBRO_DOS_MESES, alDia: null });
    await abrir(app, "/suscripcion");
    const desglose = app.getByTestId("desglose-de-cobro");
    await verDetalle(app);
    await expect(desglose.getByRole("heading", { name: "Lo que pagas hoy" })).toBeVisible();
    await expect(desglose.getByTestId("al-dia")).toHaveCount(0);
  });

  test("un solo renglón cuando se paga el mes completo, y sin frase de «por qué»", async ({ app }) => {
    await conCuenta(app, { plan: "Básico", planVenceEl: dentroDe(20) });
    await conCobro(app, { ...COBRO_EN_GRACIA, gracia: null });
    await abrir(app, "/suscripcion");
    await expect(pagar(app)).toContainText("80.000");
    await verDetalle(app);
    await expect(app.getByTestId("renglon-de-cobro")).toHaveCount(1);
    await expect(app.getByTestId("renglon-de-cobro")).toContainText("Febrero completo");
    await expect(app.getByTestId("desglose-de-cobro")).not.toContainText("Como faltan");
  });

  test("al tocar «Pagar» el botón responde enseguida (menos de 400 ms) mientras Bold contesta", async ({ app }) => {
    await conCuenta(app, { plan: "Básico", planVenceEl: dentroDe(20) });
    await conCobro(app, COBRO_DOS_MESES);
    await app.route("**/api/billing/checkout", async (r) => {
      await new Promise((ok) => setTimeout(ok, 1_500));
      return r.fulfill({ status: 503, json: { message: "El pago en línea todavía no está disponible. Inténtalo más tarde." } });
    });
    await abrir(app, "/suscripcion");
    await verDetalle(app);
    await continuar(app).click();
    await expect(continuar(app)).toBeDisabled({ timeout: 400 });
  });

  test("si el cobro no se puede consultar lo dice con palabras claras, sin inventar un total", async ({ app }) => {
    await conCuenta(app, { plan: "Básico", planVenceEl: dentroDe(20) });
    await app.route("**/api/billing/subscription", (r) => r.fulfill({ status: 400, json: { message: "No disponible" } }));
    await abrir(app, "/suscripcion");
    await expect(app.getByText("No pudimos mostrar el total en este momento. Puedes pagar igual: Bold te muestra el valor antes de cobrar.")).toBeVisible();
    await expect(pagar(app)).toHaveText("Pagar");
    await expect(app.getByTestId("desglose-de-cobro")).toHaveCount(0);
  });

  test("un pago que Bold rechazó o que quedó en revisión no dice «activo hasta»: ese pago no activó nada", async ({ app }) => {
    await conCuenta(app, { plan: "Básico", planVenceEl: dentroDe(20) });
    const base = { amountCop: 98_065, months: 2, periodStart: "2026-12-25T13:00:00.000Z", periodEnd: "2027-02-06T05:00:00.000Z", createdAt: "2026-12-25T13:00:00.000Z" };
    const pagos = [
      { ...base, id: "malo", status: "REJECTED", paidAt: null, failureReason: "Bold no pudo cobrar el pago" },
      { ...base, id: "bueno", status: "APPROVED", paidAt: "2026-12-25T13:05:00.000Z", failureReason: null },
      { ...base, id: "raro", status: "MISMATCH", paidAt: null, failureReason: "El valor pagado no coincide" },
    ];
    await app.route("**/api/billing/subscription", (r) => r.fulfill({ json: { precioMensualCop: 80_000, meses: 1, pagos, cobro: { ...COBRO_EN_GRACIA, gracia: null } } }));
    await abrir(app, "/suscripcion");
    await expect(app.getByTestId("comprobante")).toHaveCount(3);
    await expect(app.getByTestId("comprobante").nth(2)).toContainText("En revisión");
    await expect(app.getByTestId("comprobante").nth(2)).not.toContainText("activo hasta");
    await expect(app.getByTestId("comprobante").nth(1)).toContainText("activo hasta antes del 6 de febrero de 2027");
    await expect(app.getByTestId("comprobante").nth(0)).toContainText("No se pudo cobrar");
    await expect(app.getByTestId("comprobante").nth(0)).not.toContainText("activo hasta");
  });

  test("una cuenta ya cortada ve la fecha como «Se cortó el», no como un corte por venir", async ({ app }) => {
    // Solo el equipo de la plataforma entra a Suscripción con la cuenta cortada; el cliente ve la pantalla de bloqueo.
    const sesion = JSON.parse(sesionDe("propietario"));
    sesion.user.isPlatformAdmin = true;
    sesion.user.accounts = sesion.user.accounts.map((c: object) => ({ ...c, plan: "Básico", planVenceEl: "2026-12-06T05:00:00.000Z" }));
    await app.route("**/api/auth/refresh", (route) => route.fulfill({ json: sesion }));
    await conCobro(app, COBRO_DOS_MESES);
    await abrir(app, "/suscripcion");
    await expect(app.getByText("Se cortó el").first()).toBeVisible();
    await expect(app.getByText("Fecha de corte si no pagas")).toHaveCount(0);
    await expect(app.getByText("Tu servicio se cortó por falta de pago.", { exact: false })).toBeVisible();
    await verDetalle(app);
    await expect(app.getByTestId("desglose-de-cobro")).toBeVisible();
  });

  test("un plan sin precio no muestra desglose y no deja pagar", async ({ app }) => {
    await conCuenta(app, { plan: "Profesional", planVenceEl: dentroDe(20) });
    await app.route("**/api/billing/subscription", (r) => r.fulfill({ json: { precioMensualCop: null, meses: 1, pagos: [], cobro: null } }));
    await abrir(app, "/suscripcion");
    await expect(app.getByRole("button", { name: "Precio por definir" })).toBeDisabled();
    await expect(app.getByTestId("desglose-de-cobro")).toHaveCount(0);
  });
});

test.describe("Aviso fijo de los días de gracia (del 1 al 5)", () => {
  test.use({ rol: "propietario" });

  test("con el mes sin pagar sale el aviso con los días que quedan y el botón «Pagar ahora»", async ({ app }) => {
    await conCuenta(app, { plan: "Básico", planVenceEl: dentroDe(3) });
    await conCobro(app, COBRO_EN_GRACIA);
    await abrir(app, "/contactos");
    const aviso = app.getByTestId("aviso-de-gracia");
    await expect(aviso).toBeVisible();
    await expect(aviso).toContainText("Ya empezó tu mes. Paga antes del 5 para no perder el servicio.");
    await expect(aviso.getByTestId("dias-de-gracia")).toHaveText("Te quedan 3 días.");
    // Es fijo: no se puede cerrar.
    await expect(aviso.getByRole("button")).toHaveCount(0);
    const enlace = aviso.getByRole("link", { name: "Pagar ahora" });
    await expect(enlace).toBeVisible();
    expect((await enlace.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    expect(await desplazamientoHorizontal(app)).toBeLessThanOrEqual(0);
    expect(await seCorta(app, "aviso-de-gracia")).toBe(false);
    // No tapa la barra de abajo del celular.
    if (celular(app)) {
      const barra = app.locator("nav").last();
      const cajaAviso = (await aviso.boundingBox())!;
      const cajaBarra = (await barra.boundingBox())!;
      expect(cajaAviso.y + cajaAviso.height).toBeLessThanOrEqual(cajaBarra.y);
    }
    await enlace.click();
    await expect(app).toHaveURL(/\/suscripcion$/);
    await expect(app.getByRole("heading", { name: "Suscripción" })).toBeVisible();
  });

  test("en Suscripción el aviso sigue arriba, sin botón repetido, y el de pagar está en la pantalla", async ({ app }) => {
    await conCuenta(app, { plan: "Básico", planVenceEl: dentroDe(3) });
    await conCobro(app, COBRO_EN_GRACIA);
    await abrir(app, "/suscripcion");
    const aviso = app.getByTestId("aviso-de-gracia");
    await expect(aviso).toBeVisible();
    await expect(aviso.getByTestId("dias-de-gracia")).toHaveText("Te quedan 3 días.");
    await expect(aviso.getByRole("link")).toHaveCount(0);
    await expect(pagar(app)).toContainText("80.000");
    // El aviso amarillo de «vence en N días» no se repite debajo.
    await expect(app.getByText(/Tu plan vence/)).toHaveCount(0);
    expect(await desplazamientoHorizontal(app)).toBeLessThanOrEqual(0);
  });

  test("el último día lo dice con las palabras del servidor", async ({ app }) => {
    await conCuenta(app, { plan: "Básico", planVenceEl: dentroDe(1) });
    await conCobro(app, { ...COBRO_EN_GRACIA, gracia: { ...COBRO_EN_GRACIA.gracia, diasQueQuedan: 1, quedan: "Hoy es el último día." } });
    await abrir(app, "/contactos");
    await expect(app.getByTestId("dias-de-gracia")).toHaveText("Hoy es el último día.");
  });

  for (const [caso, cuenta] of [["con el mes pagado", { plan: "Básico", planVenceEl: dentroDe(20) }], ["en la prueba gratis", { plan: "Demo", planVenceEl: dentroDe(3) }]] as const) {
    test(`${caso} no sale`, async ({ app }) => {
      await conCuenta(app, cuenta);
      await conCobro(app, { ...COBRO_EN_GRACIA, gracia: null });
      await abrir(app, "/suscripcion");
      // El desglose ya está pintado con ese mismo cobro: si el aviso fuera a salir, ya estaría.
      await expect(pagar(app)).toContainText("80.000");
      await expect(app.getByTestId("aviso-de-gracia")).toHaveCount(0);
    });
  }

  test("lo ve todo el equipo, también un asesor", async ({ app }) => {
    await conCuenta(app, { plan: "Básico", planVenceEl: dentroDe(3), role: "AGENT" });
    await conCobro(app, COBRO_EN_GRACIA);
    await abrir(app, "/contactos");
    await expect(app.getByTestId("aviso-de-gracia")).toBeVisible();
    await expect(app.getByTestId("dias-de-gracia")).toHaveText("Te quedan 3 días.");
  });

  test("dentro de un chat no sale: la caja de escribir necesita el alto", async ({ app }) => {
    await conCuenta(app, { plan: "Básico", planVenceEl: dentroDe(3) });
    await conCobro(app, COBRO_EN_GRACIA);
    await abrir(app, "/bandeja");
    await expect(app.getByTestId("aviso-de-gracia")).toBeVisible();
    await app.locator('main a[href^="/bandeja/"]').first().click();
    await expect(app).toHaveURL(/\/bandeja\/.+/);
    await expect(app.getByTestId("aviso-de-gracia")).toHaveCount(0);
  });

  test("con la app abierta y a la vista se actualiza solo a los 10 minutos: de «Te quedan 2 días» a «Hoy es el último día»", async ({ app }) => {
    await app.clock.install({ time: new Date() });
    await conCuenta(app, { plan: "Básico", planVenceEl: dentroDe(2) });
    let ultimoDia = false;
    await app.route("**/api/billing/subscription", (r) =>
      r.fulfill({ json: { precioMensualCop: 80_000, meses: 1, pagos: [], cobro: { ...COBRO_EN_GRACIA, gracia: { ...COBRO_EN_GRACIA.gracia, diasQueQuedan: ultimoDia ? 1 : 2, quedan: ultimoDia ? "Hoy es el último día." : "Te quedan 2 días." } } } }),
    );
    await abrir(app, "/contactos");
    await expect(app.getByTestId("dias-de-gracia")).toHaveText("Te quedan 2 días.");
    ultimoDia = true;
    await app.clock.fastForward("10:30");
    await expect(app.getByTestId("dias-de-gracia")).toHaveText("Hoy es el último día.");
  });

  test("se actualiza solo al cambiar el día en Colombia, sin esperar los 10 minutos: de «Te quedan 2 días» a «Hoy es el último día»", async ({ app }) => {
    // Dos minutos antes de la próxima medianoche de Colombia (05:00 UTC).
    const DIA = 86_400_000;
    const medianoche = Math.ceil((Date.now() - 5 * 3_600_000) / DIA) * DIA + 5 * 3_600_000;
    await app.clock.install({ time: new Date(medianoche - 2 * 60_000) });
    await conCuenta(app, { plan: "Básico", planVenceEl: dentroDe(2) });
    let ultimoDia = false;
    let pedidos = 0;
    await app.route("**/api/billing/subscription", (r) => {
      pedidos += 1;
      return r.fulfill({ json: { precioMensualCop: 80_000, meses: 1, pagos: [], cobro: { ...COBRO_EN_GRACIA, gracia: { ...COBRO_EN_GRACIA.gracia, diasQueQuedan: ultimoDia ? 1 : 2, quedan: ultimoDia ? "Hoy es el último día." : "Te quedan 2 días." } } } });
    });
    await abrir(app, "/contactos");
    await expect(app.getByTestId("dias-de-gracia")).toHaveText("Te quedan 2 días.");
    // Un minuto antes de la medianoche todavía no se vuelve a pedir.
    const antes = pedidos;
    await app.clock.fastForward("01:00");
    expect(pedidos).toBe(antes);
    ultimoDia = true;
    await app.clock.fastForward("01:10");
    await expect(app.getByTestId("dias-de-gracia")).toHaveText("Hoy es el último día.");
    // Una sola vez por cambio de día (por pantalla que lo use), no una ráfaga.
    expect(pedidos).toBe(antes + 1);
  });

  test("se actualiza solo al volver a la pestaña: de «Te quedan 3 días» a pagado, sin recargar", async ({ app }) => {
    await conCuenta(app, { plan: "Básico", planVenceEl: dentroDe(3) });
    let pagado = false;
    await app.route("**/api/billing/subscription", (r) => r.fulfill({ json: { precioMensualCop: 80_000, meses: 1, pagos: [], cobro: pagado ? { ...COBRO_EN_GRACIA, gracia: null } : COBRO_EN_GRACIA } }));
    await abrir(app, "/contactos");
    await expect(app.getByTestId("aviso-de-gracia")).toBeVisible();
    // Otra persona del equipo paga en otro aparato; aquí solo se vuelve a mirar la pestaña.
    pagado = true;
    await app.evaluate(() => {
      // Así avisa el navegador que la pestaña volvió a estar a la vista.
      document.dispatchEvent(new Event("visibilitychange", { bubbles: true }));
    });
    await expect(app.getByTestId("aviso-de-gracia")).toHaveCount(0);
  });
});

test.describe("Cuenta bloqueada explicada", () => {
  test.use({ rol: "propietario" });

  test("dice que se cortó por falta de pago, cuánto pagar ahora y recuerda que puede desconectar su WhatsApp", async ({ app }) => {
    await conCuenta(app, { plan: "Básico", planVenceEl: "2026-12-06T05:00:00.000Z" });
    await conCobro(app, COBRO_DOS_MESES);
    await conCanales(app);
    await abrir(app, "/bandeja");
    const pantalla = app.getByTestId("pantalla-bloqueada");
    await expect(pantalla).toBeVisible();
    await expect(pantalla).toContainText("Tu servicio se cortó el 6 de diciembre de 2026 por falta de pago.");
    const desglose = pantalla.getByTestId("desglose-de-cobro");
    await expect(desglose).toContainText("Para volver, hoy pagas");
    await expect(desglose.getByTestId("renglon-de-cobro")).toHaveCount(2);
    await expect(desglose.getByTestId("total-a-pagar")).toContainText("98.065");
    await expect(desglose.getByTestId("activo-hasta")).toHaveText("Tu plan queda activo hasta el 5 de febrero.");
    await expect(pagar(app)).toContainText("98.065");
    await expect(pantalla.getByTestId("recordatorio-desconectar")).toContainText("puedes desconectar tu WhatsApp para usar tu número en otra parte");
    await expect(app.getByRole("button", { name: "Desconectar mi WhatsApp" })).toBeVisible();
    await expect(pantalla).not.toContainText(/prorrat/i);
  });

  test("el botón lee el total del servidor (no suma renglones) y, al desconectar, el recordatorio desaparece", async ({ app }) => {
    await conCuenta(app, { plan: "Básico", planVenceEl: hace(30) });
    await conCobro(app, { ...COBRO_DOS_MESES, montoCop: 91_234 });
    let canales: object[] = [CANAL];
    await app.route("**/api/channels", (r) => r.fulfill({ json: canales }));
    await app.route("**/api/channels/*", (r) => {
      if (r.request().method() !== "PATCH") return r.fallback();
      canales = [{ ...CANAL, status: "DISCONNECTED" }];
      return r.fulfill({ json: canales[0] });
    });
    await abrir(app, "/bandeja");
    await expect(app.getByTestId("total-a-pagar")).toContainText("91.234");
    await expect(pagar(app)).toContainText("91.234");
    await expect(app.getByTestId("recordatorio-desconectar")).toBeVisible();
    await app.getByRole("button", { name: "Desconectar mi WhatsApp" }).click();
    await app.getByRole("dialog").getByRole("button", { name: "Sí, desconectar" }).click();
    await expect(app.getByText("Tu WhatsApp está desconectado")).toBeVisible();
    await expect(app.getByTestId("recordatorio-desconectar")).toHaveCount(0);
  });

  test("con el desglose todo cabe en una vista: «Pagar» siempre a la vista, 44 px y nada se corta ni se desplaza", async ({ app }) => {
    await conCuenta(app, { plan: "Básico", planVenceEl: hace(30) });
    await conCobro(app, COBRO_DOS_MESES);
    await conCanales(app);
    await abrir(app, "/bandeja");
    await expect(app.getByTestId("desglose-de-cobro")).toBeVisible();
    const acciones = [pagar(app), app.getByRole("button", { name: "Desconectar mi WhatsApp" }), app.getByRole("link", { name: "Escribir a asistencia" })];
    for (const a of acciones) {
      await expect(a).toBeInViewport({ ratio: 1 });
      expect((await a.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    }
    expect(await desplazamientoHorizontal(app)).toBeLessThanOrEqual(0);
    const sobra = await app.evaluate(() => {
      const main = document.querySelector("main")!;
      return main.scrollHeight - main.clientHeight;
    });
    expect(sobra).toBeLessThanOrEqual(0);
    expect(await seCorta(app, "desglose-de-cobro")).toBe(false);
  });

  test("mientras el cobro no ha llegado, o si falla, el botón dice «Pagar» sin valor", async ({ app }) => {
    await conCuenta(app, { plan: "Básico", planVenceEl: hace(30) });
    await conCanales(app);
    let soltar = () => {};
    const espera = new Promise<void>((ok) => (soltar = ok));
    let falla = false;
    await app.route("**/api/billing/subscription", async (r) => {
      if (falla) return r.fulfill({ status: 400, json: { message: "No disponible" } });
      await espera;
      return r.fulfill({ json: { precioMensualCop: 80_000, meses: 1, pagos: [], cobro: COBRO_DOS_MESES } });
    });
    await abrir(app, "/bandeja");
    await expect(app.getByTestId("pantalla-bloqueada")).toBeVisible();
    await expect(pagar(app)).toHaveText("Pagar");
    soltar();
    await expect(pagar(app)).toContainText("98.065");
    falla = true;
    await app.reload();
    await expect(app.getByText("No pudimos mostrar el total en este momento.", { exact: false })).toBeVisible();
    await expect(pagar(app)).toHaveText("Pagar");
  });

  test("la prueba vencida también ve cuánto pagar; quien no es dueño no ve el recordatorio de desconectar", async ({ app }) => {
    await conCuenta(app, { plan: "Demo", planVenceEl: hace(2), role: "AGENT" });
    await conCobro(app, COBRO_DOS_MESES);
    await conCanales(app);
    await abrir(app, "/bandeja");
    await expect(app.getByTestId("pantalla-bloqueada")).toContainText("Tu prueba gratuita terminó y no vimos el pago.");
    await expect(app.getByTestId("total-a-pagar")).toContainText("98.065");
    await expect(app.getByTestId("recordatorio-desconectar")).toHaveCount(0);
  });
});
