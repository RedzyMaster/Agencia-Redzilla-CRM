import { abrir, expect, test } from "./fixtures";

/**
 * La fila de la lista: el último mensaje que no es texto lleva un iconito («Imagen», «Audio 0:32»…), la hora de lo reciente
 * dice «hace N min». La lista se simula con tiempos y mensajes conocidos.
 */
const filas = (page: import("@playwright/test").Page) => page.locator('a[href^="/bandeja/"]');

async function conMensajes(page: import("@playwright/test").Page) {
  await page.route((url) => url.pathname.endsWith("/api/conversations") && url.search.length > 0, async (route) => {
    const res = await route.fetch();
    const json = await res.json();
    const hace = (min: number) => new Date(Date.now() - min * 60_000).toISOString();
    const casos = [
      { lastMessagePreview: "Audio 0:32", lastMessageAt: hace(5) },
      { lastMessagePreview: "Imagen", lastMessageAt: hace(20) },
      { lastMessagePreview: "Documento", lastMessageAt: hace(3 * 24 * 60) },
      { lastMessagePreview: "Ubicación", lastMessageAt: hace(1) },
    ];
    json.items = json.items.map((c: Record<string, unknown>, i: number) => (casos[i] ? { ...c, ...casos[i], slaDueAt: hace(60) } : c));
    await route.fulfill({ response: res, json });
  });
}

test.describe("Vista previa por tipo y hora relativa", () => {
  test("cada tipo lleva su icono, el audio dice cuánto dura y lo reciente dice «hace N min»", async ({ app }) => {
    await conMensajes(app);
    await abrir(app, "/bandeja?vista=todas");
    const f = filas(app);
    await expect(f.nth(0)).toContainText("0:32");
    await expect(f.nth(0)).not.toContainText("Audio");
    await expect(f.nth(0).locator("svg.lucide-mic")).toBeVisible();
    await expect(f.nth(0)).toContainText(/hace [45] min/);
    await expect(f.nth(1).locator("svg.lucide-image")).toBeVisible();
    await expect(f.nth(1)).toContainText(/hace (19|20) min/);
    await expect(f.nth(2).locator("svg.lucide-file-text")).toBeVisible();
    // Lo antiguo no dice «hace»: muestra la fecha.
    await expect(f.nth(2)).not.toContainText("hace");
    await expect(f.nth(3)).toContainText(/hace [01] min|ahora/);
    await expect(f.nth(3).locator("svg.lucide-map-pin")).toBeVisible();
  });
});
