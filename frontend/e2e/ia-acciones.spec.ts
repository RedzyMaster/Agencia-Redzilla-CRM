import type { Page } from "@playwright/test";
import { abrir, desplazamientoHorizontal, expect, test } from "./fixtures";

/** Lo que Redzy puede hacer en el CRM, visto en la pantalla. Lo que pasa en el servidor se prueba en el backend. */
const fila = (page: Page, nombre: RegExp) => page.locator('a[href^="/bandeja/"]').filter({ hasText: nombre });
const chatDe = async (page: Page) => {
  await abrir(page, "/bandeja?vista=todas");
  await fila(page, /Carlos Andrés Pérez/).click();
};

test.describe("Acciones del agente", () => {
  test.use({ rol: "propietario" });

  test("vienen apagadas, se encienden, se guardan y la prueba dice qué haría", async ({ app }, info) => {
    await abrir(app, "/agente-ia");
    await app.getByTestId("agente-fila").first().click();
    const tarjeta = app.getByTestId("que-puede-hacer");
    const interruptor = tarjeta.getByRole("switch", { name: "Crear un recordatorio" });
    const guardar = app.getByRole("button", { name: "Guardar cambios" });
    await expect(guardar).toBeVisible();
    // Una corrida cortada pudo dejarlo encendido.
    if (await interruptor.isChecked()) {
      await interruptor.click();
      await guardar.click();
      await expect(guardar).toBeDisabled();
    }
    await expect(interruptor).not.toBeChecked();
    await expect(tarjeta.getByRole("switch")).toHaveCount(5);

    await interruptor.click();
    await guardar.click();
    await expect(guardar).toBeDisabled();
    await app.reload();
    await expect(interruptor).toBeChecked();
    expect(await desplazamientoHorizontal(app)).toBe(0);
    await app.screenshot({ path: `e2e/capturas/ia-acciones/${info.project.name}-agente.png`, fullPage: true });
    // Se deja como estaba.
    await interruptor.click();
    await guardar.click();
    await expect(guardar).toBeDisabled();

    await app.route(/\/api\/ai\/agents\/[^/]+\/preview$/, (r) => r.fulfill({ json: { reply: "Claro", sent: "Llámame mañana", handoff: false, handoffReason: null, actions: ["Crear un recordatorio para el 2027-01-06 a las 09:00: Llamar"] } }));
    await app.getByRole("textbox", { name: "Mensaje de prueba" }).fill("Llámame mañana");
    await app.getByTestId("chat-de-prueba").getByRole("button", { name: "Enviar", exact: true }).click();
    await expect(app.getByTestId("haria")).toHaveText("Haría: Crear un recordatorio para el 2027-01-06 a las 09:00: Llamar", { timeout: 20_000 });
  });

  test("la propuesta dice qué hará si se envía", async ({ app }, info) => {
    await app.route(/\/api\/conversations\/[a-z0-9]+\/draft$/, (r) => r.fulfill({ status: 204 }));
    await app.route(/\/api\/ai\/conversations\/[a-z0-9]+\/suggestion$/, (r) => r.fulfill({ json: { id: "s-1", text: "¡Claro!", model: "mock", source: "TRAINING", actions: ["Anotar la ciudad: Cali"] } }));
    await chatDe(app);
    await expect(app.getByTestId("propuesta-ia-acciones")).toContainText("Anotar la ciudad: Cali");
    expect(await desplazamientoHorizontal(app)).toBe(0);
    await app.screenshot({ path: `e2e/capturas/ia-acciones/${info.project.name}-propuesta.png` });
  });

  test("la nota de una acción se puede deshacer, y dice por qué si no se pudo", async ({ app }, info) => {
    let intentos = 0;
    await app.route(/\/api\/conversations\/[a-z0-9]+\/messages(\?.*)?$/, async (route) => {
      if (route.request().method() !== "GET") return route.fallback();
      const res = await route.fetch();
      const lista = await res.json();
      const nota = { id: "nota-accion", conversationId: lista[0].conversationId, direction: "OUTBOUND", senderType: "AI", senderUserId: null, type: "NOTE", body: "🤖 Anotó la ciudad: Cali", mediaUrl: null, payload: { kind: "ai-action", undone: false }, status: "SENT", createdAt: new Date().toISOString() };
      await route.fulfill({ response: res, json: [...lista, nota] });
    });
    await app.route(/\/actions\/nota-accion\/undo$/, (r) => (intentos++ ? r.fulfill({ json: { undone: true } }) : r.fulfill({ status: 409, json: { message: "No se deshizo: alguien lo cambió después" } })));
    await chatDe(app);
    const boton = app.getByRole("button", { name: "Deshacer" });
    await boton.click();
    await expect(app.getByText("No se deshizo: alguien lo cambió después")).toBeVisible();
    await app.screenshot({ path: `e2e/capturas/ia-acciones/${info.project.name}-nota.png` });
    await boton.click();
    await expect(app.getByText("Deshecho", { exact: true })).toBeVisible();
    await expect(boton).toHaveCount(0);
  });
});
