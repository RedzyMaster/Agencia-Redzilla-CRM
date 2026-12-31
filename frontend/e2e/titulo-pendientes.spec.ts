import { abrir, expect, test } from "./fixtures";

/**
 * La pestaña del navegador lleva delante el número de chats pendientes («(3) Redzy · …»), el mismo del globito de la Bandeja,
 * y lo conserva al cambiar de página. Con cero pendientes el título queda limpio.
 */
async function conPendientes(app: import("@playwright/test").Page, unread: number) {
  await app.route(/\/api\/conversations\/counts$/, async (route) => {
    try {
      const res = await route.fetch();
      const json = await res.json();
      await route.fulfill({ response: res, json: { ...json, unread } });
    } catch {
      /* la prueba ya terminó y cerró la página */
    }
  });
}

test.describe("Título de la pestaña con los pendientes", () => {
  test("lleva el número delante y no lo pierde al cambiar de página", async ({ app }) => {
    await conPendientes(app, 3);
    await abrir(app, "/bandeja");
    await expect(app).toHaveTitle(/^\(3\) .*Redzy/);
    await app.goto("/contactos");
    await expect(app).toHaveTitle(/^\(3\) .*Redzy/);
  });

  test("con más de 99 dice 99+", async ({ app }) => {
    await conPendientes(app, 250);
    await abrir(app, "/bandeja");
    await expect(app).toHaveTitle(/^\(99\+\) /);
  });

  test("con cero pendientes el título queda limpio", async ({ app }) => {
    await conPendientes(app, 0);
    await abrir(app, "/bandeja");
    await expect(app).toHaveTitle(/Redzy/);
    await expect(app).toHaveTitle(/^(?!\()/);
  });
});
