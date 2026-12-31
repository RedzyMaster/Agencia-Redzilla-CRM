import type { Page } from "@playwright/test";
import { abrir, expect, test } from "./fixtures";

/**
 * «Embudo de Ventas» en la ficha: un bloque por cada embudo en el que está la persona, con sus etapas en vertical.
 * Una persona puede estar en varios embudos. Embudos y perfil se simulan en el navegador para no depender de datos sembrados.
 */
const filas = (page: Page) => page.locator('a[href^="/bandeja/"]');
const fichaDe = (page: Page) => page.getByRole("complementary", { name: "Ficha del contacto" });

async function abrirFicha(page: Page) {
  const ver = page.getByRole("button", { name: "Ver ficha" });
  const hayChat = ver.or(page.getByRole("button", { name: "Ocultar ficha" }));
  if (!/\/bandeja\/[^/]+/.test(page.url())) await filas(page).first().click();
  await expect(hayChat).toBeVisible();
  if (await ver.isVisible()) await ver.click();
  await expect(fichaDe(page)).toBeVisible();
}

const etapa = (pipelineId: string, id: string, name: string, position: number, kind: "OPEN" | "WON" | "LOST" = "OPEN") => ({ id, pipelineId, name, position, probability: 10, staleDays: 7, kind, isQualified: false, color: null });

const VENTAS = {
  id: "pv",
  name: "Ventas",
  isDefault: true,
  stages: [etapa("pv", "pv-1", "Nuevo", 0), etapa("pv", "pv-2", "En conversación", 1), etapa("pv", "pv-3", "Interesado", 2), etapa("pv", "pv-4", "Cliente", 3, "WON"), etapa("pv", "pv-5", "Perdido", 4, "LOST")],
};
const SOPORTE = {
  id: "ps",
  name: "Soporte",
  isDefault: false,
  stages: [etapa("ps", "ps-1", "Abierto", 0), etapa("ps", "ps-2", "En curso", 1), etapa("ps", "ps-3", "Resuelto", 2, "WON")],
};

function oportunidad(embudo: typeof VENTAS, stageIndex: number, extra: Record<string, unknown> = {}) {
  const stage = embudo.stages[stageIndex];
  const ahora = new Date().toISOString();
  return { id: `op-${embudo.id}`, pipelineId: embudo.id, stageId: stage.id, personId: "x", conversationId: null, ownerId: null, title: "Caso", value: 0, currency: "COP", score: null, stageEnteredAt: ahora, closedAt: null, lostReason: null, createdAt: ahora, updatedAt: ahora, stage, ...extra };
}

/** Embudos de la cuenta y oportunidades de la persona: se le contesta al navegador, lo demás sigue siendo real. */
async function conEmbudos(page: Page, embudos: (typeof VENTAS)[], oportunidades: Record<string, unknown>[]) {
  await page.route(/\/api\/pipeline$/, (route) => (route.request().method() === "GET" ? route.fulfill({ json: embudos }) : route.fallback()));
  await page.route(/\/api\/contacts\/[^/]+$/, async (route) => {
    if (route.request().method() !== "GET") return route.fallback();
    // Al terminar la prueba la página se cierra, y un perfil que aún se estaba pidiendo ya no tiene a quién contestar.
    try {
      const res = await route.fetch();
      const perfil = (await res.json()) as { opportunities: unknown[] };
      await route.fulfill({ response: res, json: { ...perfil, opportunities: oportunidades } });
    } catch (e) {
      if (!/disposed|closed|aborted/i.test(String(e))) throw e;
    }
  });
}

const tarjeta = (page: Page) => fichaDe(page).getByTestId("etapa-actual");

test.describe("Ficha: tarjeta «Etapa actual» (el bloque «Embudo de Ventas» está oculto por ahora)", () => {
  test("muestra la etapa actual y su avance; el bloque «Embudo de Ventas» no aparece", async ({ app }) => {
    await conEmbudos(app, [VENTAS], [oportunidad(VENTAS, 2)]);
    await abrir(app, "/bandeja?vista=todas");
    await abrirFicha(app);
    await expect(tarjeta(app)).toContainText("Interesado");
    await expect(tarjeta(app)).toContainText("3 de 5");
    await expect(tarjeta(app).getByRole("button", { name: "Actualizar etapa" })).toContainText("Actualizar");
    await expect(fichaDe(app).getByRole("button", { name: "Embudo de Ventas" })).toHaveCount(0);
    await expect(fichaDe(app).getByText(/Oportunidad y notas/i)).toHaveCount(0);
    // Las notas siguen en su propio bloque.
    await expect(fichaDe(app).getByPlaceholder("Escribe una nota interna…")).toBeVisible();
  });

  test("«Actualizar» lista todas las etapas, también Ganado y Perdido, y mover una abierta cambia la oportunidad", async ({ app }) => {
    await conEmbudos(app, [VENTAS], [oportunidad(VENTAS, 0)]);
    let enviado: { url: string; body: Record<string, unknown> } | undefined;
    await app.route(/\/api\/pipeline\/opportunities\/[^/]+\/stage$/, async (route) => {
      enviado = { url: route.request().url(), body: route.request().postDataJSON() };
      await route.fulfill({ json: oportunidad(VENTAS, 1) });
    });
    await abrir(app, "/bandeja?vista=todas");
    await abrirFicha(app);
    await tarjeta(app).getByRole("button", { name: "Actualizar etapa" }).click();
    for (const nombre of ["En conversación", "Interesado", "Cliente", "Perdido"]) await expect(app.getByRole("menuitem", { name: nombre })).toBeVisible();
    await app.getByRole("menuitem", { name: "En conversación" }).click();
    await expect.poll(() => enviado?.body).toMatchObject({ stageId: "pv-2" });
    expect(enviado!.url).toMatch(/\/opportunities\/op-pv\/stage$/);
  });

  test("elegir Ganado pide los datos de la venta antes de mover", async ({ app }) => {
    await conEmbudos(app, [VENTAS], [oportunidad(VENTAS, 2)]);
    let movimientos = 0;
    await app.route(/\/api\/pipeline\/opportunities\/[^/]+\/stage$/, (route) => {
      movimientos++;
      return route.fulfill({ json: oportunidad(VENTAS, 3) });
    });
    await abrir(app, "/bandeja?vista=todas");
    await abrirFicha(app);
    await tarjeta(app).getByRole("button", { name: "Actualizar etapa" }).click();
    await app.getByRole("menuitem", { name: "Cliente" }).click();
    await expect(app.getByText("🎉 ¡Venta ganada!")).toBeVisible();
    expect(movimientos).toBe(0);
  });

  test("elegir Perdido pide el motivo antes de mover", async ({ app }) => {
    await conEmbudos(app, [VENTAS], [oportunidad(VENTAS, 1)]);
    let movimientos = 0;
    await app.route(/\/api\/pipeline\/opportunities\/[^/]+\/stage$/, (route) => {
      movimientos++;
      return route.fulfill({ json: oportunidad(VENTAS, 4) });
    });
    await abrir(app, "/bandeja?vista=todas");
    await abrirFicha(app);
    await tarjeta(app).getByRole("button", { name: "Actualizar etapa" }).click();
    await app.getByRole("menuitem", { name: "Perdido" }).click();
    await expect(app.getByRole("dialog")).toBeVisible();
    expect(movimientos).toBe(0);
  });

  test("sin ningún embudo la tarjeta no aparece", async ({ app }) => {
    await conEmbudos(app, [VENTAS], []);
    await abrir(app, "/bandeja?vista=todas");
    await abrirFicha(app);
    await expect(tarjeta(app)).toHaveCount(0);
  });
});

test.describe("Ficha: tarjeta «Etapa actual» con rol de solo lectura", () => {
  test.use({ rol: "observador" });

  test("se ve la etapa pero no se puede actualizar", async ({ app }) => {
    await conEmbudos(app, [VENTAS, SOPORTE], [oportunidad(VENTAS, 1)]);
    await abrir(app, "/bandeja?vista=todas");
    await abrirFicha(app);
    await expect(tarjeta(app)).toContainText("En conversación");
    await expect(tarjeta(app).getByRole("button", { name: "Actualizar etapa" })).toHaveCount(0);
  });
});
