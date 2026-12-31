import type { Page } from "@playwright/test";
import { abrir, expect, test } from "./fixtures";

/**
 * «Deshacer» tras silenciar, marcar como leído y eliminar; y los 3 puntos que se ponen del color de la marca mientras su
 * menú está abierto (también con clic derecho). Las llamadas se interceptan: no se cambia nada real.
 */
const filas = (page: Page) => page.locator('a[href^="/bandeja/"]');

async function interceptar(page: Page) {
  const llamadas: string[] = [];
  await page.route((url) => /[/]api[/]conversations[/][a-z0-9-]+([/](read|unread|mute))?$/.test(url.pathname), async (route) => {
    const { pathname } = new URL(route.request().url());
    const metodo = route.request().method();
    if (metodo === "GET") return route.fallback();
    llamadas.push(`${metodo} ${pathname.replace(/^.*conversations[/][a-z0-9-]+/, "") || "/"}`);
    await route.fulfill({ json: { ok: true } });
  });
  return llamadas;
}

test.describe("Deshacer", () => {
  test("silenciar: aviso con «Deshacer» que devuelve el sonido", async ({ app }) => {
    const llamadas = await interceptar(app);
    await abrir(app, "/bandeja?vista=todas");
    await filas(app).first().click({ button: "right" });
    await app.getByRole("menuitem", { name: "Silenciar notificaciones" }).click();
    await app.getByRole("menuitem", { name: "8 horas" }).or(app.getByRole("button", { name: "8 horas", exact: true })).click();
    await expect(app.getByText("Chat silenciado")).toBeVisible();
    await app.getByRole("button", { name: "Deshacer" }).click();
    await expect.poll(() => llamadas).toEqual(["PUT /mute", "DELETE /mute"]);
  });

  test("marcar como leído: aviso con «Deshacer» que lo deja como no leído", async ({ app }) => {
    const llamadas = await interceptar(app);
    await abrir(app, "/bandeja?vista=todas");
    await filas(app).first().click({ button: "right" });
    await app.getByRole("menuitem", { name: "Marcar como leído" }).click();
    await expect(app.getByText("Chat marcado como leído")).toBeVisible();
    await app.getByRole("button", { name: "Deshacer" }).click();
    await expect.poll(() => llamadas).toEqual(["POST /read", "POST /unread"]);
  });

  test("eliminar: sale de la lista, y si se deshace nunca se borra", async ({ app }) => {
    const llamadas = await interceptar(app);
    await abrir(app, "/bandeja?vista=todas");
    await expect(filas(app).first()).toBeVisible();
    const antes = await filas(app).count();
    await filas(app).first().click({ button: "right" });
    await app.getByRole("menuitem", { name: "Eliminar chat" }).click();
    await app.getByRole("dialog").getByRole("button", { name: "Eliminar chat" }).click();
    await expect(filas(app)).toHaveCount(antes - 1);
    await app.getByRole("button", { name: "Deshacer" }).click();
    await expect(filas(app)).toHaveCount(antes);
    await app.waitForTimeout(7500);
    expect(llamadas).toEqual([]);
  });

  test("eliminar sin deshacer: pasados los segundos se borra de verdad", async ({ app }) => {
    const llamadas = await interceptar(app);
    await abrir(app, "/bandeja?vista=todas");
    await filas(app).first().click({ button: "right" });
    await app.getByRole("menuitem", { name: "Eliminar chat" }).click();
    await app.getByRole("dialog").getByRole("button", { name: "Eliminar chat" }).click();
    expect(llamadas).toEqual([]);
    await expect.poll(() => llamadas, { timeout: 12_000 }).toEqual(["DELETE /"]);
  });
});

test.describe("Menú del chat abierto", () => {
  test("los 3 puntos se ponen del color de la marca y la fila no cambia de color", async ({ app }) => {
    test.skip((app.viewportSize()?.width ?? 1280) < 768, "En el celular el menú se abre con pulsación larga");
    await abrir(app, "/bandeja?vista=todas");
    const fila = filas(app).nth(1);
    await expect(fila).toBeVisible();
    const fondo = await fila.evaluate((el) => getComputedStyle(el).backgroundColor);
    await fila.click({ button: "right" });
    await expect(app.getByRole("menu")).toBeVisible();
    await app.mouse.move(5, 5);
    const marca = await app.evaluate(() => {
      const probe = document.createElement("span");
      probe.className = "text-brand";
      document.body.appendChild(probe);
      const color = getComputedStyle(probe).color;
      probe.remove();
      return color;
    });
    const puntos = fila.locator("svg.lucide-ellipsis, svg.lucide-more-horizontal").first();
    await expect.poll(() => puntos.evaluate((el) => getComputedStyle(el).color)).toBe(marca);
    expect(await fila.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(fondo);
  });
});
