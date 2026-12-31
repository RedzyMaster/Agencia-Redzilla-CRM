import { abrir, expect, test } from "./fixtures";
import type { Locator, Page } from "@playwright/test";

/** J3 · «Ocupado»: cada persona deja de recibir chats nuevos desde la tuerca de la Bandeja, hasta que ella misma lo quite. */
const abrirAjustes = async (app: Page) => {
  const panel = app.getByRole("dialog", { name: "Configuración de la bandeja" });
  if (!(await panel.isVisible())) await app.getByRole("button", { name: "Configuración de la bandeja" }).click();
  return panel;
};
const alto = async (l: Locator) => (await l.boundingBox())!.height;
const esCelular = (app: Page) => app.viewportSize()!.width < 768;

test.describe("«Ocupado» (asesor y observador)", () => {
  test.describe("asesor", () => {
    test.use({ rol: "asesor" });
    test("la tuerca ya no trae el interruptor «Ocupado»", async ({ app }) => {
      await abrir(app, "/bandeja");
      const panel = await abrirAjustes(app);
      await expect(panel.getByRole("heading", { name: "Fondo del chat" })).toBeVisible();
      await expect(panel.getByRole("switch", { name: "Ocupado" })).toHaveCount(0);
          });
  });
  test.describe("observador", () => {
    test.use({ rol: "observador" });
    test("quien no recibe chats tampoco lo ve", async ({ app }) => {
      await abrir(app, "/bandeja");
      const panel = await abrirAjustes(app);
      await expect(panel.getByRole("heading", { name: "Fondo del chat" })).toBeVisible();
      await expect(panel.getByRole("switch", { name: "Ocupado" })).toHaveCount(0);
    });
  });
});

test.describe("Regla de reparto (propietario)", () => {
  test.use({ rol: "propietario" });

  test("se explica junto a los tiempos, y en celular la ventana sube desde abajo", async ({ app }) => {
    await abrir(app, "/bandeja");
    const panel = await abrirAjustes(app);
    await panel.getByRole("button", { name: /Tiempos de respuesta/ }).click();
    const regla = panel.getByRole("region", { name: "Quién recibe los chats" });
    await expect(regla).toContainText("menos chats abiertos");
    await expect(regla).toContainText("Ocupado");
    await expect(regla).toContainText("Sin asignar");
    await app.screenshot({ path: `test-results/j3-regla-${app.viewportSize()!.width}.png` });

    const guardar = panel.getByRole("button", { name: /Tiempos guardados|Guardar tiempos/ });
    await expect(guardar).toBeInViewport();
    expect(await app.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(app.viewportSize()!.width);
    if (!esCelular(app)) return;

    const caja = (await panel.boundingBox())!;
    const pantalla = app.viewportSize()!;
    expect(Math.round(caja.x)).toBe(0);
    expect(Math.round(caja.width)).toBe(pantalla.width);
    expect(Math.round(caja.y + caja.height)).toBe(pantalla.height);
    for (const control of [
      panel.getByRole("button", { name: "Con plazo" }),
      panel.getByRole("button", { name: "Sin plazo" }),
      panel.getByRole("spinbutton", { name: "minutos para clientes nuevos" }),
      guardar,
      panel.getByRole("button", { name: "Cerrar" }),
    ])
      expect(await alto(control)).toBeGreaterThanOrEqual(44);
    await panel.getByRole("button", { name: "Cerrar" }).click();
    await expect(panel).toBeHidden();
  });
});
