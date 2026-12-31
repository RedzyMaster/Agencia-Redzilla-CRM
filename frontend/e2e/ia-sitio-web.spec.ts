import { abrir, desplazamientoHorizontal, expect, test } from "./fixtures";

/** Añadir un sitio web a lo que el agente sabe. La lectura de internet se simula: el rechazo de direcciones internas es del servidor real. */
test.describe("Sitio web del agente", () => {
  test.use({ rol: "propietario" });

  test("rechaza una dirección interna, y un sitio leído muestra sus páginas", async ({ app }, info) => {
    await abrir(app, "/agente-ia");
    await app.getByTestId("agente-fila").first().click();
    const paso = app.getByTestId("paso-2");
    const zona = paso.getByTestId("archivos-del-agente");
    if (!(await zona.isVisible())) await paso.locator("summary").click();

    await zona.getByRole("button", { name: "Añadir sitio web" }).click();
    const dialogo = app.getByRole("dialog");
    await dialogo.getByRole("textbox", { name: "Dirección del sitio" }).fill("http://127.0.0.1");
    await dialogo.getByRole("button", { name: "Leer" }).click();
    await expect(app.getByText("Esa dirección es interna y no se puede visitar")).toBeVisible();

    await dialogo.getByRole("radio", { name: /Solo estas páginas/ }).check();
    await expect(dialogo.getByRole("textbox", { name: "Direcciones, una por línea" })).toBeVisible();
    await app.screenshot({ path: `e2e/capturas/ia-sitio-web/${info.project.name}-anadir.png` });

    let enviado: unknown;
    const fila = { id: "s1", name: "mitienda.com", kind: "WEB", sizeBytes: null, status: "READY", readError: null, left: null, web: { todo: false, paginas: [{ url: "https://mitienda.com/precios", estado: "READY" }, { url: "https://mitienda.com/no", estado: "FAILED", motivo: "Esa página no existe" }] } };
    await app.route(/\/files\/website$/, (r) => {
      enviado = r.request().postDataJSON();
      return r.fulfill({ status: 201, json: fila });
    });
    await app.route(/\/api\/ai\/agents\/[^/]+\/files$/, (r) => r.fulfill({ json: [fila] }));
    await dialogo.getByRole("textbox", { name: "Direcciones, una por línea" }).fill("mitienda.com/precios\nmitienda.com/no");
    await dialogo.getByRole("button", { name: "Leer" }).click();
    await expect(dialogo).toHaveCount(0);
    expect(enviado).toEqual({ urls: ["mitienda.com/precios", "mitienda.com/no"], todo: false });

    await zona.getByText("1 de 2 páginas").click();
    await expect(zona.getByText(/Esa página no existe/)).toBeVisible();
    await expect(zona.getByRole("button", { name: "Volver a leer mitienda.com" })).toBeVisible();
    expect(await desplazamientoHorizontal(app)).toBe(0);
    await app.screenshot({ path: `e2e/capturas/ia-sitio-web/${info.project.name}-lista.png`, fullPage: true });
  });
});
