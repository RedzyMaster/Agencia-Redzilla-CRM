import type { Page } from "@playwright/test";
import { abrir, expect, test } from "./fixtures";

/** P1-1: el fondo del chat se elige desde la Bandeja, cambia de verdad detrás de los mensajes y se recuerda. */
const esMovil = (page: Page) => (page.viewportSize()?.width ?? 1280) < 768;
const imagenDelChat = (page: Page) => page.locator("div.chat-pattern").first().evaluate((el) => getComputedStyle(el).backgroundImage);
const colorDelChat = (page: Page) => page.locator("div.chat-pattern").first().evaluate((el) => getComputedStyle(el).backgroundColor);

/** La tuerca abre el panel con «Fondo del chat» a la vista (y, para quien administra, el botón «Tiempos de respuesta»). */
async function abrirPanel(page: Page, seccion: "Fondo del chat") {
  const panel = page.getByRole("dialog", { name: "Configuración de la bandeja" });
  if (!(await panel.isVisible())) await page.getByRole("button", { name: "Configuración de la bandeja" }).click();
  await expect(panel).toBeVisible();
  await expect(panel.getByRole("heading", { name: seccion })).toBeVisible();
  return panel;
}
async function elegir(page: Page, nombre: string) {
  const panel = await abrirPanel(page, "Fondo del chat");
  await panel.getByRole("button", { name: nombre, exact: true }).click();
}

test.describe("Fondo del chat", () => {
  test("cada fondo cambia lo que se ve detrás de los mensajes y se recuerda al recargar", async ({ app }) => {
    test.skip(esMovil(app), "En el celular la lista y el chat son pantallas separadas: se elige en la lista y se ve en el chat");
    test.setTimeout(90_000);
    await abrir(app, "/bandeja?vista=todas");
    await app.locator('a[href^="/bandeja/"]').first().click();
    await expect(app.locator("div.chat-pattern").first()).toBeVisible();

    // De fábrica entra «Por Defecto», con el patrón de dibujos.
    await expect(app.locator("html")).toHaveAttribute("data-fondo", "defecto");
    await expect.poll(() => imagenDelChat(app)).toContain("/fondos/patron-");
    await elegir(app, "Puntos");
    await expect.poll(() => imagenDelChat(app)).toContain("radial-gradient");
    const puntos = await imagenDelChat(app);

    await elegir(app, "Liso");
    await expect(app.locator("html")).toHaveAttribute("data-fondo", "liso");
    await expect.poll(() => imagenDelChat(app)).toBe("none");

    const colorLiso = await colorDelChat(app);
    await elegir(app, "Color Marca");
    await expect.poll(() => colorDelChat(app)).not.toBe(colorLiso);
    await expect.poll(() => imagenDelChat(app)).toBe("none");

    await elegir(app, "Beige");
    await expect.poll(() => colorDelChat(app)).not.toBe(colorLiso);
    const colorBeige = await colorDelChat(app);
    expect(colorBeige).toBeTruthy();
    await elegir(app, "Por Defecto");
    await expect(app.locator("html")).toHaveAttribute("data-fondo", "defecto");
    await expect.poll(() => imagenDelChat(app)).toContain("/fondos/patron-");

    await elegir(app, "Ondas");
    await expect.poll(() => imagenDelChat(app)).toContain("radial-gradient");
    expect(await imagenDelChat(app)).not.toBe(puntos);

    await elegir(app, "Ondas");

    await app.reload();
    // Al recargar la web pide renovar la sesión antes de dibujar la aplicación: se le da margen.
    await expect(app.locator("html")).toHaveAttribute("data-fondo", "ondas", { timeout: 20_000 });
    await elegir(app, "Puntos");
    await expect(app.locator("html")).toHaveAttribute("data-fondo", "puntos");
  });

  test("la tuerca muestra de una vez el fondo del chat, sin ocupado, densidad ni avisos", async ({ app }) => {
    await abrir(app, "/bandeja?vista=todas");
    await app.getByRole("button", { name: "Configuración de la bandeja" }).click();
    const panel = app.getByRole("dialog", { name: "Configuración de la bandeja" });
    await expect(panel.getByRole("heading", { name: "Fondo del chat" })).toBeVisible();
    for (const nombre of ["Por Defecto", "Liso", "Puntos", "Beige", "Color Marca", "Ondas", "Personalización", "Mi Imagen"]) {
      await expect(panel.getByRole("button", { name: nombre, exact: true })).toBeVisible();
    }
    await expect(panel.getByRole("switch", { name: "Ocupado" })).toHaveCount(0);
    await expect(panel.getByText("Densidad de la lista")).toHaveCount(0);
    await expect(panel.getByRole("button", { name: /^Avisos/ })).toHaveCount(0);
    await expect(panel.getByRole("radio")).toHaveCount(0);
    await app.keyboard.press("Escape");
  });

  test("con una imagen propia, «Quitar» se lee entero y la quita", async ({ app }) => {
    test.skip(esMovil(app), "Basta con comprobarlo en escritorio");
    await abrir(app, "/bandeja?vista=todas");
    const panel = await abrirPanel(app, "Fondo del chat");
    const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
    await app.locator('input[type="file"][aria-label="Subir imagen de fondo"]').setInputFiles({ name: "fondo.png", mimeType: "image/png", buffer: png });
    const quitar = panel.getByRole("button", { name: "Quitar mi imagen" });
    await expect(quitar).toBeVisible();
    await expect(quitar).toHaveText("Quitar");
    const caja = (await quitar.boundingBox())!;
    const marco = (await panel.boundingBox())!;
    expect(caja.x + caja.width).toBeLessThanOrEqual(marco.x + marco.width);
    await quitar.click();
    await expect(panel.getByRole("button", { name: "Quitar mi imagen" })).toHaveCount(0);
    await app.keyboard.press("Escape");
  });

  test("un color propio pinta el fondo del chat y se recuerda al recargar", async ({ app }) => {
    test.skip(esMovil(app), "En el celular la lista y el chat son pantallas separadas");
    await abrir(app, "/bandeja?vista=todas");
    await app.locator('a[href^="/bandeja/"]').first().click();
    await expect(app.locator("div.chat-pattern").first()).toBeVisible();
    const panel = await abrirPanel(app, "Fondo del chat");
    await panel.getByLabel("Código del color de fondo").fill("#336699");
    await expect(app.locator("html")).toHaveAttribute("data-fondo", "color");
    await expect.poll(() => colorDelChat(app)).toBe("rgb(51, 102, 153)");
    await expect.poll(() => imagenDelChat(app)).toBe("none");
    await app.reload();
    await expect(app.locator("html")).toHaveAttribute("data-fondo", "color", { timeout: 20_000 });
    await expect.poll(() => colorDelChat(app)).toBe("rgb(51, 102, 153)");
    await elegir(app, "Puntos");
  });

  test("los controles de color: «Tono» y «Claridad» cambian el color, y «Mi Imagen» es la última muestra", async ({ app }) => {
    await abrir(app, "/bandeja?vista=todas");
    const panel = await abrirPanel(app, "Fondo del chat");
    await expect(panel.getByRole("heading", { name: "Fondo del Chat", exact: true })).toBeVisible();
    await expect(panel.getByText("Imagen propia")).toHaveCount(0);
    const muestras = panel.getByRole("button", { name: /^(Por Defecto|Liso|Puntos|Beige|Color Marca|Ondas|Personalización|Mi Imagen)$/ });
    await expect(muestras.last()).toHaveAccessibleName("Mi Imagen");
    const codigo = panel.getByLabel("Código del color de fondo");
    await codigo.fill("#336699");
    await expect(panel.getByLabel("Tono del color")).toBeHidden();
    await panel.getByRole("button", { name: "Ajustar el color" }).click();
    await expect(panel.getByLabel("Tono del color")).toBeVisible();
    const antes = await codigo.inputValue();
    await panel.getByLabel("Tono del color").fill("20");
    await expect.poll(() => codigo.inputValue()).not.toBe(antes);
    const conTono = await codigo.inputValue();
    await panel.getByLabel("Claridad del color").fill("90");
    await expect.poll(() => codigo.inputValue()).not.toBe(conTono);
    await expect(panel.getByRole("button", { name: /^Subir mi imagen/ })).toBeVisible();
    // Se deja como estaba (Beige) con el panel todavía abierto.
    await panel.getByRole("button", { name: "Beige", exact: true }).click();
    await app.keyboard.press("Escape");
  });

  test("un código de color que no vale no cambia el fondo", async ({ app }) => {
    await abrir(app, "/bandeja?vista=todas");
    const antes = await app.locator("html").getAttribute("data-fondo");
    const panel = await abrirPanel(app, "Fondo del chat");
    await panel.getByLabel("Código del color de fondo").fill("#12");
    await expect(app.locator("html")).toHaveAttribute("data-fondo", antes ?? "defecto");
  });

  test("sin ningún chat abierto no se pinta el fondo del chat: solo se ve dentro de una conversación", async ({ app }) => {
    test.skip(esMovil(app), "En el celular no hay pantalla vacía");
    await abrir(app, "/bandeja");
    await expect(app.getByText("Elige una Conversación")).toBeVisible();
    await expect(app.locator("div.chat-pattern")).toHaveCount(0);
  });
});
