/**
 * X6 · El administrador solo en su dirección. Con el interruptor encendido (API y web con ADMIN_AUDIENCE_ENFORCED=true; aquí,
 * E2E_ADMIN_ENFORCED=true) el administrador vive solo en admin.localhost: la dirección de clientes ni lo muestra ni lo atiende,
 * y la del administrador no atiende lo de clientes. Con el interruptor apagado todo sigue como antes.
 * Se revisa en celular (375 px) y en computador (1366 px).
 */
import { expect, request as nuevaPeticion, test, type Page } from "@playwright/test";
import { decidirRuta, interruptorEncendido, origenAdmin, origenDelTiempoReal } from "../src/lib/modo-admin";
import { sesionDe } from "./fixtures";
import { codigoDeLaAplicacion, ingresarOperador, porLaDireccionDelAdmin as porElAdmin, reiniciarSegundoFactor } from "./segundo-factor";
import { USUARIOS } from "./usuarios";

test.use({ storageState: { cookies: [], origins: [] } });

const CLAVE = process.env.E2E_PASSWORD ?? "Redzy2026!";
const BASE = process.env.E2E_BASE_URL ?? "http://localhost:3000";
const PUERTO = new URL(BASE).port;
const HOST_ADMIN = `admin.localhost:${PUERTO}`;
const ADMIN = `http://${HOST_ADMIN}`;
const CLIENTES = `http://localhost:${PUERTO}`;
const API = (process.env.E2E_API_URL ?? "http://localhost:4000/api").replace(/\/$/, "");
const EXIGIDA = process.env.E2E_ADMIN_ENFORCED === "true";
const CAPTURAS = "e2e/capturas/admin-direccion";

const sinDesbordar = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

/** El operador entra por la pantalla, como una persona: contraseña, activar el segundo factor y guardar sus códigos. */
async function ingresarPorPantalla(page: Page) {
  reiniciarSegundoFactor();
  await page.goto(`${ADMIN}/login`);
  await page.getByLabel("Correo").fill(USUARIOS.operador);
  await page.getByLabel("Contraseña", { exact: true }).fill(CLAVE);
  await page.getByRole("button", { name: "Ingresar" }).click();
  const secreto = (await page.getByTestId("clave-manual").innerText()).replace(/\s/g, "");
  await page.getByRole("button", { name: "Ya la añadí" }).click();
  await page.getByLabel("Código de 6 cifras").fill(codigoDeLaAplicacion(secreto));
  await page.getByRole("button", { name: "Activar" }).click();
  await page.getByLabel("Ya los guardé").check();
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL(/\/admin\/empresas/, { timeout: 30_000 });
  await expect(page.getByTestId("admin-shell")).toBeVisible({ timeout: 30_000 });
}

test.describe("decisión por dirección", () => {
  test("apagado, cada dirección decide como antes", () => {
    for (const exclusivo of [false, undefined]) {
      expect(decidirRuta("app.redzy.app", "/admin/empresas", exclusivo)).toEqual({ tipo: "pasar" });
      expect(decidirRuta("admin.redzy.app", "/", exclusivo)).toEqual({ tipo: "pasar" });
      expect(decidirRuta("admin.redzy.app", "/login", exclusivo)).toEqual({ tipo: "reescribir", a: "/ingreso-admin" });
      expect(decidirRuta("app.redzy.app", "/ingreso-admin", exclusivo)).toEqual({ tipo: "reescribir", a: "/no-existe" });
    }
  });

  test("encendido, la dirección de clientes no tiene administrador", () => {
    for (const ruta of ["/admin", "/admin/", "/admin/empresas", "/admin/operadores", "/admin/lo/que/sea"]) expect(decidirRuta("app.redzy.app", ruta, true), ruta).toEqual({ tipo: "reescribir", a: "/no-existe" });
    for (const ruta of ["/", "/login", "/bandeja", "/administrar", "/admin-otra-cosa", "/registro"]) expect(decidirRuta("app.redzy.app", ruta, true), ruta).toEqual({ tipo: "pasar" });
    expect(decidirRuta("app.redzy.app", "/ingreso-admin", true)).toEqual({ tipo: "reescribir", a: "/no-existe" });
  });

  test("encendido, la portada de la dirección del administrador lleva al administrador y lo demás sigue igual", () => {
    expect(decidirRuta("admin.redzy.app", "/", true)).toEqual({ tipo: "redirigir", a: "/admin/empresas" });
    expect(decidirRuta("admin.redzy.app", "/admin/empresas", true)).toEqual({ tipo: "pasar" });
    expect(decidirRuta("admin.redzy.app", "/login", true)).toEqual({ tipo: "reescribir", a: "/ingreso-admin" });
    expect(decidirRuta("admin.redzy.app", "/registro", true)).toEqual({ tipo: "redirigir", a: "/login" });
    // Las pantallas de una cuenta siguen ahí: las usa la sesión de soporte.
    expect(decidirRuta("admin.redzy.app", "/bandeja", true)).toEqual({ tipo: "pasar" });
  });

  test("el tiempo real del administrador se conecta a su propia dirección", () => {
    expect(origenAdmin("https://redzy.ejemplo.test")).toBe("https://admin.redzy.ejemplo.test");
    expect(origenAdmin("http://localhost:4000")).toBe("http://admin.localhost:4000");
    expect(origenAdmin("https://admin.redzy.ejemplo.test")).toBe("https://admin.redzy.ejemplo.test");
    // Solo la página del administrador cambia de dirección; la de clientes sigue donde estaba.
    expect(origenDelTiempoReal("https://redzy.ejemplo.test", "admin.redzy.ejemplo.test")).toBe("https://admin.redzy.ejemplo.test");
    expect(origenDelTiempoReal("http://localhost:4000", "ADMIN.localhost")).toBe("http://admin.localhost:4000");
    for (const nombre of ["redzy.ejemplo.test", "localhost", "administrador.redzy.test", "app.admin.redzy.test", ""]) expect(origenDelTiempoReal("https://redzy.ejemplo.test", nombre), nombre).toBe("https://redzy.ejemplo.test");
  });
});

test("solo el texto «true» enciende el interruptor en la web, igual que en la API", () => {
  expect(interruptorEncendido("true")).toBe(true);
  // «false» es el valor por defecto del despliegue: con él la web tiene que quedar apagada, como la API.
  for (const apagado of ["false", "", undefined, "TRUE", "1", "si", " true"]) expect(interruptorEncendido(apagado), String(apagado)).toBe(false);
});

test.describe("lista de sitios permitidos (CSP) por dirección", () => {
  const conexiones = async (admin: boolean, host: string) => {
    const api = admin ? await porElAdmin() : await nuevaPeticion.newContext({ baseURL: CLIENTES, extraHTTPHeaders: { host } });
    const csp = (await api.get("/login")).headers()["content-security-policy"] ?? "";
    await api.dispose();
    return (csp.split(";").find((d) => d.trim().startsWith("connect-src")) ?? "").trim().split(/\s+/);
  };
  // En estas pruebas el tiempo real vive donde la API (NEXT_PUBLIC_SOCKET_URL apunta a ella).
  const tiempoReal = new URL(API).origin;
  const delAdmin = origenAdmin(tiempoReal);

  test("las páginas de clientes pueden conectar su tiempo real a la dirección de clientes y a ninguna del administrador", async () => {
    const permitidos = await conexiones(false, `localhost:${PUERTO}`);
    expect(permitidos).toContain(tiempoReal);
    expect(permitidos).toContain(tiempoReal.replace(/^http/, "ws"));
    expect(permitidos.filter((o) => o.includes("admin."))).toEqual([]);
  });

  test("las del administrador, solo a la suya", async () => {
    const permitidos = await conexiones(true, HOST_ADMIN);
    expect(permitidos).toContain(delAdmin);
    expect(permitidos).toContain(delAdmin.replace(/^http/, "ws"));
    expect(permitidos).not.toContain(tiempoReal);
    expect(permitidos).not.toContain(tiempoReal.replace(/^http/, "ws"));
  });

  test("un nombre parecido (administrador.…) no recibe los permisos del administrador", async () => {
    const permitidos = await conexiones(false, `administrador.localhost:${PUERTO}`);
    expect(permitidos).toContain(tiempoReal);
    expect(permitidos.filter((o) => o.includes("admin."))).toEqual([]);
  });
});

test.describe("página «no existe»", () => {
  test("una dirección que no existe responde 404 con una página en español, sin desbordar y con un botón de 44 px", async ({ page }, info) => {
    const res = await page.goto(`${CLIENTES}/una-pagina-que-no-existe`);
    expect(res?.status()).toBe(404);
    await expect(page.getByRole("heading", { name: "Esta página no existe", level: 1 })).toBeVisible();
    await expect(page.getByText(/could not be found/i)).toHaveCount(0);
    const inicio = page.getByRole("link", { name: "Ir al inicio" });
    await expect(inicio).toHaveAttribute("href", "/");
    const caja = (await inicio.boundingBox())!;
    expect(caja.height).toBeGreaterThanOrEqual(44);
    await sinDesbordar(page);
    await page.screenshot({ path: `${CAPTURAS}/${info.project.name}-no-existe.png` });
  });
});

test.describe("quien no tiene a dónde entrar", () => {
  test("al cambiar su contraseña llega a la pantalla neutra, nunca a «no existe»", async ({ page }) => {
    // La sesión que recibe un operador sin cuenta propia (con el interruptor encendido su sesión de clientes no lleva poderes)
    // o cualquier persona sin una membresía activa: sin cuentas, sin agencias y sin ser del equipo.
    const sesion = JSON.parse(sesionDe("gerente")) as { user: Record<string, unknown> };
    const sinNada = JSON.stringify({ ...sesion, user: { ...sesion.user, isPlatformAdmin: false, accounts: [], agencies: [] } });
    for (const ruta of ["**/api/auth/password/reset", "**/api/auth/refresh"]) await page.route(ruta, (r) => r.fulfill({ status: 200, contentType: "application/json", body: sinNada }));
    await page.goto(`${CLIENTES}/clave/nueva#una-llave-de-prueba`);
    await page.getByLabel("Contraseña nueva").fill("Una-clave-larga-2026");
    await page.getByRole("button", { name: "Guardar y entrar" }).click();
    await expect(page.getByTestId("pantalla-sin-cuenta")).toBeVisible({ timeout: 20_000 });
    await expect(page).toHaveURL(/\/sin-cuenta$/);
    await expect(page.getByRole("heading", { name: "Esta página no existe" })).toHaveCount(0);
    await sinDesbordar(page);
  });
});

test.describe("con el interruptor encendido", () => {
  test.skip(!EXIGIDA, "Necesita la API y la web con ADMIN_AUDIENCE_ENFORCED=true (E2E_ADMIN_ENFORCED=true)");

  test("la dirección de clientes ya no muestra el administrador: responde «no existe»", async ({ page }, info) => {
    for (const ruta of ["/admin", "/admin/empresas", "/admin/operadores", "/ingreso-admin"]) {
      const res = await page.goto(`${CLIENTES}${ruta}`);
      expect(res?.status(), ruta).toBe(404);
      await expect(page.getByRole("heading", { name: "Esta página no existe", level: 1 })).toBeVisible();
      await expect(page.getByTestId("admin-shell")).toHaveCount(0);
      // No da pistas: ni nombra al administrador ni su dirección.
      await expect(page.getByText(/administra|operador|admin\./i)).toHaveCount(0);
    }
    await sinDesbordar(page);
    await page.screenshot({ path: `${CAPTURAS}/${info.project.name}-clientes-admin-no-existe.png` });
  });

  test("tampoco se lo muestra a un operador que entró por la app de clientes", async ({ page }) => {
    await page.route("**/api/auth/refresh", (route) => route.fulfill({ status: 200, contentType: "application/json", body: sesionDe("operador") }));
    const res = await page.goto(`${CLIENTES}/admin/empresas`);
    expect(res?.status()).toBe(404);
    await expect(page.getByRole("heading", { name: "Esta página no existe", level: 1 })).toBeVisible();
    await expect(page.getByTestId("admin-shell")).toHaveCount(0);
  });

  test("la dirección de clientes no atiende el ingreso ni las rutas del administrador", async ({ request }) => {
    const ingreso = await request.post("/api/admin-auth/login", { data: { email: USUARIOS.operador, password: CLAVE } });
    expect(ingreso.status()).toBe(404);
    expect(await ingreso.json()).toEqual({ statusCode: 404, message: "No existe", error: "Not Found" });
    expect(ingreso.headers()["set-cookie"]).toBeUndefined();
    for (const [metodo, ruta] of [["POST", "/api/admin-auth/refresh"], ["POST", "/api/admin-auth/logout"], ["GET", "/api/admin-auth/me"], ["GET", "/api/admin/accounts"], ["GET", "/API/Admin/accounts"]] as const) {
      expect((await request.fetch(ruta, { method: metodo })).status(), ruta).toBe(404);
    }
    // Lo de clientes sigue en su sitio.
    expect((await request.post("/api/auth/login", { data: { email: USUARIOS.gerente, password: CLAVE } })).status()).toBe(200);
  });

  test("la dirección del administrador no atiende lo de clientes", async () => {
    const admin = await porElAdmin();
    for (const [metodo, ruta] of [
      ["POST", "/api/auth/login"],
      ["POST", "/api/auth/refresh"],
      ["POST", "/api/auth/register"],
      ["GET", "/api/auth/google/start"],
      ["GET", "/api/webhooks/whatsapp"],
      ["POST", "/api/webhooks/bold"],
      ["GET", "/api/v1/docs"],
      ["GET", "/api/v1/people"],
    ] as const) {
      const res = await admin.fetch(ruta, { method: metodo, data: metodo === "POST" ? { email: USUARIOS.gerente, password: CLAVE } : undefined, maxRedirects: 0 });
      expect(res.status(), ruta).toBe(404);
    }
    // La comprobación de salud y el ingreso propio sí responden.
    expect((await admin.get("/api/health")).status()).toBe(200);
    expect((await admin.post("/api/admin-auth/login", { data: { email: USUARIOS.gerente, password: CLAVE } })).status()).toBe(401);
    await admin.dispose();
  });

  test("cada sesión en su dirección: la del administrador no vale en clientes ni la de clientes en el administrador", async ({ request }) => {
    const admin = await porElAdmin();
    const deAdmin = { authorization: `Bearer ${(await ingresarOperador(admin)).accessToken}` };
    const gerente = JSON.parse(sesionDe("gerente")) as { accessToken: string; user: { accounts: { id: string }[] } };
    const deCliente = { authorization: `Bearer ${gerente.accessToken}`, "x-account-id": gerente.user.accounts[0]!.id };

    // La sesión del administrador vale en su dirección…
    expect((await admin.get("/api/admin-auth/me", { headers: deAdmin })).status()).toBe(200);
    expect((await admin.get("/api/admin/accounts", { headers: deAdmin })).status()).toBe(200);
    // …y en la de clientes no abre ni una ruta de cuenta (por ahí entraría la sesión de soporte).
    const fuera = await request.get("/api/conversations", { headers: { ...deAdmin, "x-account-id": deCliente["x-account-id"] } });
    expect(fuera.status()).toBe(403);
    expect(((await fuera.json()) as { message: string }).message).toBe("La sesión del administrador solo vale en su dirección");

    // La sesión de un cliente vale en la dirección de clientes y no en la del administrador.
    expect((await request.get("/api/conversations", { headers: deCliente })).status()).toBe(200);
    const dentro = await admin.get("/api/conversations", { headers: deCliente });
    expect(dentro.status()).toBe(403);
    expect(((await dentro.json()) as { message: string }).message).toBe("Esta dirección es solo del administrador de la plataforma");
    await admin.dispose();
  });

  test("la portada de la dirección del administrador lleva a su ingreso", async ({ page }, info) => {
    await page.goto(`${ADMIN}/`);
    // Sigue en la dirección del administrador: no salta a la de clientes.
    await expect(page).toHaveURL(`${ADMIN}/login?next=%2Fadmin%2Fempresas`, { timeout: 20_000 });
    await expect(page.getByRole("heading", { name: "Ingreso de operadores" })).toBeVisible();
    await sinDesbordar(page);
    await page.screenshot({ path: `${CAPTURAS}/${info.project.name}-admin-ingreso.png` });
  });

  test("el operador entra por su dirección, desde el celular también, y su cookie queda solo ahí", async ({ page, context }, info) => {
    test.setTimeout(90_000);
    await ingresarPorPantalla(page);
    await expect(page.getByRole("heading", { name: "Empresas", level: 1 })).toBeVisible();
    await sinDesbordar(page);
    await page.screenshot({ path: `${CAPTURAS}/${info.project.name}-admin-dentro.png` });

    // El navegador solo la manda a la ruta de la sesión del administrador, y solo en su dirección.
    const RUTA = "/api/admin-auth/refresh";
    const deAdmin = await context.cookies(`${ADMIN}${RUTA}`);
    expect(deAdmin.find((c) => c.name === "redzy_art")).toMatchObject({ domain: "admin.localhost", path: "/api/admin-auth", httpOnly: true, sameSite: "Strict" });
    expect(deAdmin.map((c) => c.name)).not.toContain("redzy_rt");
    // En la dirección de clientes no queda nada del administrador: existe una sola, la de admin.localhost.
    expect((await context.cookies(`${CLIENTES}${RUTA}`)).map((c) => c.name)).not.toContain("redzy_art");
    expect((await context.cookies()).filter((c) => c.name === "redzy_art").map((c) => c.domain)).toEqual(["admin.localhost"]);
    // La sesión sobrevive a recargar: se renueva con su cookie, en su dirección.
    await page.reload();
    await expect(page.getByTestId("admin-shell")).toBeVisible({ timeout: 30_000 });
    // Y con esa sesión abierta, la dirección de clientes sigue sin mostrar el administrador.
    const res = await page.goto(`${CLIENTES}/admin/empresas`);
    expect(res?.status()).toBe(404);
  });

  test("la sesión de soporte funciona desde la dirección del administrador, con el tiempo real en esa misma dirección", async ({ page }, info) => {
    test.setTimeout(120_000);
    const sockets: { url: string; cerrado: () => boolean }[] = [];
    page.on("websocket", (ws) => sockets.push({ url: ws.url(), cerrado: () => ws.isClosed() }));
    await ingresarPorPantalla(page);
    await page.getByRole("button", { name: "Entrar" }).first().click();
    const ventana = page.getByRole("dialog", { name: "Entrar a ver la empresa" });
    await ventana.getByLabel("Motivo").fill("Probar la sesión de soporte desde su dirección");
    await ventana.getByRole("button", { name: "Entrar" }).click();
    await expect(page).toHaveURL(new RegExp(`^${ADMIN}/bandeja`), { timeout: 30_000 });
    await expect(page.getByTestId("aviso-de-soporte")).toContainText("Estás en la cuenta de");
    await expect(page.getByTestId("modo-de-soporte")).toHaveText("Solo lectura");

    const delTiempoReal = () => sockets.filter((s) => s.url.includes("/socket.io"));
    await expect.poll(() => delTiempoReal().length, { timeout: 20_000 }).toBeGreaterThan(0);
    // Se le da un momento: un socket rechazado se corta enseguida.
    await page.waitForTimeout(2_000);
    for (const s of delTiempoReal()) expect(new URL(s.url).hostname, s.url).toBe("admin.localhost");
    expect(delTiempoReal().some((s) => !s.cerrado())).toBe(true);
    await sinDesbordar(page);
    await page.screenshot({ path: `${CAPTURAS}/${info.project.name}-admin-soporte.png` });
  });

  test("en la dirección del administrador la API no da permisos de CORS; en la de clientes, los de siempre", async ({ request }) => {
    const pedir = (host: string, origen: string) => request.get(`${API}/health`, { headers: { "x-forwarded-host": host, origin: origen } });
    for (const origen of [CLIENTES, ADMIN, "https://otro.test"]) {
      const res = await pedir(HOST_ADMIN, origen);
      expect(res.status()).toBe(200);
      expect(res.headers()["access-control-allow-origin"], origen).toBeUndefined();
      expect(res.headers()["access-control-allow-credentials"], origen).toBeUndefined();
    }
    const deClientes = await pedir(`localhost:${PUERTO}`, CLIENTES);
    expect(deClientes.headers()["access-control-allow-origin"]).toBe(CLIENTES);
    expect(deClientes.headers()["access-control-allow-credentials"]).toBe("true");
    // El tiempo real tampoco: su consulta inicial por HTTP no lleva permisos en la dirección del administrador.
    const raiz = API.replace(/\/api$/, "");
    const socket = await request.get(`${raiz}/socket.io/?EIO=4&transport=polling`, { headers: { "x-forwarded-host": HOST_ADMIN, origin: CLIENTES } });
    expect(socket.headers()["access-control-allow-origin"]).toBeUndefined();
    // En la dirección de clientes el tiempo real sigue dando los de siempre.
    const socketDeClientes = await request.get(`${raiz}/socket.io/?EIO=4&transport=polling`, { headers: { "x-forwarded-host": `localhost:${PUERTO}`, origin: CLIENTES } });
    expect(socketDeClientes.headers()["access-control-allow-origin"]).toBe(CLIENTES);
    expect(socketDeClientes.headers()["access-control-allow-credentials"]).toBe("true");
  });
});

test.describe("con el interruptor apagado (vuelta atrás)", () => {
  test.skip(EXIGIDA, "Es la comprobación de la vuelta atrás: API y web sin ADMIN_AUDIENCE_ENFORCED");

  test("la dirección de clientes sigue atendiendo como antes", async ({ page, request }) => {
    // El ingreso del administrador responde (rechaza a quien no es operador, pero existe).
    expect((await request.post("/api/admin-auth/login", { data: { email: USUARIOS.gerente, password: CLAVE } })).status()).toBe(401);
    expect((await request.get("/api/admin/accounts")).status()).toBe(401);
    const res = await page.goto(`${CLIENTES}/admin/empresas`);
    expect(res?.status()).toBe(200);
  });

  test("la dirección del administrador sigue atendiendo lo de clientes y su portada no cambia", async () => {
    const admin = await porElAdmin();
    expect((await admin.post("/api/auth/login", { data: { email: USUARIOS.gerente, password: CLAVE } })).status()).toBe(200);
    expect((await admin.get("/", { maxRedirects: 0 })).status()).toBe(200);
    await admin.dispose();
  });
});
