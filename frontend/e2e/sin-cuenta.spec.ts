import type { Page } from "@playwright/test";
import { destinoDeEntrada } from "../src/features/auth/google";
import type { SessionUser } from "../src/features/auth/types";
import { abrir, desplazamientoHorizontal, expect, sesionDe, test } from "./fixtures";

/**
 * X2 · Quien es de una agencia y no tiene cuenta ve una pantalla neutra y sencilla («Tu acceso aún no está disponible») en vez del
 * 403 de /admin/empresas. Corre en todos los anchos del proyecto; el celular (375 px) y el computador (1366 px) son los que se revisan
 * para el PR. La API se simula en el navegador: el 403 del servidor para quien no es operador ya lo prueban las pruebas del backend.
 */
const AGENCIA = { id: "ag1", name: "Agencia Norte", slug: "norte" };
const usuario = (parche: Partial<SessionUser>) => ({ isPlatformAdmin: false, accounts: [], agencies: [], ...parche }) as SessionUser;

test.describe("A dónde va quien entra (regla)", () => {
  test("con cuentas va a la Bandeja, aunque también sea de una agencia", () => {
    expect(destinoDeEntrada(usuario({ accounts: [{ id: "c1" }] as SessionUser["accounts"], agencies: [AGENCIA] }))).toBe("/bandeja");
  });
  test("el equipo de la plataforma va al administrador", () => {
    expect(destinoDeEntrada(usuario({ isPlatformAdmin: true }))).toBe("/admin/empresas");
  });
  test("de una agencia y sin cuenta va a la pantalla neutra, no al administrador", () => {
    expect(destinoDeEntrada(usuario({ agencies: [AGENCIA] }))).toBe("/sin-cuenta");
  });
  test("sin cuentas ni agencia no tiene a dónde entrar", () => {
    expect(destinoDeEntrada(usuario({}))).toBeNull();
  });
});

/** La web recibe a una persona de agencia sin ninguna cuenta; el servidor contesta 403 a todo /admin, como en producción. */
async function comoAgenciaSinCuenta(page: Page, agencias: object[] = [AGENCIA]) {
  const sesion = JSON.parse(sesionDe("gerente"));
  sesion.user.isPlatformAdmin = false;
  sesion.user.accounts = [];
  sesion.user.agencies = agencias;
  const peticionesAdmin: string[] = [];
  await page.route("**/api/auth/refresh", (route) => route.fulfill({ json: sesion }));
  await page.route("**/api/admin/**", (route) => {
    peticionesAdmin.push(route.request().url());
    return route.fulfill({ status: 403, json: { message: "Forbidden" } });
  });
  return peticionesAdmin;
}

test.describe("Agencia sin cuenta: pantalla neutra", () => {
  test("ve una pantalla clara, sin error 403 ni menú de la app", async ({ app }) => {
    const admin = await comoAgenciaSinCuenta(app);
    await abrir(app, "/sin-cuenta");
    await expect(app.getByTestId("pantalla-sin-cuenta")).toBeVisible();
    await expect(app.getByRole("heading", { name: "Tu acceso aún no está disponible" })).toBeVisible();
    await expect(app.getByText("Tu usuario es de una agencia")).toBeVisible();
    await expect(app.getByText("Forbidden")).toHaveCount(0);
    await expect(app.getByRole("link", { name: "Bandeja" })).toHaveCount(0);
    expect(admin).toEqual([]);
  });

  test("quien escribe /admin/empresas a mano llega a la misma pantalla sin pedir nada al administrador", async ({ app }) => {
    const admin = await comoAgenciaSinCuenta(app);
    await app.goto("/admin/empresas");
    await expect(app.getByTestId("pantalla-sin-cuenta")).toBeVisible();
    await expect(app).toHaveURL(/\/sin-cuenta$/);
    expect(admin).toEqual([]);
  });

  test("cabe completa sin desplazarse y los botones tocan a 44 px", async ({ app }) => {
    await comoAgenciaSinCuenta(app);
    await abrir(app, "/sin-cuenta");
    const acciones = [app.getByRole("button", { name: "Cerrar sesión" }), app.getByRole("link", { name: "Escribir a soporte" })];
    for (const a of acciones) {
      await expect(a).toBeVisible();
      expect((await a.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      const caja = (await a.boundingBox())!;
      expect(caja.x).toBeGreaterThanOrEqual(0);
      expect(caja.x + caja.width).toBeLessThanOrEqual(app.viewportSize()!.width);
    }
    expect(await desplazamientoHorizontal(app)).toBeLessThanOrEqual(0);
    const sobra = await app.evaluate(() => document.documentElement.scrollHeight - document.documentElement.clientHeight);
    expect(sobra).toBeLessThanOrEqual(0);
  });

  test("«Escribir a soporte» abre el WhatsApp de asistencia", async ({ app }) => {
    await comoAgenciaSinCuenta(app);
    await abrir(app, "/sin-cuenta");
    const href = await app.getByRole("link", { name: "Escribir a soporte" }).getAttribute("href");
    expect(href).toMatch(/^https:\/\/wa\.me\//);
    expect(decodeURIComponent(href!)).toContain("Agencia Norte");
  });

  test("«Cerrar sesión» cierra la sesión en el servidor y vuelve al ingreso", async ({ app }) => {
    await comoAgenciaSinCuenta(app);
    let cierres = 0;
    await app.route("**/api/auth/logout", (r) => {
      cierres++;
      return r.fulfill({ status: 204, body: "" });
    });
    await abrir(app, "/sin-cuenta");
    await app.getByRole("button", { name: "Cerrar sesión" }).click();
    await expect(app).toHaveURL(/\/login/);
    expect(cierres).toBe(1);
    // La sesión local quedó vacía: aunque la renovación siga contestando, el ingreso no rebota de vuelta a la pantalla neutra.
    await app.waitForTimeout(1500);
    await expect(app).toHaveURL(/\/login/);
  });

  test("sin cuentas ni agencia no se le dice que es de una agencia y puede salir", async ({ app }) => {
    await comoAgenciaSinCuenta(app, []);
    await app.goto("/bandeja");
    await expect(app.getByTestId("pantalla-sin-cuenta")).toBeVisible();
    await expect(app.getByText("es de una agencia")).toHaveCount(0);
    await expect(app.getByText("todavía no tiene una cuenta de empresa")).toBeVisible();
    await expect(app.getByRole("button", { name: "Cerrar sesión" })).toBeVisible();
  });

  test("si no hay red al abrir, reintenta la sesión sin recargar y muestra la pantalla", async ({ app }) => {
    const sesion = JSON.parse(sesionDe("gerente"));
    Object.assign(sesion.user, { isPlatformAdmin: false, accounts: [], agencies: [AGENCIA] });
    let intentos = 0;
    await app.route("**/api/auth/refresh", (route) => (++intentos === 1 ? route.abort("connectionfailed") : route.fulfill({ json: sesion })));
    await app.goto("/sin-cuenta");
    await expect(app.getByTestId("pantalla-sin-cuenta")).toBeVisible({ timeout: 15_000 });
    expect(intentos).toBeGreaterThanOrEqual(2);
  });

  test("quien sí tiene cuenta no ve la pantalla neutra: va a la Bandeja", async ({ app }) => {
    await app.goto("/sin-cuenta");
    await expect(app).toHaveURL(/\/bandeja/);
  });
});

test.describe("Operador de la plataforma", () => {
  test.use({ rol: "operador" });
  test("sigue entrando al administrador y no ve la pantalla neutra", async ({ app }) => {
    await abrir(app, "/admin/empresas");
    await expect(app).toHaveURL(/\/admin\/empresas/);
    await expect(app.getByTestId("pantalla-sin-cuenta")).toHaveCount(0);
  });
  test("si abre la pantalla neutra, vuelve al administrador", async ({ app }) => {
    await app.goto("/sin-cuenta");
    await expect(app).toHaveURL(/\/admin\/empresas/);
  });
});
