/**
 * Informes del plan Básico: pestañas, filtros, PDF y celular. Las cifras las prueba backend/test/informes.e2e-spec.ts.
 */
import { readFileSync } from "node:fs";
import type { Page } from "@playwright/test";
import { abrir, desplazamientoHorizontal, expect, sesionDe, test, type Rol } from "./fixtures";

async function enBasico(page: Page, rol: Rol = "propietario") {
  const sesion = JSON.parse(sesionDe(rol)) as { user: { accounts: object[] } };
  sesion.user.accounts = sesion.user.accounts.map((c) => ({ ...c, plan: "Básico", basico: true }));
  await page.route("**/api/auth/refresh", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(sesion) }));
}

const pedido = (parte: string) => (r: { url(): string }) => r.url().includes("/analytics/informe?") && r.url().includes(parte);

test.describe("dueño", () => {
  test.use({ rol: "propietario" });

  test("abre en General y cada pestaña cabe en la pantalla", async ({ app }, info) => {
    await enBasico(app);
    await abrir(app, "/informes");
    await expect(app.getByRole("heading", { level: 1, name: /Tus resultados/ })).toBeVisible();
    const pestanas = app.getByRole("tablist", { name: "Secciones del informe" }).getByRole("tab");
    await expect(pestanas).toHaveCount(7);
    for (let n = 0; n < 7; n++) {
      await pestanas.nth(n).click();
      await expect(pestanas.nth(n)).toHaveAttribute("aria-selected", "true");
      expect(await desplazamientoHorizontal(app)).toBeLessThanOrEqual(0);
      await app.screenshot({ path: `e2e/capturas/informes/${info.project.name}-${n}.png`, fullPage: true });
    }
  });

  test("un filtro pide las cifras de nuevo y «Limpiar filtros» lo quita", async ({ app }) => {
    await enBasico(app);
    await abrir(app, "/informes");
    await expect(app.getByTestId("cifras")).toBeVisible();
    const conFiltro = app.waitForResponse(pedido("origen=ANUNCIO"));
    await app.getByTestId("filtro-origen").click();
    await app.getByRole("checkbox", { name: "Desde anuncios" }).check();
    expect((await conFiltro).ok()).toBe(true);
    await app.keyboard.press("Escape");
    await expect(app.getByTestId("filtro-origen")).toContainText("Desde anuncios");
    await app.getByRole("button", { name: "Limpiar filtros" }).click();
    await expect(app.getByTestId("filtro-origen")).toContainText("Todos");
  });

  test("Equipo dice quién respondió más", async ({ app }) => {
    await enBasico(app);
    await abrir(app, "/informes");
    await app.getByRole("tab", { name: /Equipo/ }).click();
    await expect(app.getByTestId("lider")).toContainText("Quién respondió más");
    await expect(app.getByTestId("podio")).toBeVisible();
    await expect(app.getByTestId("tabla-equipo").getByRole("row")).not.toHaveCount(0);
  });

  test("exportar muestra tres hojas, imprime un PDF de tres páginas y descarga el Excel", async ({ app }, info) => {
    await enBasico(app);
    await abrir(app, "/informes");
    await app.getByRole("button", { name: "Exportar informe" }).click();
    const vista = app.getByRole("dialog", { name: "Vista previa del informe" });
    await expect(vista.locator(".hoja")).toHaveCount(3);
    // Nada se sale de su hoja.
    const libre = await vista.locator(".hoja").evaluateAll((hojas) => hojas.map((h) => h.scrollHeight - h.clientHeight));
    for (const sobra of libre) expect(sobra).toBeLessThanOrEqual(1);
    const bajada = app.waitForEvent("download");
    await vista.getByRole("button", { name: "Descargar Excel" }).click();
    const archivo = await bajada;
    expect(archivo.suggestedFilename()).toMatch(/^equipo-.*\.csv$/);
    // Excel en español: marca de UTF-8 y columnas separadas por punto y coma.
    const contenido = readFileSync(await archivo.path(), "utf8");
    expect(contenido.charCodeAt(0)).toBe(0xfeff);
    expect(contenido.split(/\r?\n/)[0]).toContain(";");
    if (info.project.name.startsWith("movil")) return;
    await app.emulateMedia({ media: "print" });
    const pdf = await app.pdf({ preferCSSPageSize: true, printBackground: true, path: "e2e/capturas/informes/informe.pdf" });
    expect(pdf.toString("latin1").match(/\/Type\s*\/Page\b/g)).toHaveLength(3);
  });
});

test.describe("asesor", () => {
  test.use({ rol: "asesor" });

  test("no ve el filtro de asesor ni la pestaña de la IA", async ({ app }) => {
    await enBasico(app, "asesor");
    await abrir(app, "/informes");
    await expect(app.getByTestId("cifras")).toBeVisible();
    await expect(app.getByTestId("filtro-asesor")).toHaveCount(0);
    await expect(app.getByRole("tab", { name: /IA y Redzy/ })).toHaveCount(0);
  });
});
