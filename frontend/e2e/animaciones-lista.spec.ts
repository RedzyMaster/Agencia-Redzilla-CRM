import type { Page } from "@playwright/test";
import { abrir, expect, test } from "./fixtures";

/**
 * Animaciones de la fila de la lista: reacomodo al fijar, casillas en cascada al
 * «Seleccionar chat» y salida de la fila al archivar. Se cuenta cuántas animaciones pidió la página (no se miran los píxeles).
 */
const filas = (page: Page) => page.locator('a[href^="/bandeja/"]');
const laura = /Laura Gómez/;

async function contarAnimaciones(page: Page) {
  await page.evaluate(() => {
    const w = window as unknown as { __anim: number };
    w.__anim = 0;
    const original = Element.prototype.animate;
    Element.prototype.animate = function (...args: Parameters<Element["animate"]>) {
      w.__anim++;
      return original.apply(this, args);
    };
  });
}
const animaciones = (page: Page) => page.evaluate(() => (window as unknown as { __anim: number }).__anim);

test.describe("Animaciones de la lista", () => {
  test("fijar un chat reacomoda las filas con movimiento", async ({ app }) => {
    await abrir(app, "/bandeja?vista=todas");
    await expect(filas(app).first()).toBeVisible();
    await contarAnimaciones(app);
    await filas(app).filter({ hasText: laura }).click({ button: "right" });
    await app.getByRole("menuitem", { name: "Fijar chat" }).click();
    try {
      await expect(filas(app).first()).toContainText("Laura Gómez");
      await expect.poll(() => animaciones(app)).toBeGreaterThan(0);
    } finally {
      await filas(app).filter({ hasText: laura }).click({ button: "right" });
      await app.getByRole("menuitem", { name: "Quitar de fijadas" }).click();
    }
  });

  test("«Seleccionar chat» muestra las casillas en cascada", async ({ app }) => {
    await abrir(app, "/bandeja?vista=todas");
    await filas(app).first().click({ button: "right" });
    await app.getByRole("menuitem", { name: "Seleccionar chat" }).click();
    const casillas = app.getByRole("checkbox");
    await expect(casillas.nth(2)).toBeVisible();
    await expect(casillas.nth(0)).toHaveCSS("animation-delay", "0s");
    await expect(casillas.nth(2)).toHaveCSS("animation-delay", "0.07s");
  });

  test("archivar encoge la fila antes de quitarla y sigue el «Deshacer»", async ({ app }) => {
    await app.route(new RegExp("/api/conversations/[a-z0-9-]+/archive$"), (route) => route.fulfill({ status: 200, json: {} }));
    await abrir(app, "/bandeja?vista=todas");
    await expect(filas(app).first()).toBeVisible();
    await contarAnimaciones(app);
    await filas(app).filter({ hasText: laura }).click({ button: "right" });
    await app.getByRole("menuitem", { name: "Archivar chat" }).click();
    await expect.poll(() => animaciones(app)).toBeGreaterThan(0);
    await expect(app.getByText("Chat archivado")).toBeVisible();
    await expect(app.getByRole("button", { name: "Deshacer" })).toBeVisible();
  });
});
