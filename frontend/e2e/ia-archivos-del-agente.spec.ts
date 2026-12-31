import { abrir, desplazamientoHorizontal, expect, test } from "./fixtures";

/** La pantalla nueva del agente con Redzy, y subir y quitar un archivo que se sabe. Contra el servidor real, con un texto (no usa IA). */
test.describe("Archivos del agente", () => {
  test.use({ rol: "propietario" });

  test("dice por qué no se pudo leer, qué no cabe, y un archivo leído cuenta como «qué debe saber»", async ({ app }) => {
    const agente = { id: "a1", name: "Ventas", state: "OFF", channelIds: [], testPhones: [], instructions: "Vende", tone: null, knowledgeBase: "", qualificationCriteria: [], replyDelaySeconds: 8, readFiles: 1 };
    const archivo = (id: string, extra: Record<string, unknown>) => ({ id, name: `${id}.pdf`, kind: "DOCUMENT", sizeBytes: 10, status: "READY", readError: null, left: null, ...extra });
    await app.route(/\/api\/ai\/agents$/, (r) => r.fulfill({ json: [agente] }));
    await app.route(/\/api\/ai\/agents\/a1\/files$/, (r) => r.fulfill({ json: [archivo("roto", { status: "FAILED", readError: "Redzy agotó su tope de hoy" }), archivo("sobra", { left: "OUT" })] }));
    await abrir(app, "/agente-ia?agente=a1");
    await expect(app.getByTestId("cabecera-agente").getByText("Falta: dónde responde")).toBeVisible();
    await expect(app.getByRole("progressbar", { name: "Avance del agente" })).toHaveAttribute("aria-valuenow", "2");
    const zona = app.getByTestId("archivos-del-agente");
    if (!(await zona.isVisible())) await app.getByTestId("paso-2").locator("summary").click();
    await expect(zona.getByText("Redzy agotó su tope de hoy")).toBeVisible();
    await expect(zona.getByRole("button", { name: "Volver a leer roto.pdf" })).toBeVisible();
    await expect(zona.getByText("Leído, pero no cabe: la IA no lo usa. Quita otro archivo")).toBeVisible();
  });

  test("subir un texto, verlo leído y quitarlo", async ({ app }, info) => {
    await abrir(app, "/agente-ia");
    await app.getByTestId("agente-fila").first().click();
    const cabecera = app.getByTestId("cabecera-agente");
    await expect(cabecera.getByRole("img", { name: "Redzy, la mascota de Redzilla" })).toBeVisible();
    await expect(app.getByRole("progressbar", { name: "Avance del agente" })).toBeVisible();

    const paso = app.getByTestId("paso-2");
    const zona = paso.getByTestId("archivos-del-agente");
    if (!(await zona.isVisible())) await paso.locator("summary").click();
    const nombre = `horarios-${info.project.name}.txt`;
    await zona.getByLabel("Subir archivos").setInputFiles({ name: nombre, mimeType: "text/plain", buffer: Buffer.from("Abrimos de lunes a sábado") });
    const fila = zona.getByTestId("archivo").filter({ hasText: nombre });
    await expect(fila.getByText("Leído", { exact: true })).toBeVisible();
    expect(await desplazamientoHorizontal(app)).toBe(0);
    await app.screenshot({ path: `e2e/capturas/ia-archivos/${info.project.name}-pantalla.png`, fullPage: true });

    await fila.getByRole("button", { name: `Quitar ${nombre}` }).click();
    await app.getByRole("dialog").getByRole("button", { name: "Quitar", exact: true }).click();
    await expect(fila).toHaveCount(0);
  });
});
