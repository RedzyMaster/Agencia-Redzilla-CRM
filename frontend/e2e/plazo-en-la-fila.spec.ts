import type { Page } from "@playwright/test";
import { abrir, expect, test } from "./fixtures";

/**
 * La fila muestra cuánto falta para vencer el plazo de respuesta («Vence en 12 min») solo mientras ese plazo corre: al
 * vencer la etiqueta dice «Vencida» una hora y después desaparece (no queda una «Vencida» en cada chat) y vuelve cuando el chat tiene un plazo nuevo.
 * Además, el clic derecho abre el menú del chat donde está el cursor. La lista se simula con plazos conocidos.
 */
const filas = (page: Page) => page.locator('a[href^="/bandeja/"]');

async function conPlazos(page: Page, plazos: (number | null)[]) {
  await page.route((url) => url.pathname.endsWith("/api/conversations") && url.search.length > 0, async (route) => {
    const res = await route.fetch();
    const json = await res.json();
    json.items = json.items.map((c: Record<string, unknown>, i: number) =>
      i < plazos.length ? { ...c, status: "OPEN", slaDueAt: plazos[i] === null ? null : new Date(Date.now() + plazos[i]! * 60_000).toISOString() } : c,
    );
    await route.fulfill({ response: res, json });
  });
}

test.describe("Plazo para responder en la fila", () => {
  test("cuenta hacia atrás mientras corre, se pone roja y late cuando queda poco, y desaparece al vencer", async ({ app }) => {
    // 11,5 min (tranquilo… 12), 3 min (urgente), vencido hace 10 min, vencido hace 90 min, sin plazo.
    await conPlazos(app, [11.5, 3, -10, -90, null]);
    await abrir(app, "/bandeja?vista=todas");
    await expect(filas(app).first()).toBeVisible();
    await expect(filas(app).nth(0)).toContainText(/Vence en 1[123] min/);
    await expect(filas(app).nth(0).locator(".lista-vence-pulso")).toHaveCount(0);
    await expect(filas(app).nth(1)).toContainText(/Vence en [234] min/);
    await expect(filas(app).nth(1).locator(".lista-vence-pulso")).toHaveCount(1);
    // Vencido: la etiqueta dice solo «Vencida» (sin tiempo), se queda una hora y después desaparece.
    await expect(filas(app).nth(2).getByText("Vencida", { exact: true })).toBeVisible();
    await expect(filas(app).nth(2)).not.toContainText("hace");
    await expect(filas(app).nth(3)).not.toContainText("Vence");
    await expect(filas(app).nth(4)).not.toContainText("Vence");
  });

  test("con más de una hora dice horas y minutos", async ({ app }) => {
    await conPlazos(app, [125.5]);
    await abrir(app, "/bandeja?vista=todas");
    await expect(filas(app).first()).toContainText(/Vence en 2 h [56] min/);
  });
});

test.describe("Clic derecho en un chat", () => {
  test("el menú sale donde está el cursor", async ({ app }) => {
    test.skip((app.viewportSize()?.width ?? 1280) < 768, "En el celular se usa la pulsación larga");
    await abrir(app, "/bandeja?vista=todas");
    const fila = filas(app).nth(1);
    await expect(fila).toBeVisible();
    const caja = (await fila.boundingBox())!;
    const x = caja.x + caja.width - 40;
    const y = caja.y + 20;
    await app.mouse.click(x, y, { button: "right" });
    const menu = app.getByRole("menu");
    await expect(menu).toBeVisible();
    await expect(app.getByRole("menuitem", { name: "Seleccionar chat" })).toBeVisible();
    const m = (await menu.boundingBox())!;
    // Pegado al punto del clic: su borde derecho o izquierdo cae sobre x, y empieza justo debajo de y.
    expect(Math.min(Math.abs(m.x + m.width - x), Math.abs(m.x - x))).toBeLessThan(40);
    expect(Math.abs(m.y - y)).toBeLessThan(40);
    await app.keyboard.press("Escape");
    await expect(menu).toHaveCount(0);
  });
});
