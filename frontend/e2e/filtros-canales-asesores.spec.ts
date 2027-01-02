import type { Page, Request } from "@playwright/test";
import { abrir, expect, test } from "./fixtures";
import { panelDeFiltros, abrirCanales, abrirFiltros, elegirVista, filasDeSeccion, opcionDeFiltro, seccionDeFiltros } from "./ayudas-filtros";

/**
 * Filtros de canales (un selector desplegable arriba de todo, solo con más de un canal) y de asesores (círculos con su
 * foto, sin nombre), en la columna de filtros (o en el desplegable «Filtrando por»), con varios marcados a la vez. Dentro de cada sección pasa el chat que cumpla cualquiera de los marcados; las secciones se cruzan.
 * «Todas» suelta todo. Los canales se simulan para tener varios; lo que se comprueba es la dirección y lo que se pide al servidor.
 */
const canal = (id: string, type: string, name: string, displayIdentifier: string) => ({
  id,
  type,
  name,
  externalId: id,
  displayIdentifier,
  status: "CONNECTED",
  settings: {},
  lastMessageAt: null,
  hasCredentials: true,
  hasServiceWindow: true,
});
const CANALES = [canal("c-ventas", "WHATSAPP", "WhatsApp Ventas", "+57 300 111 2233"), canal("c-soporte", "WHATSAPP", "WhatsApp Soporte", "+57 300 444 5566"), canal("c-insta", "INSTAGRAM", "Instagram", "@redzilla")];

async function conCanales(page: Page) {
  await page.route(/\/api\/channels$/, (route) => (route.request().method() === "GET" ? route.fulfill({ json: CANALES }) : route.fallback()));
}
const asesores = (page: Page) => seccionDeFiltros(page, "Asesores");
const selectorDeCanales = (page: Page) => seccionDeFiltros(page, "Canales y números");
const pedidasALaLista = (page: Page) => {
  const urls: URL[] = [];
  page.on("request", (r: Request) => {
    const u = new URL(r.url());
    if (r.method() === "GET" && /\/api\/conversations$/.test(u.pathname)) urls.push(u);
  });
  return urls;
};

test.describe("Filtros: canales y asesores", () => {
  test("el selector lista los canales y los asesores son círculos que se marcan, y ya no hay botón «Filtrar» arriba", async ({ app }) => {
    await conCanales(app);
    await abrir(app, "/bandeja?vista=todas");
    const lista = await abrirCanales(app);
    await expect(lista.getByRole("button", { name: /WhatsApp Ventas/ })).toBeVisible();
    await expect(lista.getByRole("button", { name: /WhatsApp Soporte/ })).toBeVisible();
    await expect(lista.getByRole("button", { name: /Instagram/ })).toBeVisible();
    await expect(lista.getByRole("button", { name: /Todos los canales/ })).toBeVisible();
    await app.keyboard.press("Escape");
    // Los asesores: círculos sin nombre escrito, de a 6 por fila.
    const circulos = filasDeSeccion(app, "Asesores");
    await expect(circulos.first()).toBeVisible();
    await expect(circulos.first()).toHaveAttribute("aria-label", /./);
    await expect(circulos.first()).not.toContainText(/[A-Za-zÁ-ú]{3,}/);
    const cajas = await Promise.all((await circulos.all()).map((c) => c.boundingBox()));
    const primeraFila = cajas.filter((c) => Math.abs(c!.y - cajas[0]!.y) < 4);
    expect(primeraFila.length).toBe(Math.min(6, cajas.length));
    expect(cajas[0]!.width).toBeLessThanOrEqual(56);
    await expect(app.getByRole("button", { name: "Filtros", exact: true })).toHaveCount(0);
  });

  test("con un solo canal vinculado el selector no aparece", async ({ app }) => {
    await app.route(/\/api\/channels$/, (route) => (route.request().method() === "GET" ? route.fulfill({ json: [CANALES[0]] }) : route.fallback()));
    await abrir(app, "/bandeja?vista=todas");
    await abrirFiltros(app);
    await expect(selectorDeCanales(app)).toHaveCount(0);
    await expect(app.getByText("Canales y números", { exact: true })).toHaveCount(0);
  });

  test("el orden: canales, las vistas (Todas…Vencidas, Favoritos…), Asesores y Asignación", async ({ app }) => {
    await conCanales(app);
    await abrir(app, "/bandeja");
    await abrirFiltros(app);
    const y = async (l: import("@playwright/test").Locator) => (await l.boundingBox())!.y;
    const ys = [
      await y(selectorDeCanales(app)),
      // Dentro del panel: en el celular hay además unas fichas rápidas «Todas» arriba de la lista.
      await y(panelDeFiltros(app).getByRole("button", { name: /^Todas/ })),
      await y(app.getByRole("heading", { name: "Asesores" })),
      await y(app.getByRole("heading", { name: "Asignación" })),
    ];
    expect(ys).toEqual([...ys].sort((p, q) => p - q));
  });

  test("marcar dos canales los suma: la dirección y el servidor reciben los dos", async ({ app }) => {
    await conCanales(app);
    const pedidas = pedidasALaLista(app);
    await abrir(app, "/bandeja?vista=todas");
    await (await opcionDeFiltro(app, "Canales y números", /WhatsApp Ventas/)).click();
    await (await opcionDeFiltro(app, "Canales y números", /Instagram/)).click();
    await expect(app).toHaveURL(/canal=c-ventas%2Cc-insta/);
    await expect.poll(() => pedidas.some((u) => u.searchParams.get("channelId") === "c-ventas,c-insta")).toBe(true);
    const lista = await abrirCanales(app);
    await expect(lista.getByRole("button", { name: /WhatsApp Ventas/ })).toHaveAttribute("aria-pressed", "true");
    await expect(lista.getByRole("button", { name: /Soporte/ })).toHaveAttribute("aria-pressed", "false");
  });

  test("desmarcar uno deja el otro; desmarcar el último quita el filtro", async ({ app }) => {
    await conCanales(app);
    await abrir(app, "/bandeja?vista=todas&canal=c-ventas%2Cc-insta");
    await (await opcionDeFiltro(app, "Canales y números", /Instagram/)).click();
    await expect(app).toHaveURL(/canal=c-ventas(&|$)/);
    await (await opcionDeFiltro(app, "Canales y números", /WhatsApp Ventas/)).click();
    await expect(app).not.toHaveURL(/canal=/);
  });

  test("canales y asesores se combinan, y «Todas» quita los dos", async ({ app }) => {
    await conCanales(app);
    const pedidas = pedidasALaLista(app);
    await abrir(app, "/bandeja?vista=todas");
    await (await opcionDeFiltro(app, "Canales y números", /WhatsApp Soporte/)).click();
    await (await opcionDeFiltro(app, "Asesores", /./)).first().click();
    await expect(app).toHaveURL(/canal=c-soporte/);
    await expect(app).toHaveURL(/responsable=/);
    await expect.poll(() => pedidas.some((u) => u.searchParams.get("channelId") === "c-soporte" && !!u.searchParams.get("assigneeId"))).toBe(true);
    await elegirVista(app, /^Todas/);
    await expect(app).not.toHaveURL(/canal=|responsable=/);
  });

  test("marcar varias filas seguidas, sin pausa, no pierde ninguna", async ({ app }) => {
    await conCanales(app);
    await abrir(app, "/bandeja?vista=todas");
    const lista = await abrirCanales(app);
    // Tres canales (el selector sigue abierto) y un asesor, uno tras otro sin esperar a que la pantalla se repinte.
    await lista.getByRole("button", { name: /WhatsApp Ventas/ }).click();
    await lista.getByRole("button", { name: /WhatsApp Soporte/ }).click();
    await lista.getByRole("button", { name: /Instagram/ }).click();
    await app.keyboard.press("Escape");
    await filasDeSeccion(app, "Asesores").first().click();
    await expect(app).toHaveURL(/canal=c-ventas%2Cc-soporte%2Cc-insta/);
    await expect(app).toHaveURL(/responsable=/);
  });

  test("«Quitar» de una sección solo limpia esa sección", async ({ app }) => {
    await conCanales(app);
    await abrir(app, "/bandeja?vista=todas&canal=c-ventas%2Cc-soporte");
    await (await opcionDeFiltro(app, "Asesores", /./)).first().click();
    await expect(app).toHaveURL(/responsable=/);
    await asesores(app).getByRole("button", { name: "Quitar" }).click();
    await expect(app).not.toHaveURL(/responsable=/);
    await expect(app).toHaveURL(/canal=c-ventas/);
  });

  test("elegir «Todos los canales» en el selector quita el filtro de canales", async ({ app }) => {
    await conCanales(app);
    await abrir(app, "/bandeja?vista=todas&canal=c-ventas%2Cc-soporte");
    const lista = await abrirCanales(app);
    await lista.getByRole("button", { name: /Todos los canales/ }).click();
    await expect(app).not.toHaveURL(/canal=/);
  });

  test("un enlace con varios canales ya los deja marcados al abrir", async ({ app }) => {
    await conCanales(app);
    await abrir(app, "/bandeja?vista=todas&canal=c-soporte%2Cc-insta");
    const lista = await abrirCanales(app);
    await expect(lista.getByRole("button", { name: /Soporte/ })).toHaveAttribute("aria-pressed", "true");
    await expect(lista.getByRole("button", { name: /Instagram/ })).toHaveAttribute("aria-pressed", "true");
    await expect(lista.getByRole("button", { name: /WhatsApp Ventas/ })).toHaveAttribute("aria-pressed", "false");
    await expect(selectorDeCanales(app).getByRole("button", { name: /2 líneas/ })).toBeVisible();
  });
});

test.describe("Filtros con rol de asesor", () => {
  test.use({ rol: "asesor" });

  test("el asesor filtra por canal pero no ve la sección de asesores", async ({ app }) => {
    await conCanales(app);
    await abrir(app, "/bandeja");
    await abrirFiltros(app);
    await expect(selectorDeCanales(app)).toBeVisible();
    await expect(asesores(app)).toHaveCount(0);
  });
});

test.describe("Botón para elegir varios chats", () => {
  test("se entiende solo: «Seleccionar chat» marca ese chat y las casillas se ven grandes", async ({ app }) => {
    await abrir(app, "/bandeja?vista=todas");
    await expect(app.getByRole("button", { name: "Elegir varios chats" })).toHaveCount(0);
    await app.locator('a[href^="/bandeja/"]').first().click({ button: "right" });
    await app.getByRole("menuitem", { name: "Seleccionar chat" }).click();
    await expect(app.getByRole("checkbox").first()).toHaveAttribute("aria-checked", "true");
    const casilla = app.getByRole("checkbox").first();
    await expect(casilla).toBeVisible();
    // La casilla entra creciendo: se mide hasta que termina la animación.
    await expect.poll(async () => (await casilla.boundingBox())!.width).toBeGreaterThanOrEqual(24);
    await expect.poll(async () => (await casilla.boundingBox())!.height).toBeGreaterThanOrEqual(24);
    await app.getByRole("button", { name: "Cancelar selección" }).click();
    await expect(app.getByRole("checkbox")).toHaveCount(0);
  });

  test("una fila marcada se nota: fondo verde además de la casilla", async ({ app }) => {
    await abrir(app, "/bandeja?vista=todas");
    const fila = app.locator('a[href^="/bandeja/"]').first();
    await fila.click({ button: "right" });
    await app.getByRole("menuitem", { name: "Seleccionar chat" }).click();
    const casilla = fila.getByRole("checkbox");
    await expect(casilla).toHaveAttribute("aria-checked", "true");
    await fila.click();
    await expect(fila).not.toHaveClass(/bg-success/);
    await fila.click();
    await expect(casilla).toHaveAttribute("aria-checked", "true");
    await expect(fila).toHaveClass(/bg-success/);
  });
});
