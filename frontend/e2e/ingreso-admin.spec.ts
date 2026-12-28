/**
 * X3 · Ingreso y sesión propios del administrador (en admin.localhost, otro origen que la app de clientes).
 * Las barreras de la API se prueban con ADMIN_AUDIENCE_ENFORCED=true (E2E_ADMIN_ENFORCED=true); lo demás corre igual con el interruptor apagado.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, test as base, type APIRequestContext } from "@playwright/test";
import { decidirRuta, destinoSeguro, esHostAdmin, origenClientes } from "../src/lib/modo-admin";
import { sesionDe } from "./fixtures";
import { codigoDeLaAplicacion, ingresarOperador, porLaDireccionDelAdmin, reiniciarSegundoFactor } from "./segundo-factor";
import { USUARIOS } from "./usuarios";

/** X6 · `admin`: peticiones que llegan por la dirección del administrador, que es por donde entra un operador. */
const test = base.extend<{ admin: APIRequestContext }>({
  admin: async ({}, usar) => {
    const api = await porLaDireccionDelAdmin();
    await usar(api);
    await api.dispose();
  },
});

test.use({ storageState: { cookies: [], origins: [] } });

const CLAVE = process.env.E2E_PASSWORD ?? "Redzy2026!";
const PUERTO = new URL(process.env.E2E_BASE_URL ?? "http://localhost:3000").port;
const ADMIN = `http://admin.localhost:${PUERTO}`;
const CLIENTES = `http://localhost:${PUERTO}`;
const EXIGIDA = process.env.E2E_ADMIN_ENFORCED === "true";

const entrar = (api: APIRequestContext, ruta: string, correo: string) =>
  api.post(`${ruta}/login`, { data: { email: correo, password: CLAVE } });

test.describe("decisión por dirección", () => {
  test("solo admin.… es el administrador y cada dirección va a su ingreso", () => {
    expect(esHostAdmin("admin.redzy.app")).toBe(true);
    expect(esHostAdmin("admin.localhost:3331")).toBe(true);
    expect(esHostAdmin("app.redzy.app")).toBe(false);
    expect(esHostAdmin("localhost:3331")).toBe(false);
    expect(decidirRuta("admin.redzy.app", "/login")).toEqual({ tipo: "reescribir", a: "/ingreso-admin" });
    expect(decidirRuta("admin.redzy.app", "/registro")).toEqual({ tipo: "redirigir", a: "/login" });
    expect(decidirRuta("admin.redzy.app", "/invitacion/abc")).toEqual({ tipo: "redirigir", a: "/login" });
    expect(decidirRuta("app.redzy.app", "/login")).toEqual({ tipo: "pasar" });
    expect(decidirRuta("app.redzy.app", "/ingreso-admin")).toEqual({ tipo: "reescribir", a: "/no-existe" });
  });
});

test("el destino tras ingresar nunca sale del sitio", () => {
  const D = "/admin/empresas";
  expect(destinoSeguro("/admin/auditoria?x=1", D)).toBe("/admin/auditoria?x=1");
  for (const malo of ["//evil.com", "/\\evil.com", "/\t/evil.com", "/\n/evil.com", "/\r/evil.com", "https://evil.com", "evil.com", "", null, undefined]) {
    expect(destinoSeguro(malo, D)).toBe(D);
  }
});

test.describe("pantalla de ingreso del administrador", () => {
  test("es solo para operadores: sin crear cuenta ni Google ni Facebook", async ({ page }) => {
    await page.goto(`${ADMIN}/login`);
    await expect(page.getByRole("heading", { name: "Ingreso de operadores" })).toBeVisible();
    await expect(page.getByText("Administración de la plataforma")).toBeVisible();
    for (const prohibido of [/crear cuenta/i, /google/i, /facebook/i, /regístrate/i]) await expect(page.getByText(prohibido)).toHaveCount(0);
    await expect(page.getByRole("link", { name: /crear|registr/i })).toHaveCount(0);
  });

  test("nada se desplaza de lado y campos y botones miden al menos 44 px", async ({ page }) => {
    await page.goto(`${ADMIN}/login`);
    await expect(page.getByLabel("Correo")).toBeVisible();
    const { ancho, vista } = await page.evaluate(() => ({ ancho: document.documentElement.scrollWidth, vista: window.innerWidth }));
    expect(ancho).toBeLessThanOrEqual(vista);
    for (const control of [page.getByLabel("Correo"), page.getByLabel("Contraseña", { exact: true }), page.getByRole("button", { name: "Mostrar contraseña" }), page.getByRole("button", { name: "Ingresar" })]) {
      const caja = (await control.boundingBox())!;
      expect(caja.height).toBeGreaterThanOrEqual(44);
      expect(caja.width).toBeGreaterThanOrEqual(44);
    }
  });

  test("con el teclado abierto el botón principal sigue a la vista", async ({ page }) => {
    // El teclado del celular se lleva casi la mitad del alto: se prueba en un alto de 480 px, sin bajar la página.
    await page.setViewportSize({ width: page.viewportSize()!.width, height: 480 });
    await page.goto(`${ADMIN}/login`);
    await page.getByLabel("Contraseña", { exact: true }).focus();
    await expect(page.getByRole("button", { name: "Ingresar" })).toBeInViewport({ ratio: 1 });
  });

  test("cada campo abre el teclado que le toca", async ({ page }) => {
    await page.goto(`${ADMIN}/login`);
    await expect(page.getByLabel("Correo")).toHaveAttribute("inputmode", "email");
    await expect(page.getByLabel("Correo")).toHaveAttribute("type", "email");
    await expect(page.getByLabel("Contraseña", { exact: true })).toHaveAttribute("type", "password");
  });

  test("un cliente no puede ingresar aquí: recibe el mismo mensaje y no queda ninguna cookie", async ({ page, context }) => {
    await page.goto(`${ADMIN}/login`);
    await page.getByLabel("Correo").fill(USUARIOS.gerente);
    await page.getByLabel("Contraseña", { exact: true }).fill(CLAVE);
    await page.getByRole("button", { name: "Ingresar" }).click();
    await expect(page.locator("main p[role=alert]")).toContainText("Correo o contraseña incorrectos");
    await expect(page).toHaveURL(/\/login/);
    expect((await context.cookies()).filter((c) => c.name.startsWith("redzy_"))).toHaveLength(0);
  });

  test("el operador ingresa por su propio ingreso y queda con su propia cookie", async ({ page, context }) => {
    reiniciarSegundoFactor();
    await page.goto(`${ADMIN}/login`);
    await page.getByLabel("Correo").fill(USUARIOS.operador);
    await page.getByLabel("Contraseña", { exact: true }).fill(CLAVE);
    await page.getByRole("button", { name: "Ingresar" }).click();
    // X7 · Tras la contraseña viene el segundo factor (aquí, activándolo).
    const secreto = (await page.getByTestId("clave-manual").innerText()).replace(/\s/g, "");
    await page.getByRole("button", { name: "Ya la añadí" }).click();
    await page.getByLabel("Código de 6 cifras").fill(codigoDeLaAplicacion(secreto));
    await page.getByRole("button", { name: "Activar" }).click();
    await page.getByLabel("Ya los guardé").check();
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(page).toHaveURL(/\/admin\/empresas/, { timeout: 20_000 });
    const cookies = await context.cookies();
    expect(cookies.map((c) => c.name)).toContain("redzy_art");
    expect(cookies.map((c) => c.name)).not.toContain("redzy_rt");
    expect(cookies.find((c) => c.name === "redzy_art")).toMatchObject({ httpOnly: true, path: "/api/admin-auth" });
    // La sesión sobrevive a recargar (se renueva con su cookie).
    await page.reload();
    await expect(page).toHaveURL(/\/admin\/empresas/);
  });

  test("el ingreso del administrador no existe en la dirección de clientes", async ({ page }) => {
    const res = await page.goto(`${CLIENTES}/ingreso-admin`);
    expect(res?.status()).toBe(404);
  });
});

test.describe("las tres barreras de la API", () => {
  test("sin sesión: una ruta de operador responde 401", async ({ admin }) => {
    expect((await admin.get("/api/admin/accounts")).status()).toBe(401);
    expect((await admin.get("/api/admin-auth/me")).status()).toBe(401);
  });

  test("un cliente no entra por el ingreso de administrador ni usa rutas de operador", async ({ admin }) => {
    const intento = await entrar(admin, "/api/admin-auth", USUARIOS.gerente);
    expect(intento.status()).toBe(401);
    const { accessToken } = JSON.parse(sesionDe("gerente")) as { accessToken: string };
    expect((await admin.get("/api/admin/accounts", { headers: { authorization: `Bearer ${accessToken}` } })).status()).toBe(403);
    expect((await admin.get("/api/admin-auth/me", { headers: { authorization: `Bearer ${accessToken}` } })).status()).toBe(403);
  });

  test("el operador no abre la app de clientes con su sesión de administrador, ni la renueva allí", async ({ admin, request }) => {
    const { accessToken } = await ingresarOperador(admin);
    const auth = { authorization: `Bearer ${accessToken}` };
    expect((await admin.get("/api/admin/accounts", { headers: auth })).status()).toBe(200);
    expect((await admin.get("/api/admin-auth/me", { headers: auth })).status()).toBe(200);
    // La app de clientes (/auth/me) no admite el token de administrador, ni en su propia dirección ni en la del administrador
    // (X6 · con el interruptor encendido, allí esa ruta ni existe).
    expect((await request.get("/api/auth/me", { headers: auth })).status()).toBe(403);
    expect((await admin.get("/api/auth/me", { headers: auth })).status()).toBe(EXIGIDA ? 404 : 403);
    // Su llave (cookie redzy_art, solo en /api/admin-auth) no sirve para renovar la sesión de clientes.
    expect((await admin.post("/api/auth/refresh")).status()).toBe(EXIGIDA ? 404 : 401);
    expect((await request.post("/api/auth/refresh")).status()).toBe(401);
    expect((await admin.post("/api/admin-auth/refresh")).status()).toBe(200);
  });

  test("el operador con sesión de CLIENTE no abre rutas de operador cuando la audiencia se exige", async ({ admin, request }) => {
    test.skip(!EXIGIDA, "Necesita la API con ADMIN_AUDIENCE_ENFORCED=true");
    const { accessToken } = JSON.parse(sesionDe("operador")) as { accessToken: string };
    const auth = { authorization: `Bearer ${accessToken}` };
    // En la dirección del administrador su sesión de cliente no vale; en la de clientes esas rutas ni existen (X6).
    expect((await admin.get("/api/admin/accounts", { headers: auth })).status()).toBe(403);
    expect((await request.get("/api/admin/accounts", { headers: auth })).status()).toBe(404);
  });

  test("cerrar la sesión de administrador invalida su llave", async ({ admin }) => {
    await ingresarOperador(admin);
    expect((await admin.post("/api/admin-auth/logout")).status()).toBe(204);
    expect((await admin.post("/api/admin-auth/refresh")).status()).toBe(401);
  });
});

test("el mismo navegador tiene a la vez sesión de cliente y de administrador sin mezclarlas", async ({ page, context }) => {
  // Cliente (origen localhost) y administrador (origen admin.localhost) en el mismo contexto de navegador.
  const ingresar = (ruta: string, correo: string) =>
    page.evaluate(([r, c, k]) => fetch(r, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: c, password: k }) }).then((x) => x.status), [ruta, correo, CLAVE]);
  await page.goto(`${CLIENTES}/login`);
  expect(await ingresar("/api/auth/login", USUARIOS.gerente)).toBe(200);
  await page.goto(`${ADMIN}/login`);
  // X7 · La sesión de administrador sale del código: se activa por la API, que comparte las cookies del navegador.
  reiniciarSegundoFactor();
  const sesionDeAdmin = await page.evaluate(([c, k]) => fetch("/api/admin-auth/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: c, password: k }) }).then((x) => x.json()), [USUARIOS.operador, CLAVE]);
  expect(await page.evaluate(([d, c]) => fetch("/api/admin-auth/activar", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ desafio: d, codigo: c }) }).then((x) => x.status), [sesionDeAdmin.desafio, codigoDeLaAplicacion(sesionDeAdmin.secreto)])).toBe(200);
  const nombres = (await context.cookies()).map((c) => c.name);
  expect(nombres).toContain("redzy_rt");
  expect(nombres).toContain("redzy_art");

  await page.goto(`${CLIENTES}/`);
  await expect(page).toHaveURL(/\/(bandeja|inicio)/, { timeout: 20_000 });
  // La app termina su propia renovación antes de pedir otra a mano (dos a la vez se pisan: es el comportamiento de siempre).
  await page.waitForLoadState("networkidle");
  const clientes = await page.evaluate(() => fetch("/api/auth/refresh", { method: "POST" }).then((r) => r.json()));
  expect(clientes.user.email).toBe(USUARIOS.gerente);

  await page.goto(`${ADMIN}/admin/empresas`);
  await expect(page).toHaveURL(/admin\/empresas/, { timeout: 20_000 });
  await page.waitForLoadState("networkidle");
  const admin = await page.evaluate(() => fetch("/api/admin-auth/refresh", { method: "POST" }).then(async (r) => ({ estado: r.status, ...(await r.json()) })));
  expect(admin.estado).toBe(200);
  expect(admin.user.email).toBe(USUARIOS.operador);

  // Cerrar la sesión de administrador no toca la de clientes.
  await page.evaluate(() => fetch("/api/admin-auth/logout", { method: "POST" }));
  await page.goto(`${CLIENTES}/`);
  await expect(page).toHaveURL(/\/(bandeja|inicio)/, { timeout: 20_000 });
});

test("un enlace para un cliente creado desde admin. sale con la dirección de clientes", () => {
  expect(origenClientes("https://admin.redzy.ejemplo.test")).toBe("https://redzy.ejemplo.test");
  expect(origenClientes("http://admin.localhost:3000")).toBe("http://localhost:3000");
  expect(origenClientes("https://redzy.ejemplo.test")).toBe("https://redzy.ejemplo.test");
});

test("las pantallas que arman enlaces para clientes usan esa dirección", () => {
  for (const [archivo, ruta] of [
    ["features/admin-tenants/components/tenants-page.tsx", "/invitacion/"],
    ["features/settings/components/conectar-whatsapp.tsx", "/ajustes?tab=canales"],
  ]) {
    const codigo = readFileSync(resolve(process.cwd(), "src", archivo), "utf8");
    expect(codigo, archivo).toContain("`${origenClientes(window.location.origin)}" + ruta);
    expect(codigo, archivo).not.toContain("`${window.location.origin}");
  }
});
