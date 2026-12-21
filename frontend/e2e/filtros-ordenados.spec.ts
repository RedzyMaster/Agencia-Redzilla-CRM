import type { Page } from "@playwright/test";
import { abrir, expect, test } from "./fixtures";
import { abrirFiltros, columnaDeFiltros, enColumna, esperarVista, panelDeFiltros } from "./ayudas-filtros";

/**
 * Al entrar a la Bandeja: la vista es «Todas» (primera de los filtros) y no se abre ningún chat solo. Los filtros son sobrios: íconos de línea en gris, números en círculo, y solo el
 * filtro activo lleva color y barrita.
 */
const esMovil = (page: Page) => (page.viewportSize()?.width ?? 1280) < 768;

test.describe("Entrar a la Bandeja", () => {
  test("al entrar no se abre ningún chat: se queda en «Elige una Conversación» (y en el celular, la lista)", async ({ app }) => {
    await abrir(app, "/bandeja");
    await expect(app.locator('a[href^="/bandeja/"]').first()).toBeVisible();
    await expect(app).toHaveURL(/\/bandeja$/);
    if (!esMovil(app) && (app.viewportSize()?.width ?? 0) >= 1024) await expect(app.getByRole("heading", { name: "Elige una Conversación" })).toBeVisible();
  });

  test("con una búsqueda en la dirección no se abre nada solo", async ({ app }) => {
    await abrir(app, "/bandeja?q=Laura");
    await expect(app.locator('a[href^="/bandeja/"]').first()).toBeVisible();
    await expect(app).not.toHaveURL(/\/bandeja\/[a-z0-9]+/);
  });
});

test.describe("Filtros ordenados y sobrios", () => {
  test("«Todas» es lo primero y la vista activa al entrar", async ({ app }) => {
    await abrir(app, "/bandeja");
    await abrirFiltros(app);
    const primero = panelDeFiltros(app).getByRole("button").first();
    await expect(primero).toContainText("Todas");
    await expect(primero).toHaveAttribute("aria-pressed", "true");
    await esperarVista(app, "Todas");
  });

  test("la columna no lleva el título «Filtros»", async ({ app }) => {
    test.skip(!enColumna(app), "La columna fija solo existe desde 1280 px");
    await abrir(app, "/bandeja");
    await expect(columnaDeFiltros(app)).toBeVisible();
    await expect(columnaDeFiltros(app).getByText("Filtros", { exact: true })).toHaveCount(0);
  });

  test("íconos sin recuadro de color, números en círculo oscuro, y solo el activo resalta", async ({ app }) => {
    await abrir(app, "/bandeja");
    await abrirFiltros(app);
    // Los números llegan un instante después de abrir: se espera al primero.
    await expect(panelDeFiltros(app).getByRole("button", { name: /^Sin responder\s*\d+/ })).toBeVisible();
    const filas = panelDeFiltros(app).getByRole("button");
    const n = await filas.count();
    let conNumero = 0;
    for (let i = 0; i < n; i++) {
      const f = filas.nth(i);
      const activo = (await f.getAttribute("aria-pressed")) === "true";
      const datos = await f.evaluate((e) => {
        const svg = e.querySelector("svg");
        const caja = svg?.parentElement === e ? null : svg?.parentElement;
        const cifra = Array.from(e.querySelectorAll("span")).find((s) => /^\d+$/.test(s.textContent?.trim() ?? ""));
        return {
          fondoDeLaFila: getComputedStyle(e).backgroundColor,
          colorDelIcono: svg ? getComputedStyle(svg).color : "",
          cajaDeColor: caja ? getComputedStyle(caja).backgroundColor : "rgba(0, 0, 0, 0)",
          fondoDeLaCifra: cifra ? getComputedStyle(cifra).backgroundColor : null,
        };
      });
      expect(datos.cajaDeColor).toBe("rgba(0, 0, 0, 0)");
      if (datos.fondoDeLaCifra !== null) {
        conNumero++;
        expect(datos.fondoDeLaCifra).not.toBe("rgba(0, 0, 0, 0)");
      }
      if (activo) expect(datos.fondoDeLaFila).not.toBe("rgba(0, 0, 0, 0)");
      else expect(datos.fondoDeLaFila).toBe("rgba(0, 0, 0, 0)");
    }
    // La demo tiene chats sin responder: al menos una vista muestra su número.
    expect(conNumero).toBeGreaterThan(0);
  });

  test("al pasar el mouse una fila inactiva se resalta sin cambiar de color de marca", async ({ app }) => {
    test.skip(esMovil(app), "El celular no tiene mouse");
    await abrir(app, "/bandeja");
    await abrirFiltros(app);
    const fila = panelDeFiltros(app).getByRole("button", { name: /^Vencidas/ });
    const antes = await fila.evaluate((e) => getComputedStyle(e).backgroundColor);
    await fila.hover();
    await expect.poll(() => fila.evaluate((e) => getComputedStyle(e).backgroundColor)).not.toBe(antes);
    // Sigue sin estar «activa»: no lleva el tinte de la marca.
    await expect(fila).toHaveAttribute("aria-pressed", "false");
  });
});
