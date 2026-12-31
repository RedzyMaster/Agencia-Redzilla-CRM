import type { Page } from "@playwright/test";
import { abrir, expect, mostrarNotas, test } from "./fixtures";

/**
 * Quién escribió cada burbuja se distingue por color (IA azul, asesor verde, cliente blanco) y por el nombre de arriba;
 * las notas del sistema tienen su propio color y las notas se pueden ocultar; «Añadir a mis stickers» guarda el sticker del chat.
 * La API de mensajes se simula para controlar qué hay en el chat.
 */
const AHORA = Date.now();
const base = { conversationId: "x", senderUserId: null, mediaUrl: null, payload: null, templateName: null, error: null, aiModel: null, reactions: [], attachment: null };
const MENSAJES = [
  { ...base, id: "m1", direction: "INBOUND", senderType: "CONTACT", type: "TEXT", body: "Hola, quiero precios", status: "RECEIVED", createdAt: new Date(AHORA - 60_000 * 9).toISOString() },
  { ...base, id: "m2", direction: "OUTBOUND", senderType: "AI", type: "TEXT", body: "Claro, te cuento los planes", status: "SENT", createdAt: new Date(AHORA - 60_000 * 8).toISOString() },
  { ...base, id: "m3", direction: "OUTBOUND", senderType: "USER", senderUserId: "u1", senderName: "Laura Martínez", type: "TEXT", body: "Yo te ayudo con el pago", status: "SENT", createdAt: new Date(AHORA - 60_000 * 7).toISOString() },
  { ...base, id: "n1", direction: "OUTBOUND", senderType: "USER", senderUserId: "u1", senderName: "Laura Martínez", type: "NOTE", body: "Cliente interesado en el plan alto", status: "SENT", createdAt: new Date(AHORA - 60_000 * 6).toISOString() },
  { ...base, id: "n2", direction: "OUTBOUND", senderType: "SYSTEM", type: "NOTE", body: "Laura Martínez desactivó a Redzy en este chat.", status: "SENT", createdAt: new Date(AHORA - 60_000 * 5).toISOString() },
  { ...base, id: "s1", direction: "INBOUND", senderType: "CONTACT", type: "IMAGE", body: null, status: "RECEIVED", payload: { kind: "sticker" }, attachment: { id: "a-s1", kind: "IMAGE", mimeType: "image/webp", fileName: null }, createdAt: new Date(AHORA - 60_000 * 4).toISOString() },
];
const PIXEL = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");

async function abrirChat(page: Page) {
  await page.route(/\/api\/conversations\/[^/]+\/messages(\?.*)?$/, (route) => (route.request().method() === "GET" ? route.fulfill({ json: MENSAJES }) : route.fallback()));
  await page.route(/\/api\/conversations\/[^/]+\/messages\/s1\/media$/, (route) => route.fulfill({ contentType: "image/png", body: PIXEL }));
  await abrir(page, "/bandeja?vista=todas");
  await page.locator('a[href^="/bandeja/"]').filter({ hasText: /Visitante web/ }).click();
  await expect(page.getByText("Hola, quiero precios")).toBeVisible();
}
const burbuja = (page: Page, texto: string) => page.locator("div.group\\/burbuja").filter({ hasText: texto });
const fondo = (l: ReturnType<typeof burbuja>) => l.evaluate((el) => getComputedStyle(el).backgroundColor);
const color = (l: ReturnType<typeof burbuja>) => l.evaluate((el) => getComputedStyle(el).color);

test.describe("Colores de las burbujas, nombres y notas", () => {
  test("lo del equipo (asesor y Redzy) va en el color de la marca y lo del cliente en blanco; quien escribió se lee bajo el globo, no dentro", async ({ app }) => {
    await abrirChat(app);
    const cliente = burbuja(app, "Hola, quiero precios");
    const ia = burbuja(app, "Claro, te cuento los planes");
    const asesor = burbuja(app, "Yo te ayudo con el pago");
    const [fc, fi, fa] = [await fondo(cliente), await fondo(ia), await fondo(asesor)];
    expect(fi).toBe(fa);
    expect(fc).not.toBe(fi);
    // El de la marca es rojo: bastante más rojo que verde o azul.
    const [r, g, b] = fi.match(/[0-9.]+/g)!.map(Number);
    expect(r! > g! + 80 && r! > b! + 80).toBe(true);
    // Ningún nombre dentro del globo: ni el del cliente ni el de quien responde.
    await expect(cliente.getByText("Visitante web", { exact: true })).toHaveCount(0);
    await expect(ia.getByText("Redzy", { exact: true })).toHaveCount(0);
    await expect(asesor.getByText("Laura Martínez", { exact: true })).toHaveCount(0);
    // Bajo el globo: la hora y, en lo que envía el equipo, un punto y quién respondió.
    const horas = app.getByTestId("hora-del-mensaje");
    await expect(horas.filter({ hasText: /·\s*Redzy/ })).toHaveCount(1);
    await expect(horas.filter({ hasText: /·\s*Laura Martínez/ })).toHaveCount(1);
  });

  test("las notas del sistema tienen un color distinto al de las notas internas", async ({ app }) => {
    await abrirChat(app);
    await mostrarNotas(app);
    const interna = app.locator("div.mx-auto").filter({ hasText: "Nota interna · Laura Martínez" });
    const sistema = app.locator("div.mx-auto").filter({ hasText: "Nota del sistema" });
    await expect(interna).toBeVisible();
    await expect(sistema).toBeVisible();
    expect(await fondo(interna)).not.toBe(await fondo(sistema));
  });

  test("«Ocultar Notas» arranca activo (no se ve ninguna nota), tiene dos casillas y no se recuerda al recargar", async ({ app }) => {
    test.skip((app.viewportSize()?.width ?? 1280) < 640, "En el celular «Ocultar Notas» está en el menú ⋮ del encabezado");
    await abrirChat(app);
    // Siempre arranca sin notas a la vista.
    await expect(app.getByText("Cliente interesado en el plan alto")).toHaveCount(0);
    await expect(app.getByText("desactivó a Redzy en este chat")).toHaveCount(0);

    const boton = app.getByRole("button", { name: "Ocultar Notas", exact: true });
    // Está en la barra de la caja de respuesta, junto a «Sugerir».
    const sugerir = app.getByRole("button", { name: /Sugerir/ });
    expect((await boton.boundingBox())!.x).toBeLessThan((await sugerir.boundingBox())!.x);
    await boton.click();
    const asesores = app.getByRole("checkbox", { name: "Ocultar Notas de asesores" });
    const sistema = app.getByRole("checkbox", { name: "Ocultar Notas del sistema" });
    await expect(asesores).toHaveAttribute("aria-checked", "true");
    await expect(sistema).toHaveAttribute("aria-checked", "true");
    await asesores.click();
    await expect(app.getByText("Cliente interesado en el plan alto")).toBeVisible();
    await expect(app.getByText("desactivó a Redzy en este chat")).toHaveCount(0);
    await expect(burbuja(app, "Yo te ayudo con el pago")).toBeVisible();

    // Las dos a la vez: el desplegable sigue abierto.
    await sistema.click();
    await expect(asesores).toHaveAttribute("aria-checked", "false");
    await expect(sistema).toHaveAttribute("aria-checked", "false");
    await expect(app.getByText("desactivó a Redzy en este chat")).toBeVisible();

    // No se recuerda: al recargar vuelven a ocultarse.
    await app.reload();
    await expect(app.getByText("Hola, quiero precios")).toBeVisible();
    await expect(app.getByText("Cliente interesado en el plan alto")).toHaveCount(0);
    await expect(app.getByText("desactivó a Redzy en este chat")).toHaveCount(0);
  });

  test("un sticker del chat se añade a mis stickers desde el menú del mensaje", async ({ app }) => {
    const pedidos: unknown[] = [];
    await app.route(/\/api\/stickers\/from-message$/, (route) => {
      pedidos.push(route.request().postDataJSON());
      return route.fulfill({ status: 201, json: { id: "s-nuevo", fileName: "sticker-s1.webp", sizeBytes: 9, createdAt: new Date().toISOString(), yaEstaba: false } });
    });
    await abrirChat(app);
    const sticker = app.locator("div.group\\/burbuja").filter({ has: app.locator("img") }).last();
    await sticker.hover();
    await sticker.getByRole("button", { name: "Acciones del mensaje" }).click();
    await app.getByRole("button", { name: "Añadir a mis stickers" }).click();
    await expect(app.getByText("Sticker añadido a tus stickers")).toBeVisible();
    expect(pedidos).toHaveLength(1);
    expect((pedidos[0] as { messageId: string }).messageId).toBe("s1");
  });

  test("un mensaje de texto no ofrece añadir a stickers", async ({ app }) => {
    await abrirChat(app);
    const texto = burbuja(app, "Hola, quiero precios");
    await texto.hover();
    // Con la ventana cerrada un mensaje de texto ni siquiera tiene menú; si lo tiene, no ofrece stickers.
    const menu = texto.getByRole("button", { name: "Acciones del mensaje" });
    if (await menu.count()) await menu.click();
    await expect(app.getByRole("button", { name: "Añadir a mis stickers" })).toHaveCount(0);
  });
});

test.describe("Fondo del chat por defecto", () => {
  test("arranca en «Por Defecto»", async ({ app }) => {
    await abrirChat(app);
    await expect(app.locator("html")).toHaveAttribute("data-fondo", "defecto");
  });
});
