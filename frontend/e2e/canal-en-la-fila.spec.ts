import { abrir, expect, test } from "./fixtures";

/**
 * El icono del canal (WhatsApp, web…) sobre la foto solo sale si la cuenta tiene varios canales: con uno solo, todos los chats
 * son del mismo y el icono sobra. Los canales se simulan: se deja uno solo.
 */
const filas = (page: import("@playwright/test").Page) => page.locator('a[href^="/bandeja/"]');
const iconos = (page: import("@playwright/test").Page) => filas(page).locator('span[role="img"][aria-label="WhatsApp"], span[role="img"][aria-label="Chat web"]');

test.describe("Canal en la fila de la lista", () => {
  test("con varios canales cada chat muestra el suyo", async ({ app }) => {
    await abrir(app, "/bandeja?vista=todas");
    await expect(filas(app).first()).toBeVisible();
    await expect(iconos(app).first()).toBeVisible();
  });

  test("con un solo canal no se muestra el icono", async ({ app }) => {
    await app.route((url) => url.pathname.endsWith("/api/channels"), async (route) => {
      const res = await route.fetch();
      const json = await res.json();
      await route.fulfill({ response: res, json: json.slice(0, 1) });
    });
    await abrir(app, "/bandeja?vista=todas");
    await expect(filas(app).first()).toBeVisible();
    await expect(iconos(app)).toHaveCount(0);
  });
});
