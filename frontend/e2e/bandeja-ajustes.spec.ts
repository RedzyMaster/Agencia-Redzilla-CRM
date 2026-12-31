import type { Locator, Page } from "@playwright/test";
import { enCascada } from "../src/features/inbox/lib/cascada";
import { origenDelChat } from "../src/features/inbox/lib/origen";
import { puntosDelResumen } from "../src/features/inbox/lib/resumen-de-redzy";
import type { ConversationDetail } from "../src/features/inbox/types";
import { abrir, expect, test } from "./fixtures";

/** Ajustes de la bandeja: encabezado con Redzy, sin leer en rojo suave, burbujas en cascada con color a elegir, resumen y origen. */
const AHORA = new Date(new Date().setHours(12, 0, 30, 0)).getTime();
const base = { conversationId: "x", senderUserId: null, mediaUrl: null, payload: null, templateName: null, error: null, aiModel: null, reactions: [], attachment: null };
const cliente = (id: string, body: string, minutos: number) => ({ ...base, id, direction: "INBOUND", senderType: "CONTACT", type: "TEXT", body, status: "RECEIVED", createdAt: new Date(AHORA + minutos * 60_000).toISOString() });
const equipo = (id: string, body: string, minutos: number) => ({ ...base, id, direction: "OUTBOUND", senderType: "USER", senderUserId: "u1", senderName: "Laura Martínez", type: "TEXT", body, status: "SENT", createdAt: new Date(AHORA + minutos * 60_000).toISOString() });
const MENSAJES = [cliente("c1", "Primero del cliente", 0), cliente("c2", "Segundo del cliente", 0), cliente("c3", "Tercero del cliente", 2), equipo("e1", "Primero del equipo", 3), equipo("e2", "Segundo del equipo", 3)];

const burbuja = (page: Page, texto: string) => page.locator("div.group\\/burbuja").filter({ hasText: texto });
const colorDeFondo = (l: Locator) => l.evaluate((el) => getComputedStyle(el).backgroundColor);
const tienePunta = (l: Locator) => l.evaluate((el) => getComputedStyle(el, "::before").content !== "none");

/** Contraste entre un color y otro, pasando los dos por un lienzo para leer cualquier formato (oklab, color-mix…). */
const contraste = (page: Page, a: string, b: string) =>
  page.evaluate(
    ([x, y]) => {
      const luz = (color: string) => {
        const lienzo = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
        lienzo.fillStyle = color;
        lienzo.fillRect(0, 0, 1, 1);
        const [r, g, az] = [...lienzo.getImageData(0, 0, 1, 1).data].map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
        return 0.2126 * r! + 0.7152 * g! + 0.0722 * az!;
      };
      const [p, q] = [luz(x!), luz(y!)];
      return (Math.max(p, q) + 0.05) / (Math.min(p, q) + 0.05);
    },
    [a, b],
  );

async function abrirChat(page: Page, conversacion: Record<string, unknown> = {}) {
  await page.route(/\/api\/conversations\/[^/]+\/messages(\?.*)?$/, (route) => (route.request().method() === "GET" ? route.fulfill({ json: MENSAJES }) : route.fallback()));
  await page.route(/\/api\/conversations\/(?!counts)[^/?]+$/, async (route) => {
    if (route.request().method() !== "GET") return route.fallback();
    const res = await route.fetch();
    const json = (await res.json()) as Record<string, unknown>;
    // Se puede responder: así salen los botones de reaccionar, destacar y reenviar.
    await route.fulfill({ response: res, json: { ...json, send: { canSend: true, reason: null }, window: { applies: true, isOpen: true, expiresAt: new Date(Date.now() + 3_600_000).toISOString() }, ...conversacion } });
  });
  await abrir(page, "/bandeja?vista=todas");
  await page.locator('a[href^="/bandeja/"]').filter({ hasText: /Jorge Ramírez/ }).click();
  await expect(page.getByText("Primero del cliente")).toBeVisible();
}
async function elegirColor(page: Page, nombre: RegExp) {
  await page.getByRole("button", { name: "Configuración de la bandeja" }).click();
  const panel = page.getByRole("dialog", { name: "Configuración de la bandeja" });
  await panel.getByRole("button", { name: /^Color de los mensajes/ }).click();
  await panel.getByRole("button", { name: nombre }).click();
  await expect(panel.getByRole("button", { name: nombre })).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Escape");
}
const enEscritorio = (page: Page) => (page.viewportSize()?.width ?? 1280) >= 1024;

test.describe("Lista de chats", () => {
  test("el encabezado cuenta lo pendiente y, con todo al día, lo celebra", async ({ app }) => {
    let conteo = { unread: 3, unanswered: 2 };
    await app.route(/\/api\/conversations\/counts$/, async (route) => {
      const res = await route.fetch();
      await route.fulfill({ response: res, json: { ...((await res.json()) as object), ...conteo } });
    });
    await abrir(app, "/bandeja?vista=todas");
    const encabezado = app.getByTestId("encabezado-con-redzy");
    await expect(encabezado).toContainText("3 sin leer 2 por responder");
    conteo = { unread: 0, unanswered: 0 };
    await app.reload();
    await expect(encabezado).toContainText("¡Todo al día!", { timeout: 20_000 });
  });

  test("un chat sin leer se pinta distinto a uno leído", async ({ app }) => {
    await app.route(/\/api\/conversations(\?.*)?$/, async (route) => {
      const res = await route.fetch();
      const json = (await res.json()) as { items: { unreadCount: number; markedUnread?: boolean }[] };
      json.items = json.items.map((c, i) => ({ ...c, unreadCount: i === 0 ? 2 : 0, markedUnread: false }));
      await route.fulfill({ response: res, json });
    });
    await abrir(app, "/bandeja?vista=todas");
    const filas = app.locator('a[href^="/bandeja/"]');
    await expect(filas.first().getByLabel("2 sin leer")).toBeVisible();
    expect(await colorDeFondo(filas.nth(1))).toBe("rgba(0, 0, 0, 0)");
    expect(await colorDeFondo(filas.first())).not.toBe("rgba(0, 0, 0, 0)");
  });

  test("la tuerca abre una lista con sus opciones y cada una dice cómo está", async ({ app }) => {
    await abrir(app, "/bandeja?vista=todas");
    await app.getByRole("button", { name: "Configuración de la bandeja" }).click();
    const panel = app.getByRole("dialog", { name: "Configuración de la bandeja" });
    await expect(panel.getByRole("button", { name: /^Fondo del chat/ })).toContainText("Por Defecto");
    await expect(panel.getByRole("button", { name: /^Color de los mensajes/ })).toContainText("Por defecto");
    await panel.getByRole("button", { name: /^Fondo del chat/ }).click();
    await panel.getByRole("button", { name: "Volver" }).click();
    await expect(panel.getByRole("button", { name: /^Fondo del chat/ })).toBeVisible();
  });
});

test.describe("Burbujas", () => {
  test("solo la primera de cada tanda lleva punta, y la hora repetida sale una vez", async ({ app }) => {
    await abrirChat(app);
    expect(await tienePunta(burbuja(app, "Primero del cliente"))).toBe(true);
    expect(await tienePunta(burbuja(app, "Segundo del cliente"))).toBe(false);
    expect(await tienePunta(burbuja(app, "Tercero del cliente"))).toBe(false);
    expect(await tienePunta(burbuja(app, "Primero del equipo"))).toBe(true);
    expect(await tienePunta(burbuja(app, "Segundo del equipo"))).toBe(false);
    // Cliente: 12:00 (de dos mensajes) y 12:02. Equipo: 12:03 (de dos).
    await expect(app.getByTestId("hora-del-mensaje")).toHaveCount(3);
  });

  test("de fábrica lo enviado va en verde suave; con «Color de la marca» cambia y se recuerda", async ({ app }) => {
    test.skip(!enEscritorio(app), "En el celular la lista y el chat son pantallas separadas");
    await abrirChat(app);
    const enviada = burbuja(app, "Primero del equipo");
    expect(await colorDeFondo(enviada)).toBe("rgb(217, 253, 211)");
    await elegirColor(app, /^Color de la marca/);
    await expect.poll(() => colorDeFondo(enviada)).not.toBe("rgb(217, 253, 211)");
    const marca = await colorDeFondo(enviada);
    await app.reload();
    await expect(enviada).toBeVisible({ timeout: 20_000 });
    await expect.poll(() => colorDeFondo(enviada)).toBe(marca);
    await elegirColor(app, /^Por defecto/);
    await expect.poll(() => colorDeFondo(enviada)).toBe("rgb(217, 253, 211)");
  });

  for (const color of ["Por defecto", "Color de la marca"]) {
    test(`con «${color}», reaccionar, destacar y reenviar se ven sobre lo enviado y el texto se lee`, async ({ app }) => {
      test.skip(!enEscritorio(app), "Los botones salen al pasar el mouse");
      await abrirChat(app);
      await elegirColor(app, new RegExp(`^${color}`));
      const enviada = burbuja(app, "Segundo del equipo");
      await enviada.hover();
      for (const nombre of ["Reaccionar a este mensaje", "Destacar este mensaje", "Reenviar este mensaje"]) {
        const boton = enviada.getByRole("button", { name: nombre });
        await expect(boton).toBeVisible();
        const [icono, fondo] = await boton.evaluate((el) => [getComputedStyle(el).color, getComputedStyle(el).backgroundColor]);
        expect(await contraste(app, icono!, fondo!), nombre).toBeGreaterThanOrEqual(3);
      }
      const texto = await enviada.getByText("Segundo del equipo").evaluate((el) => getComputedStyle(el).color);
      expect(await contraste(app, texto, await colorDeFondo(enviada))).toBeGreaterThanOrEqual(4.5);
    });
  }
});

test.describe("Ficha", () => {
  const ficha = (page: Page) => page.getByRole("complementary", { name: "Ficha del contacto" });
  const abrirFicha = async (page: Page) => {
    await page.getByRole("button", { name: "Ver ficha" }).click();
    await expect(ficha(page)).toBeVisible();
  };

  test("el resumen sale por puntos y sin asteriscos, y «Origen» ocupa el lugar de «Etiquetas»", async ({ app }) => {
    await abrirChat(app, {
      summary: "**Resumen de la conversación (3-5 líneas)** - **Cliente:** Usuario anónimo. - **Necesidad:** No quedó clara. - **Siguiente paso sugerido:** Preguntar qué busca.",
      referral: { source_type: "ad", source_id: "120201", headline: "Vende más por WhatsApp", source_url: "javascript:alert(1)" },
    });
    await abrirFicha(app);
    const puntos = ficha(app).getByTestId("puntos-del-resumen");
    await expect(puntos.getByRole("heading")).toHaveText(["Cliente", "Necesidad", "Siguiente paso sugerido"]);
    await expect(puntos).not.toContainText("*");
    const origen = ficha(app).getByTestId("origen-del-contacto");
    await expect(origen).toContainText("Meta Ads");
    await expect(origen).toContainText("Vende más por WhatsApp");
    await expect(origen).toContainText("120201");
    // Una dirección que no es web segura no se ofrece como enlace.
    await expect(origen.getByRole("link")).toHaveCount(0);
    await expect(ficha(app).getByRole("button", { name: "Etiquetas", exact: true })).toHaveCount(0);
  });
});

test.describe("Reglas, sin pantalla", () => {
  test("cascada: cambia de tanda por persona, por nota y por el aviso de mensajes nuevos", () => {
    const m = (id: string, extra: object = {}) => ({ id, type: "TEXT", direction: "INBOUND", senderType: "CONTACT", senderUserId: null, status: "RECEIVED", createdAt: "2026-12-31T12:00:00Z", ...extra }) as Parameters<typeof enCascada>[0][number];
    const primeros = (mapa: ReturnType<typeof enCascada>) => [...mapa].filter(([, l]) => l.primero).map(([id]) => id);
    expect(primeros(enCascada([m("a"), m("b"), m("c")]))).toEqual(["a"]);
    expect(primeros(enCascada([m("a"), m("b"), m("c")], "c"))).toEqual(["a", "c"]);
    expect(primeros(enCascada([m("a"), m("n", { type: "NOTE" }), m("c")]))).toEqual(["a", "n", "c"]);
    const ia = { direction: "OUTBOUND", senderType: "AI" };
    const asesor = { direction: "OUTBOUND", senderType: "USER", senderUserId: "u1" };
    expect(primeros(enCascada([m("a", ia), m("b", asesor), m("c", asesor)]))).toEqual(["a", "b"]);
    // Si el estado de entrega es distinto, cada uno muestra el suyo.
    expect(enCascada([m("a", { ...asesor, status: "FAILED" }), m("b", { ...asesor, status: "READ" })]).get("a")!.conHora).toBe(true);
  });

  test("resumen: entiende renglones, listas y texto corrido, sin perder nada", () => {
    expect(puntosDelResumen("Cliente: Ana, dueña de una tienda\nSiguiente paso: llamarla a las 10:30")).toEqual([
      { titulo: "Cliente", texto: "Ana, dueña de una tienda" },
      { titulo: "Siguiente paso", texto: "llamarla a las 10:30" },
    ]);
    expect(puntosDelResumen("- **Necesidad**: un plan\n- Pidió precio: 20 dólares")).toEqual([{ titulo: "Necesidad", texto: "un plan" }, { texto: "Pidió precio: 20 dólares" }]);
    expect(puntosDelResumen("Quiere el plan Pro para 5 asesores.")).toEqual([{ texto: "Quiere el plan Pro para 5 asesores." }]);
    expect(puntosDelResumen("  \n ")).toEqual([]);
  });

  test("origen: manda el anuncio del chat, luego el primer origen y al final el canal", () => {
    const chat = (referral: ConversationDetail["referral"]) => ({ referral, channel: { id: "1", type: "WHATSAPP", name: "Ventas", displayIdentifier: null } }) as Parameters<typeof origenDelChat>[0];
    expect(origenDelChat(chat({ source_type: "ad", source_url: "https://fb.me/x" }), "IMPORT")).toMatchObject({ titulo: "Meta Ads", enlace: "https://fb.me/x" });
    expect(origenDelChat(chat({ source_type: "post" }))).toMatchObject({ titulo: "Publicación de Meta" });
    expect(origenDelChat(chat(null), "META_AD")).toMatchObject({ deMeta: true, titulo: "Meta Ads" });
    expect(origenDelChat(chat(null), "IMPORT")).toMatchObject({ deMeta: false, titulo: "Lista importada" });
    expect(origenDelChat(chat(null))).toMatchObject({ titulo: "WhatsApp directo" });
  });
});
