import { abrir, desplazamientoHorizontal, expect, test } from "./fixtures";

/** La pantalla nueva del agente con Redzy, y subir y quitar un archivo que se sabe. Contra el servidor real, con un texto (no usa IA). */
test.describe("Archivos del agente", () => {
  test.use({ rol: "propietario" });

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
    await expect(fila.getByText("Leído")).toBeVisible();
    expect(await desplazamientoHorizontal(app)).toBe(0);
    await app.screenshot({ path: `e2e/capturas/ia-archivos/${info.project.name}-pantalla.png`, fullPage: true });

    await fila.getByRole("button", { name: `Quitar ${nombre}` }).click();
    await app.getByRole("dialog").getByRole("button", { name: "Quitar", exact: true }).click();
    await expect(fila).toHaveCount(0);
  });
});
