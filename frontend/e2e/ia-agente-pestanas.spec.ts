import { abrir, expect, test } from "./fixtures";

/**
 * La sección «Agente de IA» ordenada en pestañas, con los dos roles claros: la IA que atiende al cliente (chatbot) y la que
 * trabaja por dentro. Cada pestaña muestra una sola cosa. El servidor es el de pruebas; aquí se mira la organización.
 */
const PESTANAS = ["Agentes", "Aprendizaje", "Tu IA", "Consumo"];

test.describe("Agente de IA en pestañas (dueño)", () => {
  test.use({ rol: "propietario" });

  test("muestra las cuatro pestañas en orden y abre en «Agentes»", async ({ app }) => {
    await abrir(app, "/agente-ia");
    const pestanas = app.getByRole("tablist", { name: "Secciones de Redzy" }).getByRole("tab");
    await expect(pestanas).toHaveText(PESTANAS);
    await expect(app.getByRole("tab", { name: "Agentes" })).toHaveAttribute("aria-selected", "true");
  });

  test("cada pestaña muestra lo suyo y no lo de las demás", async ({ app }) => {
    await abrir(app, "/agente-ia");
    await expect(app.getByTestId("agente-fila").first()).toBeVisible();
    await expect(app.getByTestId("entrenamiento")).toHaveCount(0);

    await app.getByRole("tab", { name: "Aprendizaje" }).click();
    await expect(app.getByTestId("entrenamiento")).toBeVisible();
    await expect(app.getByTestId("aprendizaje-interno")).toContainText("lee todas las conversaciones");
    await expect(app.getByTestId("agente-fila")).toHaveCount(0);

    await app.getByRole("tab", { name: "Consumo" }).click();
    await expect(app.getByTestId("consumo-ia")).toBeVisible();
    await expect(app.getByRole("heading", { name: "Consumo del mes" })).toBeHidden();
    await expect(app.getByTestId("entrenamiento")).toHaveCount(0);
  });

  test("la pestaña queda en la dirección y abrir esa dirección la muestra directamente", async ({ app }) => {
    await abrir(app, "/agente-ia");
    await app.getByRole("tab", { name: "Consumo" }).click();
    await expect(app).toHaveURL(/pestana=consumo/);
    await abrir(app, "/agente-ia?pestana=aprendizaje");
    await expect(app.getByRole("tab", { name: "Aprendizaje" })).toHaveAttribute("aria-selected", "true");
  });

  test("una pestaña desconocida cae en «Agentes», también las que ya no existen", async ({ app }) => {
    for (const vieja of ["inventada", "atencion", "resumen"]) {
      await abrir(app, `/agente-ia?pestana=${vieja}`);
      await expect(app.getByRole("tab", { name: "Agentes" })).toHaveAttribute("aria-selected", "true");
    }
  });

  test("cambiar el tope mensual y guardar lo envía", async ({ app }) => {
    await abrir(app, "/agente-ia?pestana=consumo");
    let enviado: unknown = null;
    await app.route(/\/api\/ai\/config$/, async (r) => {
      if (r.request().method() !== "PUT") return r.fallback();
      enviado = r.request().postDataJSON();
      await r.fulfill({ json: {} });
    });
    await app.getByTestId("avanzado-consumo").locator("summary").click();
    await app.getByLabel("Tope mensual (USD)").fill("9");
    await app.getByRole("button", { name: "Guardar cambios" }).click();
    await expect.poll(() => enviado).toMatchObject({ monthlyBudgetUsd: 9 });
  });

  test("«Guardar cambios» del encabezado solo está donde hay algo que guardar", async ({ app }) => {
    await abrir(app, "/agente-ia?pestana=consumo");
    await expect(app.getByRole("button", { name: "Guardar cambios" })).toBeDisabled();
    await app.getByRole("tab", { name: "Aprendizaje" }).click();
    await expect(app.getByRole("button", { name: "Guardar cambios" })).toHaveCount(0);
  });
});

test.describe("Agente de IA en pestañas (gerente y asesor)", () => {
  test.describe("gerente", () => {
    test.use({ rol: "gerente" });

    test("ve las pestañas menos «Tu IA»", async ({ app }) => {
      await abrir(app, "/agente-ia");
      await expect(app.getByRole("tablist", { name: "Secciones de Redzy" }).getByRole("tab")).toHaveText(PESTANAS.filter((p) => p !== "Tu IA"));
    });
  });

  test.describe("asesor", () => {
    test.use({ rol: "asesor" });

    test("ve solo el entrenamiento, sin pestañas", async ({ app }) => {
      await abrir(app, "/agente-ia");
      await expect(app.getByTestId("entrenamiento")).toBeVisible();
      await expect(app.getByRole("tablist", { name: "Secciones de Redzy" })).toHaveCount(0);
    });
  });
});
