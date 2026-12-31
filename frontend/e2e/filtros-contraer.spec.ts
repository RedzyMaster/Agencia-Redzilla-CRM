import { abrir, expect, test } from "./fixtures";

/**
 * La columna de filtros lleva el título «Filtros» y un botón para contraerla; contraída no ocupa lugar y deja una
 * franja delgada con una línea de la marca, la flecha y «Filtros» en vertical para abrirla. Se acuerda de cómo quedó al recargar.
 */
test.describe("Columna de filtros: contraer y expandir", () => {
  test.skip(({ viewport }) => (viewport?.width ?? 0) < 1280, "La columna fija solo existe desde 1280 px");

  test("título, contraer, franja con «Filtros», expandir y recordar", async ({ app }) => {
    await abrir(app, "/bandeja?vista=todas");
    const columna = app.getByRole("navigation", { name: "Filtros de la bandeja" });
    await expect(columna).toBeVisible();
    await expect(columna.getByText("Filtros", { exact: true })).toBeVisible();

    await columna.getByRole("button", { name: "Contraer filtros" }).click();
    await expect(columna).toHaveCount(0);
    const pestana = app.getByRole("button", { name: "Expandir filtros" });
    await expect(pestana).toBeVisible();
    // Es una franja delgada (≈40 px) de alto completo, con la flecha arriba (donde estaba el título) y «Filtros rápidos» escrito.
    // (Al contraer se estrecha con rebote: se espera a que termine de animarse.)
    await expect.poll(async () => (await pestana.boundingBox())!.width).toBeLessThan(50);
    const caja = (await pestana.boundingBox())!;
    expect(caja.height).toBeGreaterThan(app.viewportSize()!.height * 0.6);
    await expect(pestana).toContainText(/Filtros rápidos/i);

    // Se recuerda al recargar.
    await app.reload();
    await expect(app.getByRole("button", { name: "Expandir filtros" })).toBeVisible();
    await expect(columna).toHaveCount(0);

    await app.getByRole("button", { name: "Expandir filtros" }).click();
    await expect(columna).toBeVisible();
    await expect(app.getByRole("button", { name: "Expandir filtros" })).toHaveCount(0);
  });
});
