import type { Page } from "@playwright/test";
import { abrir, expect, test } from "./fixtures";

/**
 * La respuesta que propone la IA aparece en el cuadro del chat con su etiqueta, se puede cambiar o descartar, y nunca se
 * envía sola. El servidor se simula (lo real se prueba en el backend); aquí se prueba lo que ve la persona.
 */
const caja = (page: Page) => page.getByPlaceholder(/Escribe un mensaje|Nota visible/);
const fila = (page: Page, nombre: RegExp) => page.locator('a[href^="/bandeja/"]').filter({ hasText: nombre });
const carlos = /Carlos Andrés Pérez/;
const PROPUESTA = "Hola Carlos, con gusto te ayudo con tu pedido.";

async function prepararChat(page: Page, estado: { propuesta: boolean; descartes: number; envios: number }) {
  // El borrador simulado se devuelve al recargar, como haría el servidor.
  let borrador: string | null = null;
  await page.route(/\/api\/conversations\/[a-z0-9]+$/, async (route) => {
    if (route.request().method() !== "GET") return route.fallback();
    try {
      const res = await route.fetch();
      const json = await res.json();
      if (json?.send) {
        json.send = { canSend: true, reason: null };
        json.window = { applies: true, expiresAt: null, isOpen: true };
        json.draft = borrador;
      }
      await route.fulfill({ response: res, json });
    } catch {
      // La página se cerró con una petición en vuelo.
    }
  });
  // La app guarda en el servidor lo que se escribe (borrador): se simula para no dejar texto en los chats reales.
  await page.route(/\/api\/conversations\/[a-z0-9]+\/draft$/, async (route) => {
    borrador = (route.request().postDataJSON() as { text?: string } | null)?.text || null;
    await route.fulfill({ status: 204 });
  });
  await page.route(/\/api\/ai\/conversations\/[a-z0-9]+\/suggestion$/, async (route) => {
    const metodo = route.request().method();
    if (metodo === "DELETE") {
      estado.descartes += 1;
      estado.propuesta = false;
      return route.fulfill({ status: 204 });
    }
    await route.fulfill({ json: estado.propuesta ? { id: "s-e2e", text: PROPUESTA, model: "mock", source: "TRAINING" } : {} });
  });
  await page.route(/\/api\/conversations\/[a-z0-9]+\/messages$/, async (route) => {
    if (route.request().method() === "POST") estado.envios += 1;
    await route.fallback();
  });
}

async function abrirChat(page: Page) {
  await abrir(page, "/bandeja?vista=todas");
  await fila(page, carlos).click();
  await expect(caja(page)).toBeVisible();
}

test.describe("Respuesta propuesta por Redzy en el chat", () => {
  test("aparece en el cuadro con su etiqueta y no se envía sola", async ({ app }) => {
    const estado = { propuesta: true, descartes: 0, envios: 0 };
    await prepararChat(app, estado);
    await abrirChat(app);
    await expect(app.getByTestId("propuesta-ia")).toContainText("Respuesta propuesta por Redzy");
    await expect(caja(app)).toHaveValue(PROPUESTA);
    expect(estado.envios).toBe(0);
  });

  test("«Descartar» vacía el cuadro y quita la etiqueta", async ({ app }) => {
    const estado = { propuesta: true, descartes: 0, envios: 0 };
    await prepararChat(app, estado);
    await abrirChat(app);
    await expect(caja(app)).toHaveValue(PROPUESTA);
    await app.getByRole("button", { name: "Descartar" }).click();
    await expect(app.getByTestId("propuesta-ia")).toHaveCount(0);
    await expect(caja(app)).toHaveValue("");
    expect(estado.descartes).toBe(1);
  });

  test("si la persona ya escribió algo, la propuesta no le pisa el texto", async ({ app }) => {
    const estado = { propuesta: false, descartes: 0, envios: 0 };
    await prepararChat(app, estado);
    await abrirChat(app);
    const guardado = app.waitForResponse((r) => r.url().includes("/draft") && r.request().method() === "PUT" && r.ok());
    await caja(app).fill("Mi propio texto");
    await guardado;
    estado.propuesta = true;
    await app.reload();
    await expect(caja(app)).toBeVisible();
    await expect(app.getByTestId("propuesta-ia")).toBeVisible();
    await expect(caja(app)).not.toHaveValue(PROPUESTA);
    await caja(app).fill("");
  });

  test("sin propuesta no se ve la etiqueta", async ({ app }) => {
    const estado = { propuesta: false, descartes: 0, envios: 0 };
    await prepararChat(app, estado);
    await abrirChat(app);
    await expect(app.getByTestId("propuesta-ia")).toHaveCount(0);
  });
});

test.describe("Propuesta con archivos", () => {
  test.use({ rol: "propietario" });

  test("muestra lo que también va y deja quitarlo antes de enviar", async ({ app }) => {
    let archivos = [{ id: "f1", name: "catalogo.pdf", kind: "DOCUMENT" }];
    const quitados: string[] = [];
    await prepararChat(app, { propuesta: true, descartes: 0, envios: 0 });
    await app.route(/\/api\/ai\/conversations\/[a-z0-9]+\/suggestion$/, (r) => (r.request().method() === "GET" ? r.fulfill({ json: { id: "s-e2e", text: PROPUESTA, source: "TRAINING", files: archivos } }) : r.fallback()));
    await app.route(/\/api\/ai\/conversations\/[a-z0-9]+\/suggestion\/files\/[a-z0-9]+$/, (r) => {
      quitados.push(r.request().url().split("/").pop()!);
      archivos = [];
      return r.fulfill({ status: 204 });
    });
    await abrirChat(app);
    const chip = app.getByTestId("propuesta-ia-archivo");
    await expect(chip).toContainText("catalogo.pdf");
    await chip.getByRole("button", { name: "No enviar catalogo.pdf" }).click();
    await expect(chip).toHaveCount(0);
    expect(quitados).toEqual(["f1"]);
  });
});

test.describe("Propuesta pedida mientras se escribe", () => {
  test.use({ rol: "propietario" });

  test("lo que la persona escribió mientras Redzy pensaba no sale marcado como la propuesta", async ({ app, isMobile }) => {
    test.skip(isMobile, "En el celular «Sugerir» está en un menú; la lógica es la misma");
    let enviado: Record<string, unknown> | null = null;
    let contestar: () => void = () => undefined;
    const espera = new Promise<void>((r) => (contestar = r));
    await prepararChat(app, { propuesta: false, descartes: 0, envios: 0 });
    let lista = false;
    await app.route(/\/api\/ai\/conversations\/[a-z0-9]+\/suggestion$/, (r) => r.fulfill({ json: lista ? { id: "s-nueva", text: PROPUESTA, source: "BUTTON" } : {} }));
    await app.route(/\/api\/ai\/conversations\/[a-z0-9]+\/suggest$/, async (r) => {
      await espera;
      lista = true;
      await r.fulfill({ json: { id: "s-nueva", text: PROPUESTA, model: "mock" } });
    });
    // El envío se simula: no deja mensajes en los chats reales.
    await app.route(/\/api\/conversations\/[a-z0-9]+\/messages$/, (r) => {
      if (r.request().method() !== "POST") return r.fallback();
      enviado = r.request().postDataJSON() as Record<string, unknown>;
      return r.fulfill({ status: 500, json: { message: "prueba" } });
    });
    await abrirChat(app);
    const boton = app.getByRole("button", { name: /Sugerir/ }).first();
    await boton.click();
    await caja(app).fill("Todavía no te lo puedo pasar");
    contestar();
    await expect(app.getByTestId("propuesta-ia")).toBeVisible();
    await caja(app).press("Enter");
    await expect.poll(() => enviado).toMatchObject({ body: "Todavía no te lo puedo pasar" });
    expect(enviado).not.toHaveProperty("suggestionId");
  });
});

test.describe("Propuesta usada y editada", () => {
  test.use({ rol: "propietario" });

  test("se envía marcada como la propuesta, para que salgan sus archivos", async ({ app }) => {
    let enviado: Record<string, unknown> | null = null;
    await prepararChat(app, { propuesta: true, descartes: 0, envios: 0 });
    // El envío se simula: no deja mensajes en los chats reales.
    await app.route(/\/api\/conversations\/[a-z0-9]+\/messages$/, (r) => {
      if (r.request().method() !== "POST") return r.fallback();
      enviado = r.request().postDataJSON() as Record<string, unknown>;
      return r.fulfill({ status: 500, json: { message: "prueba" } });
    });
    await abrirChat(app);
    await expect(caja(app)).toHaveValue(PROPUESTA);
    await caja(app).fill(`${PROPUESTA} Hoy mismo.`);
    await caja(app).press("Enter");
    await expect.poll(() => enviado).toMatchObject({ suggestionId: "s-e2e" });
  });
});

test.describe("Propuesta de un solo signo", () => {
  test.use({ rol: "propietario" });

  test("se pone en el cuadro sin romper el chat", async ({ app }) => {
    await prepararChat(app, { propuesta: true, descartes: 0, envios: 0 });
    await app.route(/\/api\/ai\/conversations\/[a-z0-9]+\/suggestion$/, (r) => r.fulfill({ json: { id: "s-corta", text: "✅", source: "TRAINING" } }));
    await abrirChat(app);
    await expect(app.getByTestId("propuesta-ia-texto")).toHaveText("✅");
    await expect(caja(app)).toHaveValue("✅");
  });
});
