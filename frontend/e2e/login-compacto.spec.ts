/**
 * Login · los tres accesos («Google», «Facebook», «Correo») van en una sola línea en pantallas anchas y uno debajo
 * del otro en el celular; y en el escritorio todo el Login cabe sin tener que bajar con la rueda.
 */
import { expect, test } from "@playwright/test";

test.use({ storageState: { cookies: [], origins: [] } });

test("los accesos alternos se acomodan según el ancho y siguen teniendo su nombre completo", async ({ page }) => {
  await page.goto("/login");
  const google = page.getByRole("link", { name: "Continuar con Google" });
  const facebook = page.getByRole("link", { name: "Continuar con Facebook" });
  const correo = page.getByRole("button", { name: "Correo", exact: true });
  await expect(google).toBeVisible();
  await page.waitForTimeout(1500); // que termine la animación de entrada
  const [g, f, c] = await Promise.all([google.boundingBox(), facebook.boundingBox(), correo.boundingBox()]);
  const ancho = page.viewportSize()!.width;
  if (ancho >= 640) {
    expect(Math.abs(g!.y - f!.y)).toBeLessThan(2);
    expect(Math.abs(g!.y - c!.y)).toBeLessThan(2);
  } else {
    expect(f!.y).toBeGreaterThan(g!.y + g!.height - 1);
    expect(c!.y).toBeGreaterThan(f!.y + f!.height - 1);
    await expect(google).toContainText("Continuar con Google");
  }
});

test("en el escritorio el Login cabe en la pantalla sin barra para bajar", async ({ page }) => {
  test.skip(page.viewportSize()!.width < 1024, "En el celular el Login sí se desplaza");
  await page.goto("/login");
  await expect(page.getByRole("button", { name: "Ingresar" })).toBeVisible();
  await page.waitForTimeout(1500);
  const { alto, ventana } = await page.evaluate(() => ({ alto: document.documentElement.scrollHeight, ventana: window.innerHeight }));
  expect(alto).toBeLessThanOrEqual(ventana + 1);
});
