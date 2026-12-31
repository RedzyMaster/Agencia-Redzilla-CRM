import { abrir, expect, test } from "./fixtures";
import { tituloDeSeccion } from "./ayudas-filtros";

/** Bandeja sin ninguna conversación abierta (solo computador): imagen de Redzy, título y texto nuevos, y sin la pista «Ctrl K». */
test("la pantalla de «Elige una Conversación» muestra a Redzy, el texto nuevo y ya no la pista de Ctrl K", async ({ app }) => {
  test.skip((app.viewportSize()?.width ?? 1280) < 1024, "En el celular no hay pantalla vacía");
  await abrir(app, "/bandeja");
  await expect(app.getByRole("heading", { name: "Elige una Conversación" })).toBeVisible();
  await expect(app.getByText("Redzy ya tiene todo preparado para ti.", { exact: true })).toHaveCSS("font-style", "italic");
  await expect(app.getByText(/Descubre todos los Chats en tu bandeja y utiliza la variedad de recursos/)).toBeVisible();
  await expect(app.getByRole("img", { name: "Redzy, listo para ayudarte" })).toBeVisible();
  await expect(app.getByText("Busca con")).toHaveCount(0);
});

const ancho = (app: import("@playwright/test").Page) => (app.viewportSize()?.width ?? 1280) >= 1280;

test("Escape dentro de un chat vuelve a «Elige una Conversación»", async ({ app }) => {
  test.skip(!ancho(app), "Solo con la columna de filtros y la pantalla vacía (desde 1280 px)");
  await abrir(app, "/bandeja");
  await app.locator('a[href^="/bandeja/"]').first().click();
  await expect(app).toHaveURL(/\/bandeja\/[^/]+/);
  await expect(app.getByRole("button", { name: /ficha/i })).toBeVisible();
  await app.keyboard.press("Escape");
  await expect(app).toHaveURL(/\/bandeja$/);
  await expect(app.getByRole("heading", { name: "Elige una Conversación" })).toBeVisible();
});

test("Compactar en la Bandeja contrae el menú, la columna de filtros (con sus secciones recogidas) y cierra la ficha", async ({ app }) => {
  test.skip(!ancho(app), "Solo con la columna de filtros (desde 1280 px)");
  await abrir(app, "/bandeja");
  await app.locator('a[href^="/bandeja/"]').first().click();
  await expect(app).toHaveURL(/\/bandeja\/[^/]+/);
  // Se abren: la sección «Etapas», el menú lateral y la ficha.
  if ((await tituloDeSeccion(app, "Etapas").getAttribute("aria-expanded")) !== "true") await tituloDeSeccion(app, "Etapas").click();
  await expect(tituloDeSeccion(app, "Etapas")).toHaveAttribute("aria-expanded", "true");
  await app.getByRole("button", { name: "Expandir menú" }).click();
  await expect(app.getByRole("button", { name: "Contraer menú" })).toBeVisible();
  await app.getByRole("button", { name: "Ver ficha" }).click();
  await expect(app.getByRole("button", { name: "Ocultar ficha" })).toBeVisible();
  // Se apaga y se vuelve a encender «Compactar».
  const compactar = app.getByRole("switch", { name: "Compactar" });
  if (await compactar.isChecked()) await compactar.click();
  await compactar.click();
  await expect(app.getByRole("button", { name: "Expandir menú" })).toBeVisible();
  await expect(app.getByRole("button", { name: "Ver ficha" })).toBeVisible();
  // A ambos lados: la columna de filtros también queda en su franja; al abrirla, las secciones siguen recogidas.
  await expect(tituloDeSeccion(app, "Etapas")).toHaveCount(0);
  await app.getByRole("button", { name: "Expandir filtros" }).click();
  for (const t of ["Asesores", "Asignación", "Etiquetas", "Etapas", "Etiquetas del sistema"]) await expect(tituloDeSeccion(app, t)).toHaveAttribute("aria-expanded", "false");
});

test("la pantalla vacía ya no lleva saludo ni resumen de funciones, y «Conversación» va en el color de la marca", async ({ app }) => {
  test.skip((app.viewportSize()?.width ?? 1280) < 1024, "En el celular no hay pantalla vacía");
  await abrir(app, "/bandeja");
  await expect(app.getByRole("heading", { name: "Elige una Conversación" })).toBeVisible();
  await expect(app.getByText(/^Buen(os días|as tardes|as noches)/)).toHaveCount(0);
  await expect(app.getByText("Para atender primero")).toHaveCount(0);
  await expect(app.getByRole("list", { name: "Lo que puedes hacer en tu bandeja" })).toHaveCount(0);
  const color = await app.getByText("Conversación", { exact: true }).evaluate((e) => getComputedStyle(e).color);
  expect(color).not.toBe(await app.getByText("Elige una", { exact: true }).evaluate((e) => getComputedStyle(e).color));
});
