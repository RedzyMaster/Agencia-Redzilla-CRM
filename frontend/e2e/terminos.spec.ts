import { expect, test } from "@playwright/test";

/** Los términos son públicos (sin sesión): nombran a la empresa, hablan de WhatsApp y de la IA, y enlazan a la política de privacidad. */
test("«Términos del servicio» abre sin sesión y enlaza a la política de privacidad", async ({ page, baseURL }) => {
  const respuesta = await page.goto(`${baseURL ?? process.env.E2E_BASE_URL}/terminos`);
  expect(respuesta?.status()).toBe(200);
  await expect(page).toHaveURL(/\/terminos$/);
  await expect(page.getByRole("heading", { level: 1, name: "Términos del servicio" })).toBeVisible();
  await expect(page.getByText(/REDZILLA AGENCIA IA - DIGITAL MARKETING S\.A\.S/).first()).toBeVisible();
  await expect(page.getByRole("heading", { name: /WhatsApp y otros canales de Meta/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: /inteligencia artificial/i })).toBeVisible();
  await expect(page.getByRole("link", { name: "política de privacidad" })).toHaveAttribute("href", "/privacidad");
});

/** S8 · Lo que un cliente tiene que saber antes de pagar. */
test("los términos dicen precio, cobro, gracia, corte, cancelación, datos y contacto, y están marcados como borrador", async ({ page, baseURL }) => {
  await page.goto(`${baseURL ?? process.env.E2E_BASE_URL}/terminos`);
  const texto = page.getByRole("main");
  await expect(page.getByRole("note")).toContainText("Borrador");
  for (const titulo of [/Precio y cobro/, /Si no pagas/, /Cancelación y devoluciones/, /Tus datos/, /Contacto/]) {
    await expect(page.getByRole("heading", { name: titulo })).toBeVisible();
  }
  for (const frase of [
    "$80.000 pesos colombianos al mes",
    "5 días de prueba gratis",
    "Si faltan 7 días o menos",
    "enlace de Bold que sirve una sola vez",
    "30 días de anticipación",
    "se bloquea el día 6 a las 00:00, hora de Colombia",
    "La prueba gratis no tiene días de plazo",
    "No cobramos como deuda",
    "sin multa y sin permanencia mínima",
    "No se borran solos",
    "máximo 15 días hábiles",
    "WhatsApp de asistencia",
    "gerencia@agenciaredzilla.com",
  ]) {
    await expect(texto).toContainText(frase);
  }
  // Nada de desplazamiento lateral (estándar de celular).
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
});

test("la política de privacidad dice lo mismo sobre los datos y nombra la aceptación", async ({ page, baseURL }) => {
  await page.goto(`${baseURL ?? process.env.E2E_BASE_URL}/privacidad`);
  const texto = page.getByRole("main");
  await expect(page.getByRole("note")).toContainText("Borrador");
  await expect(texto).toContainText("No se borran solos");
  await expect(texto).toContainText("máximo 15 días hábiles");
  await expect(texto).toContainText("fecha y la versión de los términos que aceptaste");
});
