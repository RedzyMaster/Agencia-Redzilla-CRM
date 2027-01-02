import { expect, test } from "./fixtures";

/** Unirse con Google o Facebook desde la invitación. Google y Facebook no se abren: se mira a dónde llevan los botones. */
async function preparar(page: import("@playwright/test").Page, previa: object) {
  await page.route(/\/api\/auth\/invitations\/preview$/, (r) => r.fulfill({ json: previa }));
  await page.route(/\/api\/auth\/invitations\/codigo$/, (r) => r.fulfill({ status: 202, json: { ok: true } }));
}
const TOKEN = "enlace-de-prueba-123";

test("la invitación ofrece Google y Facebook, y cada botón lleva su enlace", async ({ page }) => {
  await preparar(page, { pideTerminos: false, conCodigo: true, correo: "pe•••@negocio.test" });
  await page.goto(`/invitacion/${TOKEN}`);
  await expect(page.getByRole("link", { name: "Continuar con Google" })).toHaveAttribute("href", `/api/auth/google/start?from=invitacion&invitacion=${TOKEN}`);
  await expect(page.getByRole("link", { name: "Continuar con Facebook" })).toHaveAttribute("href", `/api/auth/facebook/start?from=invitacion&invitacion=${TOKEN}`);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
});

test("al volver con otro correo se explica qué pasó", async ({ page }) => {
  await preparar(page, { pideTerminos: false, conCodigo: true, correo: "pe•••@negocio.test" });
  await page.goto(`/invitacion/${TOKEN}?google=otro-correo`);
  await expect(page.getByRole("alert").filter({ hasText: "no es la del correo invitado" })).toBeVisible();
});

test("el propietario no sale a Google sin aceptar los términos", async ({ page }) => {
  await preparar(page, { pideTerminos: true, conCodigo: true, correo: "du•••@negocio.test" });
  await page.goto(`/invitacion/${TOKEN}`);
  await page.getByRole("link", { name: "Continuar con Google" }).click();
  await expect(page).toHaveURL(new RegExp(`/invitacion/${TOKEN}$`));
  await page.getByRole("checkbox").check();
  let anotado: Record<string, unknown> = {};
  await page.route(/\/api\/auth\/invitations\/terminos$/, (r) => {
    anotado = r.request().postDataJSON();
    return r.fulfill({ status: 204 });
  });
  await page.route(/\/api\/auth\/google\/start/, (r) => r.fulfill({ contentType: "text/html", body: "Google" }));
  await page.getByRole("link", { name: "Continuar con Google" }).click();
  await expect(page).toHaveURL(/\/api\/auth\/google\/start\?from=invitacion/);
  expect(anotado.termsVersion).toMatch(/^\d{4}-\d{2}-\d{2}$/);
});

test("de vuelta de Facebook: se pide el código y se manda junto con la conexión", async ({ page }) => {
  await preparar(page, { pideTerminos: false, conCodigo: true, correo: "pe•••@negocio.test" });
  await page.route(/\/api\/auth\/facebook\/pending$/, (r) => r.fulfill({ json: { name: "Pedro de Facebook", email: null } }));
  let enviado: Record<string, unknown> = {};
  await page.route(/\/api\/auth\/invitations\/accept$/, (r) => {
    enviado = r.request().postDataJSON();
    return r.fulfill({ status: 400, json: { message: "Código de prueba" } });
  });
  await page.goto(`/invitacion/${TOKEN}#llave-de-facebook-123`);
  await expect(page.getByText("Facebook conectado")).toBeVisible();
  await expect(page.getByRole("link", { name: "Continuar con Facebook" })).toHaveCount(0);
  await expect(page.getByLabel("Tu nombre")).toHaveValue("Pedro de Facebook");
  await page.getByRole("button", { name: "Enviarme el código" }).click();
  await page.getByLabel("Código de 6 números").fill("123456");
  await page.getByRole("button", { name: "Crear mi cuenta" }).click();
  await expect.poll(() => enviado.facebook).toBe("llave-de-facebook-123");
});
