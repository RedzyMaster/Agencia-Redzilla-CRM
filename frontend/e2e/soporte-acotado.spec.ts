import type { APIRequestContext, Locator, Page } from "@playwright/test";
import { abrir, desplazamientoHorizontal, expect, sesionDe, test } from "./fixtures";

/**
 * X5 · «Entrar» como sesión de soporte acotada: el operador que entra a la cuenta de un cliente ve siempre el aviso «estás en la cuenta
 * de…» con «Salir», queda en solo lectura, escribe solo tras pedir el permiso con su motivo, y todo queda anotado. Usa la API real.
 * Se prueba a 375 px y a 1366 px (y el resto de anchos del proyecto).
 */
const API = (process.env.E2E_API_URL ?? "http://localhost:4000/api").replace(/\/$/, "");
const esCelular = (p: Page) => (p.viewportSize()?.width ?? 0) < 768;
const token = () => JSON.parse(sesionDe("operador")).accessToken as string;
const altoFinal = (l: Locator) => expect.poll(async () => (await l.boundingBox())?.height ?? 0);
const llamar = (request: APIRequestContext, metodo: "GET" | "POST" | "PATCH", ruta: string, data?: unknown, cuentaId?: string) =>
  request.fetch(`${API}${ruta}`, { method: metodo, data, headers: { authorization: `Bearer ${token()}`, ...(cuentaId ? { "x-account-id": cuentaId } : {}) } });

/** Una empresa nueva y solo de esta prueba. */
async function crearEmpresa(request: APIRequestContext) {
  const sello = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
  const nombre = `X5 prueba ${sello}`;
  const agencias = (await (await llamar(request, "GET", "/admin/agencies")).json()) as { id: string }[];
  const creada = await llamar(request, "POST", "/admin/accounts", { agencyId: agencias[0]!.id, name: nombre, slug: `x5-${sello}`, ownerEmail: `x5-${sello}@prueba.test`, ownerName: "Dueña de prueba", ownerPassword: "Redzy2026!Prueba" });
  expect(creada.ok()).toBe(true);
  return { id: ((await creada.json()) as { account: { id: string } }).account.id, nombre };
}

/**
 * La sesión de las pruebas se abrió antes de crear la empresa: se le suma, como hace el servidor en cada renovación
 * (el operador ve todas las empresas como ajenas, `porOperador`).
 */
async function sumarALaSesion(app: Page, empresa: { id: string; nombre: string }) {
  const sesion = JSON.parse(sesionDe("operador")) as { user: { accounts: Record<string, unknown>[] } };
  const molde = sesion.user.accounts.find((a) => a.porOperador) ?? sesion.user.accounts[0]!;
  sesion.user.accounts.push({ ...molde, id: empresa.id, name: empresa.nombre, slug: `x5-${empresa.id}`, phone: null, porOperador: true });
  await app.route("**/api/auth/refresh", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(sesion) }));
}

/** Entra desde «Empresas» con su motivo, como lo hace el operador. */
async function entrar(app: Page, nombre: string) {
  await abrir(app, "/admin/empresas");
  const contenedor = esCelular(app) ? app.getByTestId("tarjeta-empresa").filter({ hasText: nombre }) : app.getByRole("row").filter({ hasText: nombre });
  await contenedor.getByRole("button", { name: "Entrar" }).click();
  const ventana = app.getByRole("dialog", { name: "Entrar a ver la empresa" });
  await expect(ventana).toContainText("en solo lectura");
  await ventana.getByLabel("Motivo").fill("Revisar la cuenta por soporte");
  await ventana.getByRole("button", { name: "Entrar" }).click();
  // Anotar la entrada, renovar la sesión y abrir la Bandeja: con la máquina cargada pasa de los 8 segundos de la espera normal.
  await expect(app).toHaveURL(/\/bandeja/, { timeout: 20_000 });
}

const franja = (app: Page) => app.getByTestId("aviso-de-soporte");
const acciones = async (request: APIRequestContext, cuentaId: string, accion: string) =>
  ((await (await llamar(request, "GET", `/admin/auditoria?cuentaId=${cuentaId}&accion=${accion}`)).json()) as { items: { motivo: string | null; etiqueta: string; detalle: string | null }[] }).items;

test.describe("Sesión de soporte acotada (X5)", () => {
  test.use({ rol: "operador" });

  test("al entrar, el aviso «estás en la cuenta de…» se ve en todas las pantallas, en solo lectura y sin desbordar", async ({ app, request }, info) => {
    const empresa = await crearEmpresa(request);
    await sumarALaSesion(app, empresa);
    await entrar(app, empresa.nombre);

    await expect(franja(app)).toBeVisible();
    await expect(franja(app)).toContainText(`Estás en la cuenta de «${empresa.nombre}»`);
    await expect(app.getByTestId("modo-de-soporte")).toHaveText("Solo lectura");
    const salir = franja(app).getByRole("button", { name: "Salir" });
    const permiso = franja(app).getByRole("button", { name: "Permiso para escribir" });
    await altoFinal(salir).toBeGreaterThanOrEqual(44);
    await altoFinal(permiso).toBeGreaterThanOrEqual(44);
    expect(await desplazamientoHorizontal(app)).toBe(0);
    // Los textos no se cortan: la franja crece hacia abajo, nunca hacia un lado.
    expect(await franja(app).evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    await app.screenshot({ path: `e2e/capturas/soporte/${info.project.name}-solo-lectura.png` });

    // Sigue ahí al cambiar de pantalla: no es de la Bandeja, es de la sesión.
    // Se navega con el menú, como una persona: recargar la página devuelve al operador a su propia cuenta (X1).
    for (const ruta of esCelular(app) ? ["/contactos"] : ["/contactos", "/pipeline"]) {
      await app.locator(`a[href="${ruta}"]:visible`).first().click();
      await expect(app).toHaveURL(new RegExp(ruta));
      await expect(franja(app)).toBeVisible();
      await expect(franja(app)).toContainText(empresa.nombre);
      expect(await desplazamientoHorizontal(app)).toBe(0);
    }
    // El aviso no empuja la barra inferior del celular fuera de la pantalla ni se monta sobre ella.
    if (esCelular(app)) {
      const barra = app.locator("nav").last();
      await expect(barra).toBeVisible();
      const [f, b] = [await franja(app).boundingBox(), await barra.boundingBox()];
      expect(f!.y + f!.height).toBeLessThanOrEqual(b!.y);
      expect(b!.y + b!.height).toBeLessThanOrEqual(app.viewportSize()!.height);
    }
    // El aviso va fijo: al desplazar el contenido sigue en su sitio.
    const antes = (await franja(app).boundingBox())!.y;
    await app.locator("main").first().evaluate((m) => m.scrollTo(0, 400));
    expect((await franja(app).boundingBox())!.y).toBe(antes);
  });

  test("sin permiso el servidor no deja escribir; con el permiso (motivo obligatorio) sí, y todo queda anotado", async ({ app, request }, info) => {
    const empresa = await crearEmpresa(request);
    await sumarALaSesion(app, empresa);
    await entrar(app, empresa.nombre);

    const rechazo = await llamar(request, "PATCH", "/account", { saleLabel: "Pedido" }, empresa.id);
    expect(rechazo.status()).toBe(403);
    expect(await rechazo.json()).toMatchObject({ code: "SOPORTE_SOLO_LECTURA" });

    await franja(app).getByRole("button", { name: "Permiso para escribir" }).click();
    const ventana = app.getByRole("dialog", { name: "Permiso para escribir" });
    await expect(ventana).toBeVisible();
    await expect(ventana).toContainText("30 minutos");
    const dar = ventana.getByRole("button", { name: "Dar permiso" });
    await expect(dar).toBeDisabled();
    if (esCelular(app)) {
      // En celular la ventana sube desde abajo y sus botones miden 44 px.
      const alto = app.viewportSize()?.height ?? 0;
      await expect.poll(async () => Math.abs(((await ventana.boundingBox())?.y ?? 0) + ((await ventana.boundingBox())?.height ?? 0) - alto)).toBeLessThanOrEqual(2);
      await altoFinal(dar).toBeGreaterThanOrEqual(44);
      await altoFinal(ventana.getByRole("button", { name: "Cancelar" })).toBeGreaterThanOrEqual(44);
    }
    await expect(ventana.getByLabel("Motivo")).toHaveAttribute("enterkeyhint", "done");
    await app.screenshot({ path: `e2e/capturas/soporte/${info.project.name}-pedir-permiso.png` });
    await ventana.getByLabel("Motivo").fill("abc");
    await expect(dar).toBeDisabled();
    await ventana.getByLabel("Motivo").fill("Corregir la etiqueta de venta");
    await dar.click();
    await expect(ventana).toBeHidden();

    await expect(app.getByTestId("modo-de-soporte")).toContainText("Puedes escribir hasta las");
    await expect(franja(app)).toHaveAttribute("data-modo", "escritura");
    await expect(franja(app).getByRole("button", { name: "Permiso para escribir" })).toBeHidden();
    await expect(franja(app).getByRole("button", { name: "Salir" })).toBeVisible();
    expect(await desplazamientoHorizontal(app)).toBe(0);
    await app.screenshot({ path: `e2e/capturas/soporte/${info.project.name}-con-permiso.png` });

    expect((await llamar(request, "PATCH", "/account", { saleLabel: "Pedido" }, empresa.id)).status()).toBe(200);
    expect((await acciones(request, empresa.id, "account.support_write"))[0]).toMatchObject({ etiqueta: "Escribió en la empresa (soporte)", detalle: "PATCH /api/account" });
    expect((await acciones(request, empresa.id, "account.write_granted"))[0]).toMatchObject({ motivo: "Corregir la etiqueta de venta", etiqueta: "Pidió permiso para escribir en la empresa" });
    expect(await acciones(request, empresa.id, "account.support_write")).toHaveLength(1);

    // Cuando el servidor dice que el permiso ya no vale (caducó), el aviso vuelve solo a «Solo lectura» y ofrece pedirlo otra vez.
    await app.route("**/api/admin/accounts/*/soporte", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ cuenta: { id: empresa.id, name: empresa.nombre }, vigente: true, venceEl: new Date(Date.now() + 3600_000).toISOString(), escribeHasta: null }) }));
    await app.evaluate(() => window.dispatchEvent(new Event("redzy:soporte-solo-lectura")));
    await expect(app.getByTestId("modo-de-soporte")).toHaveText("Solo lectura");
    await expect(franja(app).getByRole("button", { name: "Permiso para escribir" })).toBeVisible();
  });

  test("si la entrada caduca con la cuenta abierta, vuelve a «Empresas»: no se queda viendo datos del cliente sin aviso", async ({ app, request }) => {
    const empresa = await crearEmpresa(request);
    await sumarALaSesion(app, empresa);
    await entrar(app, empresa.nombre);
    await expect(franja(app)).toBeVisible();
    await app.route("**/api/admin/accounts/*/soporte", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ cuenta: { id: empresa.id, name: empresa.nombre }, vigente: false, venceEl: null, escribeHasta: null }) }));
    await app.evaluate(() => window.dispatchEvent(new Event("redzy:soporte-solo-lectura")));
    await expect(app).toHaveURL(/\/admin\/empresas/);
    await expect(franja(app)).toBeHidden();
  });

  test("cancelar la ventana del permiso no da permiso ni anota nada", async ({ app, request }) => {
    const empresa = await crearEmpresa(request);
    await sumarALaSesion(app, empresa);
    await entrar(app, empresa.nombre);
    await franja(app).getByRole("button", { name: "Permiso para escribir" }).click();
    const ventana = app.getByRole("dialog", { name: "Permiso para escribir" });
    await ventana.getByLabel("Motivo").fill("Un motivo que no se envía");
    await ventana.getByRole("button", { name: "Cancelar" }).click();
    await expect(ventana).toBeHidden();
    await expect(app.getByTestId("modo-de-soporte")).toHaveText("Solo lectura");
    expect(await acciones(request, empresa.id, "account.write_granted")).toEqual([]);
    expect((await llamar(request, "PATCH", "/account", { saleLabel: "Pedido" }, empresa.id)).status()).toBe(403);
  });

  test("«Salir» vuelve a «Empresas», quita el aviso, queda anotado y la entrada deja de valer", async ({ app, request }) => {
    const empresa = await crearEmpresa(request);
    await sumarALaSesion(app, empresa);
    await entrar(app, empresa.nombre);
    expect((await llamar(request, "GET", "/account", undefined, empresa.id)).status()).toBe(200);

    await franja(app).getByRole("button", { name: "Salir" }).click();
    await expect(app).toHaveURL(/\/admin\/empresas/);
    await expect(franja(app)).toBeHidden();
    expect((await acciones(request, empresa.id, "account.left"))[0]).toMatchObject({ etiqueta: "Salió de la empresa" });
    const cerrado = await llamar(request, "GET", "/account", undefined, empresa.id);
    expect(cerrado.status()).toBe(403);
    expect(await cerrado.json()).toMatchObject({ code: "ENTRADA_SIN_MOTIVO" });
  });

  test("dentro de un chat el aviso no tapa la barra de escribir", async ({ app }, info) => {
    await entrar(app, "Redzilla Demo");
    await app.locator('a[href^="/bandeja/"]').first().click();
    const caja = app.getByPlaceholder(/Escribe un mensaje|Nota visible/);
    await expect(caja).toBeVisible();
    await expect(franja(app)).toBeVisible();
    const [f, c] = [await franja(app).boundingBox(), await caja.boundingBox()];
    expect(f!.y + f!.height).toBeLessThanOrEqual(c!.y);
    expect(c!.y + c!.height).toBeLessThanOrEqual(app.viewportSize()!.height);
    expect(await desplazamientoHorizontal(app)).toBe(0);
    await app.screenshot({ path: `e2e/capturas/soporte/${info.project.name}-en-un-chat.png` });
    await franja(app).getByRole("button", { name: "Salir" }).click();
    await expect(app).toHaveURL(/\/admin\/empresas/);
  });

  test("el aviso sale aunque la sesión todavía no traiga esa empresa en su lista: el nombre lo da el servidor", async ({ app, request }) => {
    const empresa = await crearEmpresa(request);
    await entrar(app, empresa.nombre);
    await expect(franja(app)).toContainText(`Estás en la cuenta de «${empresa.nombre}»`);
    await expect(franja(app).getByRole("button", { name: "Salir" })).toBeVisible();
  });

  test("en su propia cuenta el operador no ve el aviso ni se pregunta por ninguna sesión de soporte", async ({ app, request }) => {
    // El operador de la semilla no tiene cuenta propia: se le da una (como miembro, sin `porOperador`) que queda activa al abrir.
    // La entrada anotada solo sirve para que el servidor de pruebas le conteste; la web la trata como cuenta suya.
    const empresa = await crearEmpresa(request);
    await llamar(request, "POST", `/admin/accounts/${empresa.id}/entrar`, { motivo: "Cuenta propia de la prueba" });
    const sesion = JSON.parse(sesionDe("operador")) as { user: { accounts: Record<string, unknown>[] } };
    sesion.user.accounts.unshift({ ...sesion.user.accounts[0]!, id: empresa.id, name: empresa.nombre, slug: `x5-${empresa.id}`, phone: null, porOperador: false });
    await app.route("**/api/auth/refresh", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(sesion) }));
    let consultas = 0;
    await app.route("**/api/admin/accounts/*/soporte", (route) => {
      consultas++;
      return route.continue();
    });
    await abrir(app, "/bandeja");
    await expect(app.locator("main").first()).toBeVisible();
    await app.waitForLoadState("networkidle");
    // Sigue en la Bandeja de esa cuenta: no lo devolvieron a «Empresas» como si fuera una entrada caducada.
    await expect(app).toHaveURL(/\/bandeja/);
    await expect(franja(app)).toHaveCount(0);
    expect(consultas).toBe(0);
  });
});
