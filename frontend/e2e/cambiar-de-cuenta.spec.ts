import { codigoDelCorreo } from "./correo";
import type { APIRequestContext, Page } from "@playwright/test";
import { abrir, desplazamientoHorizontal, expect, sesionDe, test, USUARIOS } from "./fixtures";

/**
 * J5 · Cambiar de cuenta para quien administra varias. El propietario de la demo entra a la segunda cuenta («Clínica Sonrisa») por una
 * invitación de verdad y se le retira al terminar, así las demás pruebas siguen viéndolo con una sola.
 * Se revisa en celular (375 px) y computador (1366 px).
 */
const PROPIA = "Redzilla Demo";
const OTRA = "Clínica Sonrisa";
const NOMBRE_LARGO = "Comercializadora de Productos Odontológicos del Suroccidente Colombiano S.A.S.";

const enCelular = (page: Page) => (page.viewportSize()?.width ?? 1280) < 768;

interface Cuenta {
  id: string;
  name: string;
  planVenceEl: string | null;
  [clave: string]: unknown;
}
interface Sesion {
  accessToken: string;
  user: { accounts: Cuenta[]; [clave: string]: unknown };
}

/** La sesión del propietario tal como está ahora en el servidor (la de la corrida se abrió antes de invitarlo). */
async function sesionDeDosCuentas(request: APIRequestContext): Promise<Sesion> {
  const sesion = JSON.parse(sesionDe("propietario")) as Sesion;
  const res = await request.get("/api/auth/me", { headers: { authorization: `Bearer ${sesion.accessToken}` } });
  expect(res.ok()).toBe(true);
  return { ...sesion, user: await res.json() };
}

const cabecerasDeLaOtra = () => {
  const dueno = JSON.parse(sesionDe("otraEmpresa")) as Sesion;
  return { authorization: `Bearer ${dueno.accessToken}`, "x-account-id": dueno.user.accounts[0]!.id };
};

test.describe("Cambiar de cuenta", () => {
  test.use({ rol: "propietario" });

  test.beforeAll(async ({ request }) => {
    const mias = (await sesionDeDosCuentas(request)).user.accounts;
    if (mias.some((c) => c.name === OTRA)) return;
    const invitado = await request.post("/api/members/invite", { headers: cabecerasDeLaOtra(), data: { email: USUARIOS.propietario, role: "ADMIN" } });
    expect(invitado.ok(), `invitar (HTTP ${invitado.status()})`).toBe(true);
    const token = ((await invitado.json()) as { inviteUrl: string }).inviteUrl.split("/").pop()!;
    const desde = Date.now();
    await request.post("/api/auth/invitations/codigo", { data: { token } });
    const aceptado = await request.post("/api/auth/invitations/accept", { data: { token, name: "Daniel", codigo: await codigoDelCorreo(USUARIOS.propietario, desde) } });
    expect(aceptado.ok(), `aceptar (HTTP ${aceptado.status()})`).toBe(true);
  });

  test.afterAll(async ({ request }) => {
    const { members } = (await (await request.get("/api/members", { headers: cabecerasDeLaOtra() })).json()) as { members: { id: string; email: string }[] };
    const mio = members.find((m) => m.email === USUARIOS.propietario);
    if (mio) await request.patch(`/api/members/${mio.id}`, { headers: cabecerasDeLaOtra(), data: { isActive: false } });
  });

  /** La web arranca con las dos cuentas; `parche` cambia la que se llame así (nombre largo, plan vencido…). */
  async function entrar(page: Page, request: APIRequestContext, ruta = "/contactos", parche: Record<string, Partial<Cuenta>> = {}) {
    const sesion = await sesionDeDosCuentas(request);
    sesion.user.accounts = sesion.user.accounts.map((c) => ({ ...c, ...parche[c.name] }));
    await page.route("**/api/auth/refresh", (route) => route.fulfill({ json: sesion }));
    const id = (nombre: string) => sesion.user.accounts.find((c) => c.name === (parche[nombre]?.name ?? nombre))!.id;
    // Se parte siempre de la propia, pase lo que pase con lo guardado en el navegador.
    await page.addInitScript((cuenta) => {
      if (!window.sessionStorage.getItem("e2e.cuenta")) window.localStorage.setItem("redzy.activeAccountId", cuenta);
      window.sessionStorage.setItem("e2e.cuenta", "1");
    }, id(PROPIA));
    await abrir(page, ruta);
    return { propia: id(PROPIA), otra: id(OTRA) };
  }

  /** Abre la lista de cuentas: en el celular dentro de «Más»; en el computador, el recuadro del menú lateral. */
  async function abrirCuentas(page: Page) {
    if (enCelular(page)) await page.getByRole("button", { name: "Más secciones y perfil" }).click();
    else {
      // En la Bandeja el menú lateral va contraído: el recuadro se llama «Cuenta: …».
      await page.locator("aside").getByRole("button", { name: new RegExp(`(${PROPIA}|${OTRA}|Comercializadora)`) }).first().click();
    }
    return page.getByRole("menu");
  }

  async function cambiarA(page: Page, nombre: string) {
    const menu = await abrirCuentas(page);
    await menu.getByRole("menuitem", { name: new RegExp(nombre) }).click();
  }

  /** El nombre de la cuenta en la que se está, donde se lee sin abrir nada. */
  // En computador la dice el menú lateral; en la Bandeja está encogido y el nombre queda en el botón de la cuenta.
  const cuentaALaVista = (page: Page) => (enCelular(page) ? page.getByTestId("encabezado-movil") : page.locator("aside").first());
  const estaEn = async (page: Page, nombre: string) => {
    if (enCelular(page)) await expect(cuentaALaVista(page)).toContainText(nombre);
    else await expect(page.locator("aside").first().getByRole("button", { name: new RegExp(nombre) }).first()).toBeVisible();
  };

  test("se cambia de cuenta, se ve en cuál se está y no quedan datos de la otra", async ({ app, request }) => {
    const { otra } = await entrar(app, request);
    await estaEn(app, PROPIA);
    await expect(app.getByText(/\+57 3/).filter({ visible: true }).first()).toBeVisible();

    const pedidas: string[] = [];
    app.on("request", (r) => {
      const cuenta = r.headers()["x-account-id"];
      if (cuenta) pedidas.push(cuenta);
    });
    await cambiarA(app, OTRA);
    await expect(app).toHaveURL(/\/bandeja$/);
    await estaEn(app, OTRA);
    // La Clínica no tiene chats en la demo: no puede verse ninguno de la primera.
    await app.waitForLoadState("networkidle");
    await expect(app.locator('a[href^="/bandeja/"]')).toHaveCount(0);
    expect(new Set(pedidas)).toEqual(new Set([otra]));
  });

  test("la lista marca la cuenta actual, mide 44 px y un nombre largo baja de línea sin desplazar de lado", async ({ app, request }) => {
    await entrar(app, request, "/contactos", { [PROPIA]: { name: NOMBRE_LARGO } });
    await expect(cuentaALaVista(app)).toBeVisible();
    const menu = await abrirCuentas(app);
    const actual = menu.locator('[aria-current="true"]');
    await expect(actual).toContainText("Comercializadora");
    for (const opcion of [actual, menu.getByRole("menuitem", { name: new RegExp(OTRA) })]) {
      const caja = (await opcion.boundingBox())!;
      expect(caja.height).toBeGreaterThanOrEqual(44);
      expect(caja.x).toBeGreaterThanOrEqual(0);
      expect(caja.x + caja.width).toBeLessThanOrEqual(app.viewportSize()!.width);
    }
    expect(await desplazamientoHorizontal(app)).toBe(0);
  });

  test("en el celular el nombre de la cuenta se ve también dentro de un chat", async ({ app, request }) => {
    await entrar(app, request, "/bandeja");
    test.skip(!enCelular(app), "solo celular");
    await app.locator('a[href^="/bandeja/"]').first().click();
    await expect(app.getByTestId("encabezado-movil")).toContainText(PROPIA);
  });

  test("con la cuenta bloqueada se puede salir hacia la otra", async ({ app, request }) => {
    await entrar(app, request, "/bandeja", { [PROPIA]: { plan: "Básico", planVenceEl: new Date(Date.now() - 3_600_000).toISOString() } });
    await expect(app.getByTestId("pantalla-bloqueada")).toBeVisible();
    await estaEn(app, PROPIA);
    await cambiarA(app, OTRA);
    await expect(app.getByTestId("pantalla-bloqueada")).toHaveCount(0);
    await estaEn(app, OTRA);
  });

  test("un aviso de la otra cuenta la abre", async ({ app, request }) => {
    const { otra } = await entrar(app, request, "/contactos");
    await app.goto(`/bandeja?cuenta=${otra}`);
    await estaEn(app, OTRA);
    await expect(app.getByText(`Estás en «${OTRA}»`)).toBeVisible();
    await expect(app).toHaveURL(/\/bandeja$/);
  });

  test("un aviso de una cuenta a la que ya no se tiene acceso lo dice claro", async ({ app, request }) => {
    await entrar(app, request, "/contactos");
    await app.goto("/bandeja/abc123?cuenta=no-existe");
    await expect(app.getByText("Ese aviso es de una cuenta a la que no tienes acceso")).toBeVisible();
    await expect(app).toHaveURL(/\/inicio$/);
    await estaEn(app, PROPIA);
  });

  test("un enlace a un chat de otra cuenta dice que no está en esta", async ({ app, request }) => {
    await entrar(app, request, "/bandeja");
    const chat = await app.locator('a[href^="/bandeja/"]').first().getAttribute("href");
    await cambiarA(app, OTRA);
    await estaEn(app, OTRA);
    await app.goto(chat!.split("?")[0]!);
    await expect(app.getByRole("heading", { name: `Este chat no está en «${OTRA}»` })).toBeVisible();
    await expect(app.getByRole("link", { name: "Volver a la bandeja" })).toBeVisible();
  });

  test("un enlace a un contacto de otra cuenta dice que no está en esta", async ({ app, request }) => {
    const { propia } = await entrar(app, request, "/contactos");
    const sesion = await sesionDeDosCuentas(request);
    const lista = await request.get("/api/contacts", { headers: { authorization: `Bearer ${sesion.accessToken}`, "x-account-id": propia } });
    const contacto = ((await lista.json()) as { items: { id: string }[] }).items[0]!.id;
    await cambiarA(app, OTRA);
    await estaEn(app, OTRA);
    await app.goto(`/contactos?c=${contacto}`);
    await expect(app.getByRole("heading", { name: `Este contacto no está en «${OTRA}»` })).toBeVisible();
  });

  test("lo que se le pidió a Redzy en una cuenta no aparece en la otra", async ({ app, request }) => {
    await app.route("**/api/redzy/pedir", (r) =>
      r.fulfill({ json: { reply: "Voy a etiquetar.", needsClarification: false, items: [{ title: "Etiquetar a Ana de la primera cuenta", count: 1, examples: [], warnings: [], blocked: null, href: null, approved: { kind: "x" } }] } }),
    );
    await entrar(app, request, "/contactos");
    const redzy = enCelular(app) ? app.getByTestId("redzy-en-barra") : app.getByRole("button", { name: "Redzy, tu asistente" }).first();
    const panel = app.getByRole("dialog", { name: "Redzy" });
    await redzy.click();
    await panel.getByRole("textbox", { name: "Tarea para Redzy" }).fill("Etiqueta a Ana");
    await panel.getByRole("button", { name: "Enviar a Redzy" }).click();
    await expect(panel.getByText("Etiquetar a Ana de la primera cuenta")).toBeVisible();
    await panel.getByRole("button", { name: "Cerrar" }).click();

    await cambiarA(app, OTRA);
    await estaEn(app, OTRA);
    await redzy.click();
    await expect(panel.getByRole("textbox", { name: "Tarea para Redzy" })).toBeVisible();
    await expect(panel.getByText("Etiquetar a Ana de la primera cuenta")).toHaveCount(0);
  });
});

test.describe("Con una sola cuenta", () => {
  test.use({ rol: "gerente" });

  test("no hay selector", async ({ app }) => {
    await abrir(app, "/contactos");
    if (enCelular(app)) {
      await app.getByRole("button", { name: "Más secciones y perfil" }).click();
      await expect(app.getByRole("menu")).toBeVisible();
      await expect(app.getByRole("menu").getByText("Cambiar de cuenta")).toHaveCount(0);
    } else {
      await expect(app.locator("aside").getByRole("button", { name: new RegExp(PROPIA) })).toHaveCount(0);
    }
  });
});
