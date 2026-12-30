import { readFileSync } from "node:fs";
import type { Page } from "@playwright/test";
import { abrir, expect, sesionDe, test } from "./fixtures";

/** Perfil, Suscripción y Centro de ayuda rediseñados. La API de cobro, el nombre y las sesiones se simulan en el navegador. */
const ANO = new Date().getFullYear();
const pago = (id: string, status: string, mes: string) => ({
  id,
  status,
  amountCop: 80_000,
  months: 1,
  periodStart: `${ANO}-${mes}-01T05:00:00.000Z`,
  periodEnd: `2027-01-06T05:00:00.000Z`,
  paidAt: status === "APPROVED" ? `${ANO}-${mes}-03T15:00:00.000Z` : null,
  createdAt: `${ANO}-${mes}-03T14:55:00.000Z`,
  failureReason: null,
});

async function conCuentaBasica(page: Page, usuario: object = {}) {
  const sesion = JSON.parse(sesionDe("propietario"));
  sesion.user = { ...sesion.user, isPlatformAdmin: false, ...usuario };
  sesion.user.accounts = sesion.user.accounts.map((c: object) => ({ ...c, plan: "Básico", basico: true, planVenceEl: null }));
  await page.route("**/api/auth/refresh", (route) => route.fulfill({ json: sesion }));
  await page.route("**/api/billing/subscription", (route) =>
    route.fulfill({ json: { precioMensualCop: 80_000, meses: 1, pagos: [pago("p-3", "APPROVED", "12"), pago("p-2", "APPROVED", "11"), pago("p-1", "REJECTED", "11"), pago("p-0", "MISMATCH", "10")], cobro: null } }),
  );
}

/** El contenido se desplaza dentro de <main>: ahí se mide que nada se salga de lado. */
const desborde = (page: Page) => page.locator("main").evaluate((m) => m.scrollWidth - m.clientWidth);

const captura = (page: Page, nombre: string, proyecto: string) => page.screenshot({ path: `e2e/capturas/cuenta/${proyecto}-${nombre}.png`, fullPage: true });

test.describe("Perfil, Suscripción y Centro de ayuda", () => {
  test.use({ rol: "propietario" });

  test("Perfil: cambia el nombre y cierra las demás sesiones", async ({ app }, info) => {
    await conCuentaBasica(app);
    // Este navegador tiene los avisos activos.
    await app.addInitScript(() => {
      const suscripcion = { endpoint: "https://push.example/este" };
      navigator.serviceWorker.getRegistration = async () => ({ pushManager: { getSubscription: async () => suscripcion }, getNotifications: async () => [] }) as never;
    });
    const enviados: unknown[] = [];
    await app.route("**/api/perfil/nombre", (route) => {
      enviados.push(route.request().postDataJSON());
      return route.fulfill({ json: { name: "Nombre Nuevo" } });
    });
    const cierres: Record<string, unknown>[] = [];
    await app.route("**/api/auth/sesiones/cerrar-otras", (route) => {
      cierres.push(route.request().postDataJSON());
      return route.fulfill({ json: { cerradas: 2 } });
    });
    await abrir(app, "/perfil");
    const main = app.getByRole("main");
    await app.getByRole("dialog").getByRole("button", { name: "Ahora no" }).click({ timeout: 3_000 }).catch(() => {});
    await main.getByLabel("Tu nombre").fill("Nombre Nuevo");
    await main.getByRole("button", { name: "Guardar tu nombre" }).click();
    await expect(main.getByText("Nombre guardado.")).toBeVisible();
    expect(enviados).toEqual([{ name: "Nombre Nuevo" }]);
    await main.getByRole("button", { name: "Cerrar las demás sesiones" }).click();
    await expect(main.getByText("aquí sigues dentro")).toBeVisible();
    // Se dice cuál es esta pestaña y estos avisos, para que no le corten lo suyo.
    expect(cierres).toEqual([{ avisos: "https://push.example/este", conexion: expect.any(String) }]);
    expect(await desborde(app)).toBeLessThanOrEqual(0);
    await captura(app, "perfil", info.project.name);
  });

  test("si el servidor corta el tiempo real y la sesión sigue viva, la pestaña vuelve a conectarse", async ({ app }) => {
    await conCuentaBasica(app);
    let conexiones = 0;
    await app.routeWebSocket(/socket\.io/, (ws) => {
      ws.connectToServer();
      // «41» es el aviso de desconexión que manda el servidor de socket.io.
      if (++conexiones === 1) setTimeout(() => ws.send("41"), 1_500);
    });
    await abrir(app, "/perfil");
    await expect.poll(() => conexiones, { timeout: 15_000 }).toBeGreaterThanOrEqual(2);
  });

  test("de una pantalla a otra por las pestañas, y «Tu perfil» dice qué falta", async ({ app }) => {
    await conCuentaBasica(app, { whatsapp: null });
    await abrir(app, "/perfil");
    const main = app.getByRole("main");
    await app.getByRole("dialog").getByRole("button", { name: "Ahora no" }).click({ timeout: 3_000 }).catch(() => {});
    const lista = main.getByTestId("te-falta");
    await expect(lista.getByRole("link", { name: /WhatsApp para avisos/ })).toContainText("falta");
    await expect(lista.getByRole("link", { name: /Nombre/ })).toContainText("listo");
    const pestanas = main.getByRole("navigation", { name: "Tu cuenta" });
    for (const [nombre, ruta] of [["Suscripción", /\/suscripcion$/], ["Centro de ayuda", /\/ayuda$/], ["Perfil", /\/perfil$/]] as const) {
      await pestanas.getByRole("link", { name: nombre }).click();
      await expect(app).toHaveURL(ruta);
      await expect(pestanas.getByRole("link", { name: nombre })).toHaveAttribute("aria-current", "page");
    }
    expect(await desborde(app)).toBeLessThanOrEqual(0);
  });

  test("Suscripción: descarga los pagos del año para Excel", async ({ app }) => {
    await conCuentaBasica(app);
    await abrir(app, "/suscripcion");
    await app.getByRole("dialog").getByRole("button", { name: "Ahora no" }).click({ timeout: 3_000 }).catch(() => {});
    const boton = app.getByRole("main").getByRole("button", { name: `Descargar ${ANO}` });
    const [descarga] = await Promise.all([app.waitForEvent("download"), boton.click()]);
    expect(descarga.suggestedFilename()).toBe(`pagos-redzilla-${ANO}.csv`);
    const texto = readFileSync(await descarga.path(), "utf8");
    expect(texto.charCodeAt(0)).toBe(0xfeff);
    const filas = texto.slice(1).split("\r\n");
    expect(filas).toHaveLength(5);
    expect(filas[0]).toBe('"Fecha";"Concepto";"Valor (COP)";"Estado";"Número"');
    expect(filas[1]).toContain('"80000";"Pagado";"p-3"');
    expect(filas[3]).toContain('"No se pudo cobrar";"p-1"');
  });

  test("Suscripción: filtra el historial y abre un comprobante", async ({ app }, info) => {
    await conCuentaBasica(app);
    await abrir(app, "/suscripcion");
    const main = app.getByRole("main");
    await app.getByRole("dialog").getByRole("button", { name: "Ahora no" }).click({ timeout: 3_000 }).catch(() => {});
    await expect(main.getByTestId("comprobante")).toHaveCount(4);
    await captura(app, "suscripcion", info.project.name);
    await main.getByRole("button", { name: "Con problema" }).click();
    await expect(main.getByTestId("comprobante")).toHaveCount(2);
    await expect(main.getByRole("button", { name: "Comprobante" })).toHaveCount(0);
    await main.getByRole("button", { name: "Pagados" }).click();
    await expect(main.getByTestId("comprobante")).toHaveCount(2);
    await main.getByRole("button", { name: "Comprobante" }).first().click();
    const recibo = app.getByRole("dialog", { name: "Comprobante de pago" });
    await expect(recibo).toContainText("80.000");
    await expect(recibo).toContainText("No es una factura electrónica");
    expect(await desborde(app)).toBeLessThanOrEqual(0);
    await captura(app, "comprobante", info.project.name);
  });

  test("Ayuda: busca sin tildes, filtra por tema y arma el reporte", async ({ app }, info) => {
    await conCuentaBasica(app);
    await abrir(app, "/ayuda");
    const main = app.getByRole("main");
    await app.getByRole("dialog").getByRole("button", { name: "Ahora no" }).click({ timeout: 3_000 }).catch(() => {});
    await captura(app, "ayuda", info.project.name);
    await main.getByLabel("Buscar en la ayuda").fill("DIFUSION");
    await expect(main.locator("details")).toHaveCount(2);
    await main.getByLabel("Buscar en la ayuda").fill("");
    await main.getByRole("button", { name: /Plan y pagos/ }).click();
    await expect(main.locator("details")).toHaveCount(2);
    // Buscar desde otra sección vuelve a las preguntas; con las flechas se pasa de una a otra.
    await main.getByRole("tab", { name: "Aprende" }).click();
    await main.getByLabel("Buscar en la ayuda").fill("comprobante");
    await expect(main.getByRole("tab", { name: "Preguntas" })).toHaveAttribute("aria-selected", "true");
    await expect(main.getByText("¿Dónde está mi comprobante?")).toBeVisible();
    await main.getByLabel("Buscar en la ayuda").fill("");
    await main.getByRole("tab", { name: "Preguntas" }).press("ArrowRight");
    await expect(main.getByRole("tab", { name: "Reportar un problema" })).toHaveAttribute("aria-selected", "true");
    await main.getByRole("button", { name: "Mi pago" }).click();
    await main.getByLabel("Cuéntanos qué pasa").fill("No veo el recibo");
    const href = (await main.getByRole("link", { name: "Enviar a soporte" }).getAttribute("href"))!;
    const texto = decodeURIComponent(href.split("?text=")[1]!);
    expect(texto).toContain(`Mi cuenta es «${JSON.parse(sesionDe("propietario")).user.accounts[0].name}»`);
    expect(texto).toContain("Tema: Mi pago");
    expect(texto).toContain("No veo el recibo");
    expect(await desborde(app)).toBeLessThanOrEqual(0);
  });
});
