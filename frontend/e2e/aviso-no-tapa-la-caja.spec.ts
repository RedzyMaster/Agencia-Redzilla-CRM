import type { Locator, Page } from "@playwright/test";
import { abrir, expect, test } from "./fixtures";

/**
 * Los avisos salen abajo a la derecha, donde está la caja de escribir del chat: tapaban «Enviar» y «Enviar la nota de
 * voz», y con el puntero encima no se iban solos. Con un chat abierto deben quedar por encima de la caja.
 */
test.use({
  launchOptions: { args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] },
  permissions: ["microphone"],
});

// PNG de 1x1 píxel.
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");

async function abrirChat(page: Page, { conAyuda = false } = {}) {
  // La ventana de 24 h de los datos de demostración envejece, y un borrador guardado esconde el micrófono.
  await page.route(/\/api\/conversations\/[a-z0-9]+$/, async (route) => {
    if (route.request().method() !== "GET") return route.fallback();
    try {
      const res = await route.fetch();
      const json = await res.json();
      if (json?.send) {
        json.send = { canSend: true, reason: null };
        json.window = { applies: true, expiresAt: null, isOpen: true };
        json.draft = null;
      }
      await route.fulfill({ response: res, json });
    } catch {
      // La página se cerró con una petición en vuelo (fin de la prueba).
    }
  });
  await page.route(/\/api\/conversations\/[a-z0-9]+\/draft$/, (route) => route.fulfill({ status: 200, json: {} }));
  await page.route(/\/api\/conversations\/[a-z0-9]+\/attachments$/, (route) => route.fulfill({ status: 500, json: { message: "Algo falló" } }));
  // Sin los botones flotantes de ayuda, salvo que la prueba mida el aviso contra ellos.
  if (!conAyuda) await page.addInitScript(() => window.localStorage.setItem("redzy.barra", JSON.stringify({ state: { activas: { notificaciones: true, compacto: true, ayuda: false } }, version: 3 })));
  await abrir(page, "/bandeja?vista=todas");
  await page.locator('a[href^="/bandeja/"]').filter({ hasText: /Carlos Andrés Pérez/ }).click();
  await expect(page.getByPlaceholder(/Escribe un mensaje/)).toBeVisible();
}

/** Espera a que el aviso termine de entrar y comprueba que no pisa ni la caja de escribir ni el botón. */
async function noSeSolapan(page: Page, boton: Locator) {
  const aviso = page.locator("[data-sonner-toast]").filter({ hasText: "Algo falló" }).first();
  await expect(aviso).toHaveAttribute("data-mounted", "true");
  await page.waitForTimeout(600);
  const cajaDelAviso = (await aviso.boundingBox())!;
  for (const tapado of [boton, page.getByTestId("zona-de-escribir")]) {
    const caja = (await tapado.boundingBox())!;
    const seSolapan =
      cajaDelAviso.x < caja.x + caja.width && caja.x < cajaDelAviso.x + cajaDelAviso.width && cajaDelAviso.y < caja.y + caja.height && caja.y < cajaDelAviso.y + cajaDelAviso.height;
    expect(seSolapan, `aviso ${JSON.stringify(cajaDelAviso)} sobre ${JSON.stringify(caja)}`).toBe(false);
  }
}

test.describe("Los avisos no tapan la caja de escribir", () => {
  test("al fallar un archivo, «Enviar» sigue libre", async ({ app }) => {
    await abrirChat(app);
    await app.getByLabel("Elegir un archivo").setInputFiles({ name: "foto.png", mimeType: "image/png", buffer: PNG });
    const enviar = app.getByRole("button", { name: "Enviar", exact: true });
    await enviar.click();
    await noSeSolapan(app, enviar);
  });

  test("al fallar una nota de voz, «Enviar la nota de voz» sigue libre", async ({ app }) => {
    await abrirChat(app);
    await app.getByRole("button", { name: "Grabar una nota de voz" }).click();
    await expect(app.getByTestId("grabando-voz")).toBeVisible();
    await app.waitForTimeout(1300);
    await app.getByRole("button", { name: "Terminar la grabación" }).click();
    const enviar = app.getByRole("button", { name: "Enviar la nota de voz" });
    await enviar.click();
    await noSeSolapan(app, enviar);
  });

  test("con «Ayuda» encendida, el aviso tampoco tapa los botones flotantes", async ({ app }) => {
    test.skip(app.viewportSize()!.width < 768, "En el celular no hay botones flotantes");
    await abrirChat(app, { conAyuda: true });
    const ayuda = app.getByTestId("ayuda-flotante");
    await expect(ayuda.getByRole("button", { name: "Repetir el tour" })).toBeVisible();
    await app.getByLabel("Elegir un archivo").setInputFiles({ name: "foto.png", mimeType: "image/png", buffer: PNG });
    await app.getByRole("button", { name: "Enviar", exact: true }).click();
    // Los botones suben y bajan con la caja: se miden cuando el aviso ya terminó de entrar.
    await noSeSolapan(app, ayuda);
  });

  test("fuera del chat, el aviso vuelve abajo del todo", async ({ app }) => {
    await abrirChat(app);
    const desdeAbajo = () => app.evaluate(() => document.documentElement.style.getPropertyValue("--alto-caja-de-escribir"));
    await expect.poll(desdeAbajo).toMatch(/^[1-9]\d*px$/);
    await abrir(app, "/bandeja?vista=todas");
    await expect.poll(desdeAbajo).toBe("");
  });
});
