import { abrir, expect, test } from "./fixtures";
import { abrirFiltros, abrirSeccion, filasDeSeccion, panelDeFiltros, seccionDeFiltros, tituloDeSeccion } from "./ayudas-filtros";

/**
 * Las secciones de la columna de filtros se abren y se cierran con su título. De fábrica solo Asesores y Asignación entran abiertas; Etiquetas, Etapas y Etiquetas del
 * sistema siempre empiezan compactadas. Las vistas de arriba (Todas… Vencidas) no se cierran, y lo que cada persona deja abierto o cerrado en
 * las demás se recuerda al recargar y al volver (por persona, en el navegador).
 */
test.describe("Secciones de los filtros", () => {
  test("de fábrica todas las secciones entran recogidas; lo que se abre o cierra se recuerda (menos Etiquetas, Etapas y las del sistema)", async ({ app }) => {
    await app.addInitScript(() => window.localStorage.setItem("e2e.filtros-de-fabrica", "1"));
    await abrir(app, "/bandeja");
    await abrirFiltros(app);
    for (const t of ["Asesores", "Asignación", "Etiquetas", "Etapas", "Etiquetas del sistema"]) await expect(tituloDeSeccion(app, t)).toHaveAttribute("aria-expanded", "false");
    // Se abre una que se recuerda y una que siempre empieza compacta.
    await tituloDeSeccion(app, "Asignación").click();
    await tituloDeSeccion(app, "Etiquetas").click();
    await expect(tituloDeSeccion(app, "Etiquetas")).toHaveAttribute("aria-expanded", "true");
    await app.reload();
    await abrirFiltros(app);
    await expect(tituloDeSeccion(app, "Asignación")).toHaveAttribute("aria-expanded", "true");
    await expect(tituloDeSeccion(app, "Asesores")).toHaveAttribute("aria-expanded", "false");
    await expect(tituloDeSeccion(app, "Etiquetas")).toHaveAttribute("aria-expanded", "false");
    // Se deja como estaba para no afectar a otras pruebas.
    await tituloDeSeccion(app, "Asignación").click();
  });

  test("se cierran y se abren, y las vistas de arriba no tienen título que cerrar", async ({ app }) => {
    await abrir(app, "/bandeja");
    await abrirFiltros(app);
    const asignadas = seccionDeFiltros(app, "Asignación").getByRole("button", { name: /^Asignadas a mí/ });
    await expect(asignadas).toBeVisible();
    await tituloDeSeccion(app, "Asignación").click();
    await expect(tituloDeSeccion(app, "Asignación")).toHaveAttribute("aria-expanded", "false");
    await expect(asignadas).toHaveCount(0);
    await expect(app.getByRole("button", { name: /^Todas/ }).first()).toBeVisible();
    await tituloDeSeccion(app, "Asignación").click();
    await expect(asignadas).toBeVisible();
  });

  test("los números de los filtros son solo el número, en gris, sin recuadro de color", async ({ app }) => {
    await abrir(app, "/bandeja");
    await abrirFiltros(app);
    const estilo = (fila: import("@playwright/test").Locator) =>
      fila
        .locator("span")
        .filter({ hasText: /^\d+$/ })
        .first()
        .evaluate((e) => {
          const s = getComputedStyle(e);
          return { fondo: s.backgroundColor, color: s.color };
        });
    const vistas = [panelDeFiltros(app).getByRole("button", { name: /^Sin responder/ }), seccionDeFiltros(app, "Asignación").getByRole("button", { name: /^Sin asignar/ })];
    const colores: string[] = [];
    for (const fila of vistas) {
      const { fondo, color } = await estilo(fila);
      expect(fondo).toBe("rgba(0, 0, 0, 0)");
      colores.push(color);
    }
    // Los dos (Atención y Asignación) llevan el mismo gris.
    expect(colores[0]).toBe(colores[1]);
  });

  test("lo que se deja cerrado se recuerda al recargar", async ({ app }) => {
    await abrir(app, "/bandeja");
    await abrirFiltros(app);
    await tituloDeSeccion(app, "Asesores").click();
    await app.reload();
    await abrirFiltros(app);
    await expect(tituloDeSeccion(app, "Asesores")).toHaveAttribute("aria-expanded", "false");
    await expect(tituloDeSeccion(app, "Asignación")).toHaveAttribute("aria-expanded", "true");
    // Se deja como estaba para no afectar a otras pruebas.
    await tituloDeSeccion(app, "Asesores").click();
  });

  test("una sección cerrada con algo marcado dice cuántos hay, y «Quitar» limpia la abierta", async ({ app }) => {
    await abrir(app, "/bandeja?vista=todas");
    await abrirSeccion(app, "Etiquetas");
    await filasDeSeccion(app, "Etiquetas").nth(1).click();
    await expect(app).toHaveURL(/etiqueta=/);
    await tituloDeSeccion(app, "Etiquetas").click();
    await expect(tituloDeSeccion(app, "Etiquetas")).toContainText("1");
    await tituloDeSeccion(app, "Etiquetas").click();
    await seccionDeFiltros(app, "Etiquetas").getByRole("button", { name: "Quitar" }).click();
    await expect(app).not.toHaveURL(/etiqueta=/);
  });
});
