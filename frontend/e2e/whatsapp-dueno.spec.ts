import type { Page } from "@playwright/test";
import { abrir, desplazamientoHorizontal, expect, sesionDe, test, type Rol } from "./fixtures";

/**
 * P4 · WhatsApp del dueño. Se pide después de la bienvenida (hoja que sube desde abajo en celular), se cambia en «Perfil»,
 * y el equipo ve en «Empresas» los avisos que quedaron «sin número». Corre en celular (375 px) y en computador (1366 px).
 * Todo el servidor se simula: la sesión llega con o sin número y el guardado se contesta aquí, sin enviar nada real.
 * Que el servidor valide, guarde solo para esa persona y nunca repita un aviso lo prueban las pruebas de backend.
 */
const celular = (page: Page) => (page.viewportSize()?.width ?? 1280) < 640;
const NUMERO = "+573001234567";

async function conSesion(page: Page, rol: Rol, whatsapp: string | null) {
  const sesion = JSON.parse(sesionDe(rol));
  sesion.user.bienvenidaVista = true;
  sesion.user.whatsapp = whatsapp;
  await page.route("**/api/auth/refresh", (route) => route.fulfill({ json: sesion }));
  const guardados: (string | null)[] = [];
  await page.route("**/api/perfil/whatsapp", async (route) => {
    const cuerpo = route.request().postDataJSON() as { whatsapp: string | null };
    guardados.push(cuerpo.whatsapp);
    await route.fulfill({ json: { whatsapp: cuerpo.whatsapp } });
  });
  return guardados;
}

const hoja = (page: Page) => page.getByRole("dialog", { name: "Deja tu WhatsApp" });

test.describe("El dueño deja su WhatsApp", () => {
  test.use({ rol: "propietario" });

  test("sin número, después de la bienvenida sale la hoja con campo de teléfono, teclado numérico y botones de 44 px", async ({ app }, info) => {
    await conSesion(app, "propietario", null);
    await abrir(app, "/bandeja");
    await expect(hoja(app)).toBeVisible();
    const campo = hoja(app).getByLabel("Tu WhatsApp");
    await expect(campo).toHaveAttribute("type", "tel");
    await expect(campo).toHaveAttribute("inputmode", "tel");
    await expect(campo).toHaveAttribute("autocomplete", "tel-national");
    for (const boton of [hoja(app).getByRole("button", { name: "Guardar" }), hoja(app).getByRole("button", { name: "Ahora no" }), hoja(app).getByRole("button", { name: "Cerrar" })]) {
      // En computador la hoja crece al abrir: se espera a que termine antes de medir.
      await expect.poll(async () => Math.round((await boton.boundingBox())?.height ?? 0), { timeout: 5000 }).toBeGreaterThanOrEqual(44);
    }
    const vp = app.viewportSize()!;
    // La hoja sube con animación: se mide cuando ya se quedó quieta.
    if (celular(app)) {
      await expect.poll(async () => {
        const c = await hoja(app).boundingBox();
        return c ? Math.round(c.y + c.height) : -1;
      }, { timeout: 5000 }).toBe(vp.height);
    }
    const caja = (await hoja(app).boundingBox())!;
    expect(caja.x).toBeGreaterThanOrEqual(0);
    expect(caja.x + caja.width).toBeLessThanOrEqual(vp.width);
    // Celular: sube desde abajo, pegada al borde inferior. Computador: centrada.
    if (celular(app)) expect(Math.abs(caja.y + caja.height - vp.height)).toBeLessThan(2);
    else expect(caja.y).toBeGreaterThan(0);
    expect(await desplazamientoHorizontal(app)).toBe(0);
    await app.screenshot({ path: `e2e/capturas/p4/${info.project.name}-pedir-whatsapp.png` });
  });

  test("con el teclado abierto el botón Guardar sigue a la vista (se puede bajar hasta él dentro de la hoja)", async ({ app }) => {
    await conSesion(app, "propietario", null);
    await abrir(app, "/bandeja");
    // El teclado del celular deja la mitad de la pantalla: la hoja tiene tope de alto y su contenido se desplaza por dentro.
    await app.setViewportSize({ width: app.viewportSize()!.width, height: 380 });
    await hoja(app).getByLabel("Tu WhatsApp").focus();
    const guardar = hoja(app).getByRole("button", { name: "Guardar" });
    await guardar.scrollIntoViewIfNeeded();
    await expect(guardar).toBeInViewport();
  });

  test("un número inválido muestra el aviso en español y no se guarda", async ({ app }) => {
    const guardados = await conSesion(app, "propietario", null);
    await abrir(app, "/bandeja");
    await hoja(app).getByLabel("Tu WhatsApp").fill("123");
    await hoja(app).getByRole("button", { name: "Guardar" }).click();
    await expect(hoja(app).getByText(/indicativo del país/)).toBeVisible();
    expect(guardados).toEqual([]);
  });

  test("un número válido se guarda con indicativo y la hoja se cierra", async ({ app }) => {
    const guardados = await conSesion(app, "propietario", null);
    await abrir(app, "/bandeja");
    await hoja(app).getByLabel("Tu WhatsApp").fill("300 123 4567");
    await hoja(app).getByRole("button", { name: "Guardar" }).click();
    await expect(hoja(app)).toBeHidden();
    expect(guardados).toEqual([NUMERO]);
  });

  test("«Ahora no» cierra la hoja y no guarda nada", async ({ app }) => {
    const guardados = await conSesion(app, "propietario", null);
    await abrir(app, "/bandeja");
    await hoja(app).getByRole("button", { name: "Ahora no" }).click();
    await expect(hoja(app)).toBeHidden();
    expect(guardados).toEqual([]);
  });

  test("con número ya guardado no se vuelve a pedir", async ({ app }) => {
    await conSesion(app, "propietario", NUMERO);
    await abrir(app, "/bandeja");
    await expect(hoja(app)).toHaveCount(0);
  });
});

test.describe("Perfil: ver y cambiar el WhatsApp", () => {
  test.use({ rol: "propietario" });

  test("sin número se ve «Pendiente»; al guardar queda el número y el botón pasa a «Cambiar WhatsApp»", async ({ app }, info) => {
    const guardados = await conSesion(app, "propietario", null);
    await abrir(app, "/perfil");
    await hoja(app).getByRole("button", { name: "Ahora no" }).click();
    await expect(app.getByTestId("whatsapp-estado")).toContainText("Pendiente");
    await app.getByLabel("Tu WhatsApp").fill("3001234567");
    await app.getByRole("button", { name: "Guardar WhatsApp" }).click();
    await expect(app.getByTestId("whatsapp-estado")).toContainText("+57 300 123 4567");
    await expect(app.getByRole("button", { name: "Cambiar WhatsApp" })).toBeVisible();
    expect(guardados).toEqual([NUMERO]);
    expect(await desplazamientoHorizontal(app)).toBe(0);
    await app.screenshot({ path: `e2e/capturas/p4/${info.project.name}-perfil.png`, fullPage: true });
  });

  test("con número se puede cambiar por otro", async ({ app }) => {
    const guardados = await conSesion(app, "propietario", NUMERO);
    await abrir(app, "/perfil");
    await expect(app.getByTestId("whatsapp-estado")).toContainText("+57 300 123 4567");
    const campo = app.getByLabel("Tu WhatsApp");
    await expect(campo).toHaveValue("3001234567");
    await campo.fill("3109876543");
    await app.getByRole("button", { name: "Cambiar WhatsApp" }).click();
    await expect(app.getByTestId("whatsapp-estado")).toContainText("+57 310 987 6543");
    expect(guardados).toEqual(["+573109876543"]);
    for (const boton of [app.getByRole("button", { name: "Cambiar WhatsApp" }), campo]) expect((await boton.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
  });
});

test.describe("Perfil de quien no es propietario", () => {
  test.use({ rol: "asesor" });

  test("no ve el WhatsApp para avisos ni se le pide", async ({ app }) => {
    await conSesion(app, "asesor", null);
    await abrir(app, "/perfil");
    await expect(app.getByRole("heading", { name: "Seguridad" })).toBeVisible();
    await expect(app.getByTestId("whatsapp-estado")).toHaveCount(0);
    await expect(hoja(app)).toHaveCount(0);
  });
});

test.describe("Empresas: avisos sin número", () => {
  test.use({ rol: "operador" });

  test("el equipo ve cuántos avisos no salieron y de qué empresa, en tarjetas en celular y en la tabla en computador", async ({ app }, info) => {
    await app.route("**/api/admin/avisos-soporte/sin-numero", (route) =>
      route.fulfill({ json: { items: [{ accountId: "x1", accountName: "Clínica Sonrisa", tipo: "cobro-abierto", periodo: "2027-01", createdAt: new Date().toISOString() }] } }),
    );
    await abrir(app, "/admin/empresas");
    const aviso = app.getByTestId("avisos-sin-numero");
    await expect(aviso).toBeVisible();
    await expect(aviso).toContainText("1 aviso de cobro no se envió");
    await expect(app.getByText("Clínica Sonrisa").first()).toBeVisible();
    expect(await desplazamientoHorizontal(app)).toBe(0);
    await app.screenshot({ path: `e2e/capturas/p4/${info.project.name}-empresas.png` });
  });

  test("sin avisos pendientes no sale el recuadro", async ({ app }) => {
    await app.route("**/api/admin/avisos-soporte/sin-numero", (route) => route.fulfill({ json: { items: [] } }));
    await abrir(app, "/admin/empresas");
    await expect(app.getByRole("heading", { name: "Empresas", level: 1 })).toBeVisible();
    await expect(app.getByTestId("avisos-sin-numero")).toHaveCount(0);
  });
});
