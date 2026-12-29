/**
 * A1 · El Resumen del plan Básico: qué atender hoy, en celular y en computador. Las cifras reales las prueba
 * backend/test/resumen.e2e-spec.ts; aquí la respuesta va puesta para ver cada estado.
 */
import type { Page } from "@playwright/test";
import { abrir, desplazamientoHorizontal, expect, sesionDe, test, type Rol } from "./fixtures";

const enHoras = (h: number) => new Date(Date.now() + h * 3_600_000 + 60_000).toISOString();

const lleno = () => ({
  porResponder: {
    chats: [
      { conversationId: "c1", name: "Zora Pérez", preview: "¿Cuánto vale el grande?", closesAt: enHoras(2), urgent: true },
      { conversationId: "c2", name: "Cristian con un nombre larguísimo que no cabe en una sola línea", preview: null, closesAt: enHoras(21), urgent: false },
    ],
    waiting: 3,
    closingSoon: 1,
    closed: 1,
  },
  compradores: [{ conversationId: "c1", name: "Zora Pérez", tag: "Pide precio" }],
  cifras: { escribieron: { value: 48, change: 33 }, esperando: 3, respuesta: { minutes: 12, previous: 16 }, contactosNuevos: { value: 13, change: -10 } },
  horas: [[0, 0, 0, 0], [0, 0, 1, 0], [0, 0, 0, 0], [1, 0, 9, 0], [0, 0, 3, 0], [0, 0, 0, 0], [0, 0, 0, 0]],
  equipo: { personas: [{ userId: "u1", name: "Edwin", waiting: 2 }, { userId: "u2", name: "Laura", waiting: 0 }], sinAsignar: 1 },
});

const vacio = () => ({
  porResponder: { chats: [], waiting: 0, closingSoon: 0, closed: 0 },
  compradores: [],
  cifras: { escribieron: { value: 0, change: 0 }, esperando: 0, respuesta: { minutes: null, previous: null }, contactosNuevos: { value: 0, change: 0 } },
  horas: Array.from({ length: 7 }, () => [0, 0, 0, 0]),
  equipo: { personas: [], sinAsignar: 0 },
});

async function preparar(page: Page, respuesta: () => object, rol: Rol = "propietario") {
  const sesion = JSON.parse(sesionDe(rol)) as { user: { accounts: object[] } };
  sesion.user.accounts = sesion.user.accounts.map((c) => ({ ...c, plan: "Básico", basico: true }));
  await page.route("**/api/auth/refresh", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(sesion) }));
  await page.route("**/api/analytics/resumen", (route) => route.fulfill({ json: respuesta() }));
}

const enCelular = (page: Page) => (page.viewportSize()?.width ?? 1280) < 768;

test.describe("dueño", () => {
  test.use({ rol: "propietario" });

  test("con clientes esperando: lo urgente arriba, su chat a un toque y las cifras", async ({ app }, info) => {
    await preparar(app, lleno);
    await abrir(app, "/inicio");
    const saludo = app.getByTestId("saludo");
    await expect(saludo.getByRole("heading", { level: 1 })).toHaveText("2 clientes te esperan. 1 se cierra en menos de 4 horas.");
    await expect(saludo.getByRole("link", { name: "Responder a Zora" })).toHaveAttribute("href", "/bandeja/c1");
    const lista = app.getByTestId("por-responder");
    await expect(lista.getByText("quedan 2 h")).toBeVisible();
    await expect(lista.getByText("Te envió un archivo")).toBeVisible();
    await expect(lista.getByText("1 ya pasó las 24 h: solo plantilla")).toBeVisible();
    await expect(app.getByTestId("quieren-comprar").getByText("Pide precio")).toBeVisible();
    const cifras = app.getByTestId("cifras-resumen");
    for (const texto of ["48", "33 % más que antes", "12 min", "4 min más rápido", "10 % menos que antes"]) await expect(cifras.getByText(texto, { exact: true })).toBeVisible();
    await expect(app.getByTestId("horas").getByText("jueves en la tarde")).toBeVisible();
    await expect(app.getByTestId("equipo-ahora").getByText("Sin asignar")).toBeVisible();
    await expect(app.getByTestId("equipo-ahora").getByText("al día")).toBeVisible();
    expect(await desplazamientoHorizontal(app)).toBeLessThanOrEqual(0);
    await app.screenshot({ path: `e2e/capturas/a1-resumen/${info.project.name}-lleno.png`, fullPage: true });
  });

  test("en celular la primera vista tiene el saludo, el primer pendiente y un solo Redzy", async ({ app }) => {
    test.skip(!enCelular(app), "solo celular");
    await preparar(app, lleno);
    await abrir(app, "/inicio");
    const alto = app.viewportSize()!.height;
    const primero = app.getByTestId("por-responder").getByRole("link").first();
    await expect(primero).toBeVisible();
    const caja = (await primero.boundingBox())!;
    expect(caja.y + caja.height).toBeLessThanOrEqual(alto);
    const redzys = app.locator("main img[data-testid^='redzy-']").filter({ visible: true });
    const arriba = await redzys.evaluateAll((els, h) => els.filter((e) => e.getBoundingClientRect().top < h).length, alto);
    expect(arriba).toBe(1);
  });

  test("sin nada: cada bloque dice qué pasa o no se muestra", async ({ app }, info) => {
    await preparar(app, vacio);
    await abrir(app, "/inicio");
    await expect(app.getByTestId("saludo").getByRole("heading", { level: 1 })).toHaveText("Nadie está esperando respuesta.");
    await expect(app.getByTestId("saludo").getByRole("link", { name: "Ir a la bandeja" })).toBeVisible();
    await expect(app.getByTestId("por-responder").getByText("Todo al día", { exact: false })).toBeVisible();
    await expect(app.getByTestId("quieren-comprar")).toHaveCount(0);
    await expect(app.getByTestId("horas").getByText("Cuando te escriban tus clientes", { exact: false })).toBeVisible();
    await expect(app.getByTestId("cifras-resumen").getByText("—")).toBeVisible();
    expect(await desplazamientoHorizontal(app)).toBeLessThanOrEqual(0);
    await app.screenshot({ path: `e2e/capturas/a1-resumen/${info.project.name}-vacio.png`, fullPage: true });
  });

  test("un número desconectado y una plantilla rechazada se avisan; si no hay nada, no hay aviso", async ({ app }) => {
    await preparar(app, lleno);
    await app.route("**/api/channels", (route) => route.fulfill({ json: [{ id: "n1", type: "WHATSAPP", name: "Ventas", status: "DISCONNECTED", settings: {} }] }));
    await app.route("**/api/templates", (route) => route.fulfill({ json: [{ id: "t1", name: "promo", status: "REJECTED" }] }));
    await abrir(app, "/inicio");
    const avisos = app.getByTestId("avisos");
    await expect(avisos.getByText("está desconectado", { exact: false })).toBeVisible();
    await expect(avisos.getByText("1 plantilla rechazada por WhatsApp")).toBeVisible();
    await expect(avisos.getByRole("link", { name: "Revisar" })).toHaveAttribute("href", "/ajustes?tab=canales");
    await expect(avisos.getByRole("link", { name: "Ver", exact: true })).toHaveAttribute("href", "/ajustes?tab=plantillas");
    await app.route("**/api/channels", (route) => route.fulfill({ json: [] }));
    await app.route("**/api/templates", (route) => route.fulfill({ json: [] }));
    await app.reload();
    await expect(app.getByTestId("por-responder")).toBeVisible();
    await expect(app.getByTestId("avisos")).toHaveCount(0);
  });

  test("«Pregúntale a Redzy» abre el asistente", async ({ app }) => {
    await preparar(app, vacio);
    await abrir(app, "/inicio");
    await app.getByTestId("saludo").getByRole("button", { name: "Pregúntale a Redzy" }).click();
    await expect(app.getByRole("dialog")).toBeVisible();
  });
});

test.describe("asesor", () => {
  test.use({ rol: "asesor" });

  test("ve solo la parte de arriba, con lo suyo", async ({ app }) => {
    await preparar(app, () => ({ ...lleno(), equipo: null }), "asesor");
    await abrir(app, "/inicio");
    await expect(app.getByTestId("por-responder")).toBeVisible();
    await expect(app.getByTestId("cifras-resumen")).toBeVisible();
    for (const bloque of ["horas", "equipo-ahora", "redzy-y-la-ia", "ultima-difusion", "avisos"]) await expect(app.getByTestId(bloque)).toHaveCount(0);
  });
});
