import { abrir, expect, test } from "./fixtures";

/**
 * Barras de la Bandeja: «Compactar» y «Ayuda» entran apagadas de fábrica; en la Bandeja el menú lateral siempre entra contraído, la ficha del
 * contacto entra cerrada y de los filtros solo Atención y Etiquetas entran abiertos. Lo que la persona abra o cierre se recuerda.
 */
const escritorio = (ancho: number | undefined) => (ancho ?? 1280) >= 1280;
const menuLateral = (page: import("@playwright/test").Page) => page.locator("aside").first();
const botonFicha = (page: import("@playwright/test").Page) => page.getByRole("button", { name: /^(Ver|Ocultar) ficha$/ });

/** Las pruebas parten con «Compactar» y «Ayuda» encendidas; estas piden lo que entra de fábrica (la bandera «e2e.barra-de-fabrica»). */
test.describe("Barras de fábrica: Compactar y Ayuda entran apagadas", () => {
  test.skip(({ viewport }) => !escritorio(viewport?.width), "Solo en pantallas de escritorio");
  test.beforeEach(async ({ app }) => {
    await app.addInitScript(() => window.localStorage.setItem("e2e.barra-de-fabrica", "1"));
  });

  test("«Compactar» y «Ayuda» entran apagadas y no hay botones flotantes; las notificaciones, encendidas", async ({ app }) => {
    await abrir(app, "/bandeja");
    await expect(app.getByRole("switch", { name: "Compactar" })).not.toBeChecked();
    await expect(app.getByRole("switch", { name: "Ayuda" })).not.toBeChecked();
    await expect(app.getByRole("switch", { name: "Notificaciones" })).toBeChecked();
    await expect(app.getByTestId("ayuda-flotante")).toHaveCount(0);
  });

  test("en la Bandeja el menú entra siempre contraído, aunque «Compactar» esté apagado, y un botón lo abre mientras se está ahí", async ({ app }) => {
    await abrir(app, "/bandeja");
    expect((await menuLateral(app).boundingBox())!.width).toBeLessThan(100);
    await app.getByRole("button", { name: "Expandir menú" }).click();
    await expect.poll(async () => (await menuLateral(app).boundingBox())!.width).toBeGreaterThan(200);
    // Al salir y volver a entrar a la Bandeja, vuelve contraído.
    await app.goto("/inicio");
    await expect(app.locator("main").first()).toBeVisible();
    await app.goto("/bandeja");
    await expect(app.locator("main").first()).toBeVisible();
    await expect.poll(async () => (await menuLateral(app).boundingBox())!.width).toBeLessThan(100);
  });

  test("fuera de la Bandeja «Compactar» contrae el menú y, apagado, lo abre", async ({ app }) => {
    await abrir(app, "/inicio");
    await app.getByRole("switch", { name: "Compactar" }).click();
    await expect.poll(async () => (await menuLateral(app).boundingBox())!.width).toBeLessThan(100);
    await app.getByRole("switch", { name: "Compactar" }).click();
    await expect.poll(async () => (await menuLateral(app).boundingBox())!.width).toBeGreaterThan(200);
  });
});

test.describe("Bandeja: barras", () => {
  test.skip(({ viewport }) => !escritorio(viewport?.width), "Solo en pantallas de escritorio");

  test("«Ayuda» muestra u oculta los tres botones flotantes (Soporte, Redzy y Tour) y se recuerda", async ({ app }) => {
    await abrir(app, "/bandeja");
    const flotantes = app.getByTestId("ayuda-flotante");
    const ayuda = app.getByRole("switch", { name: "Ayuda" });
    // Las pruebas parten con «Ayuda» encendida: los tres botones están abajo a la derecha.
    await expect(ayuda).toBeChecked();
    await expect(flotantes.getByRole("link", { name: "Soporte por WhatsApp" })).toBeVisible();
    await expect(flotantes.getByRole("button", { name: "Redzy, tu asistente" })).toBeVisible();
    await expect(flotantes.getByRole("button", { name: "Repetir el tour" })).toBeVisible();
    const caja = (await flotantes.boundingBox())!;
    expect(caja.x).toBeGreaterThan(app.viewportSize()!.width / 2);
    expect(caja.y).toBeGreaterThan(app.viewportSize()!.height / 2);
    // En la barra de arriba, la Ayuda va a la derecha de Notificaciones y Compactar.
    const compactar = (await app.getByRole("switch", { name: "Compactar" }).boundingBox())!;
    expect((await ayuda.boundingBox())!.x).toBeGreaterThan(compactar.x);
    // Apagada, no se muestran, ni siquiera al recargar.
    await ayuda.click();
    // Al apagar hacen la entrada al revés y después se quitan.
    await expect.poll(() => flotantes.locator(".ayuda-item").first().evaluate((e) => getComputedStyle(e).animationName)).toBe("ayuda-sale");
    await expect(flotantes).toHaveCount(0);
    await app.reload();
    await expect(app.getByRole("switch", { name: "Ayuda" })).not.toBeChecked();
    await expect(app.getByTestId("ayuda-flotante")).toHaveCount(0);
    // Y se vuelven a encender.
    await app.getByRole("switch", { name: "Ayuda" }).click();
    await expect(app.getByTestId("ayuda-flotante")).toBeVisible();
  });

  test("los botones flotantes entran animados, uno tras otro, y reaccionan al pasar el mouse y al presionar", async ({ app }) => {
    await abrir(app, "/bandeja");
    const flotantes = app.getByTestId("ayuda-flotante");
    // Entrada: cada botón lleva la animación con su propio retardo (de abajo hacia arriba).
    const retardos = await flotantes.locator(".ayuda-item").evaluateAll((els) => els.map((e) => ({ animacion: getComputedStyle(e).animationName, retardo: getComputedStyle(e).animationDelay })));
    expect(retardos).toHaveLength(3);
    for (const r of retardos) expect(r.animacion).toBe("ayuda-entra");
    expect(new Set(retardos.map((r) => r.retardo)).size).toBe(3);
    // Tamaño: 58 px.
    const redzy = flotantes.getByRole("button", { name: "Redzy, tu asistente" });
    await expect(redzy).toBeVisible();
    await app.waitForTimeout(1600); // que termine de entrar
    const reposo = (await redzy.boundingBox())!;
    expect(Math.round(reposo.width)).toBe(58);
    // Hover: crece y sale su nombre.
    await redzy.hover();
    await expect.poll(async () => (await redzy.boundingBox())!.width).toBeGreaterThan(reposo.width + 3);
    await expect.poll(() => redzy.locator("span[aria-hidden]").last().evaluate((e) => getComputedStyle(e).opacity)).toBe("1");
    // Presionado (active): se encoge por debajo del tamaño de reposo.
    await app.mouse.down();
    await expect.poll(async () => (await redzy.boundingBox())!.width).toBeLessThan(reposo.width);
    await app.mouse.up();
  });

  test("«Tour» repite el recorrido", async ({ app }) => {
    await abrir(app, "/bandeja");
    await app.getByRole("button", { name: "Repetir el tour" }).click();
    await expect(app.getByTestId("tour-tarjeta")).toBeVisible();
    // El ícono de la tarjeta es el del paso (en «Bandeja», el mismo de la bandeja del menú) y no la mascota de siempre.
    await expect(app.getByTestId("tour-tarjeta").getByTestId("tour-icono")).toBeVisible();
    await expect(app.getByTestId("tour-tarjeta").locator("img")).toHaveCount(0);
  });

  test("la ficha entra cerrada y, si se abre, se queda abierta al recargar", async ({ app }) => {
    await abrir(app, "/bandeja?vista=todas");
    await app.locator('a[href^="/bandeja/"]').first().click();
    await expect(botonFicha(app)).toHaveAccessibleName("Ver ficha");
    await botonFicha(app).click();
    await expect(botonFicha(app)).toHaveAccessibleName("Ocultar ficha");
    await app.reload();
    await expect(botonFicha(app)).toHaveAccessibleName("Ocultar ficha");
    await botonFicha(app).click();
    await app.reload();
    await expect(botonFicha(app)).toHaveAccessibleName("Ver ficha");
  });
});
