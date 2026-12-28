/**
 * X7 · Segundo factor de los operadores, en la dirección del administrador (admin.localhost).
 * Celular 375 px y computador 1366 px (los anchos salen de los proyectos de la configuración).
 */
import { expect, test, type Page } from "@playwright/test";
import { codigoDeLaAplicacion, ingresarOperador, porLaDireccionDelAdmin, reiniciarSegundoFactor } from "./segundo-factor";
import { USUARIOS } from "./usuarios";

test.use({ storageState: { cookies: [], origins: [] } });
test.describe.configure({ mode: "serial" });

const CLAVE = process.env.E2E_PASSWORD ?? "Redzy2026!";
const PUERTO = new URL(process.env.E2E_BASE_URL ?? "http://localhost:3000").port;
const ADMIN = `http://admin.localhost:${PUERTO}`;
const CAPTURAS = process.env.E2E_CAPTURAS;

/** Lo que pide el estándar de celular en cada paso: sin desplazamiento de lado y todo lo táctil de 44 px. */
async function cumpleCelular(page: Page, nombre: string) {
  const { ancho, vista } = await page.evaluate(() => ({ ancho: document.documentElement.scrollWidth, vista: window.innerWidth }));
  expect(ancho).toBeLessThanOrEqual(vista);
  for (const control of await page.locator("main button:visible, main a[href]:visible, main input:not([type=checkbox]):visible").all()) {
    expect((await control.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  }
  if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/${vista}-${nombre}.png`, fullPage: true });
}

async function escribirContraseña(page: Page) {
  await page.goto(`${ADMIN}/login`);
  await page.getByLabel("Correo").fill(USUARIOS.operador);
  await page.getByLabel("Contraseña", { exact: true }).fill(CLAVE);
  await page.getByRole("button", { name: "Ingresar" }).click();
}

const cookiesDeSesion = async (page: Page) => (await page.context().cookies()).filter((c) => c.name === "redzy_art");

test.afterAll(() => reiniciarSegundoFactor());

test("la primera vez se activa con una guía y guarda los códigos; después pide el código", async ({ page, context }) => {
  reiniciarSegundoFactor();
  await escribirContraseña(page);
  await expect(page.getByRole("heading", { name: "Activa tu segundo factor" })).toBeVisible();
  await expect(page.getByRole("img", { name: "Código QR para tu aplicación de códigos" })).toBeVisible();
  // El enlace abre la aplicación del mismo aparato: solo tiene sentido en un teléfono.
  const enlace = page.getByRole("link", { name: "Abrir mi aplicación en este teléfono" });
  if (page.viewportSize()!.width < 768) await expect(enlace).toHaveAttribute("href", /^otpauth:\/\/totp\//);
  else await expect(enlace).toBeHidden();
  await expect(page.getByText("La cámara normal no sirve")).toBeVisible();
  expect(await cookiesDeSesion(page)).toHaveLength(0);
  const secreto = (await page.getByTestId("clave-manual").innerText()).replace(/\s/g, "");
  await cumpleCelular(page, "1-activar");

  await page.getByRole("button", { name: "Ya la añadí" }).click();
  const campo = page.getByLabel("Código de 6 cifras");
  await expect(campo).toHaveAttribute("inputmode", "numeric");
  await expect(campo).toHaveAttribute("autocomplete", "one-time-code");
  await cumpleCelular(page, "2-confirmar");
  await campo.fill("000000");
  await page.getByRole("button", { name: "Activar" }).click();
  await expect(page.locator("main p[role=alert]")).toContainText("El código no es correcto");
  await campo.fill(codigoDeLaAplicacion(secreto, Date.now() - 30_000));
  await page.getByRole("button", { name: "Activar" }).click();

  await expect(page.getByRole("heading", { name: "Guarda tus códigos de recuperación" })).toBeVisible();
  await expect(page.getByRole("list", { name: "Códigos de recuperación" }).getByRole("listitem")).toHaveCount(10);
  await expect(page.getByRole("button", { name: "Entrar" })).toBeDisabled();
  await cumpleCelular(page, "3-codigos");
  await page.getByLabel("Ya los guardé").check();
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL(/\/admin\/empresas/, { timeout: 20_000 });

  // Segunda vez: sin código no hay sesión.
  await context.clearCookies();
  await escribirContraseña(page);
  await expect(page.getByRole("heading", { name: "Escribe tu código" })).toBeVisible();
  expect(await cookiesDeSesion(page)).toHaveLength(0);
  await page.goto(`${ADMIN}/admin/empresas`);
  await expect(page).toHaveURL(/\/login/, { timeout: 20_000 });
  await escribirContraseña(page);
  // Con el teclado abierto (media pantalla) el botón principal sigue a la vista.
  const alto = page.viewportSize()!.height;
  await page.setViewportSize({ width: page.viewportSize()!.width, height: 480 });
  await page.getByLabel("Código de 6 cifras").focus();
  await expect(page.getByRole("button", { name: "Entrar" })).toBeInViewport({ ratio: 1 });
  await page.setViewportSize({ width: page.viewportSize()!.width, height: alto });
  await cumpleCelular(page, "4-codigo");
  await page.getByLabel("Código de 6 cifras").fill(codigoDeLaAplicacion(secreto));
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL(/\/admin\/empresas/, { timeout: 20_000 });
});

test("sin el teléfono entra con un código de recuperación", async ({ page }) => {
  const admin = await porLaDireccionDelAdmin();
  const { codigosDeRecuperacion } = await ingresarOperador(admin);
  await admin.dispose();
  await escribirContraseña(page);
  await page.getByRole("button", { name: /usar un código de recuperación/ }).click();
  const campo = page.getByLabel("Código de recuperación");
  await expect(campo).toHaveAttribute("inputmode", "text");
  await cumpleCelular(page, "5-recuperacion");
  await campo.fill(codigosDeRecuperacion[0]);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL(/\/admin\/empresas/, { timeout: 20_000 });
  await expect(page.getByText("Te quedan 9 códigos de recuperación.")).toBeVisible();
});

test("en «Operadores» se reinicia a quien perdió el teléfono, con motivo", async ({ page }) => {
  reiniciarSegundoFactor();
  await escribirContraseña(page);
  const secreto = (await page.getByTestId("clave-manual").innerText()).replace(/\s/g, "");
  await page.getByRole("button", { name: "Ya la añadí" }).click();
  await page.getByLabel("Código de 6 cifras").fill(codigoDeLaAplicacion(secreto));
  await page.getByRole("button", { name: "Activar" }).click();
  await page.getByLabel("Ya los guardé").check();
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL(/\/admin\/empresas/, { timeout: 20_000 });

  // Segunda persona de mentira: el reinicio real lo cubren las pruebas del servidor.
  await page.route("**/api/admin/operadores", (r) => r.fulfill({ json: [{ id: "otra", name: "Otra persona del equipo con un nombre bastante largo", email: "otra.persona.con.un.correo.largo@redzy.app", segundoFactor: true, ultimoIngreso: "2026-12-20T15:00:00Z", soyYo: false }] }));
  let motivo: string | undefined;
  await page.route("**/api/admin/operadores/otra/reiniciar-segundo-factor", (r) => {
    motivo = (r.request().postDataJSON() as { motivo: string }).motivo;
    return r.fulfill({ json: { ok: true } });
  });
  await page.goto(`${ADMIN}/admin/operadores`);
  await expect(page.getByRole("heading", { name: "Operadores", level: 1 })).toBeVisible();
  await cumpleCelular(page, "6-operadores");
  await page.getByRole("button", { name: "Reiniciar segundo factor" }).click();
  const ventana = page.getByRole("dialog");
  await expect(ventana.getByRole("button", { name: "Reiniciar" })).toBeDisabled();
  // En el celular la X de cerrar también mide 44 px.
  if (page.viewportSize()!.width < 768) {
    await expect.poll(async () => Math.round((await ventana.getByRole("button", { name: "Cerrar" }).boundingBox())!.height)).toBeGreaterThanOrEqual(44);
    expect((await ventana.getByRole("button", { name: "Cerrar" }).boundingBox())!.width).toBeGreaterThanOrEqual(43.5);
  }
  await ventana.getByLabel("Motivo").fill("Perdió el teléfono");
  if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/${page.viewportSize()!.width}-7-reiniciar.png` });
  await ventana.getByRole("button", { name: "Reiniciar" }).click();
  await expect(ventana).toBeHidden();
  expect(motivo).toBe("Perdió el teléfono");
});
