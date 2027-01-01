import { expect, test } from "@playwright/test";
import { USUARIOS } from "./usuarios";

/**
 * Al iniciar sesión «Compactar» y «Ayuda» entran siempre apagadas, estuvieran como estuvieran.
 * Se usa el formulario real de inicio de sesión (sin la sesión simulada del resto de pruebas).
 */
const CLAVE = process.env.E2E_PASSWORD ?? "Redzy2026!";

async function iniciarSesion(page: import("@playwright/test").Page) {
  await page.goto("/login");
  await page.getByRole("button", { name: "Entrar con contraseña" }).click();
  await page.locator('input[placeholder="Correo de Acceso"]:visible').first().fill(USUARIOS.gerente);
  await page.locator('input[placeholder="Tu contraseña"]:visible').first().fill(CLAVE);
  await page.locator('button[type="submit"]:visible').first().click();
  // El gerente tiene cuentas: llega a la Bandeja, como antes (C3).
  await expect(page).toHaveURL(/\/bandeja/, { timeout: 30_000 });
}
const compactoGuardado = (page: import("@playwright/test").Page) =>
  page.evaluate(() => (JSON.parse(window.localStorage.getItem("redzy.barra") ?? "{}") as { state?: { activas?: { compacto?: boolean } } }).state?.activas?.compacto);

test.describe("Compactar y Ayuda al iniciar sesión", () => {
  test.skip(({ viewport }) => (viewport?.width ?? 1280) < 768, "La barra superior solo existe en pantallas grandes");

  test("aunque estuvieran encendidas, al iniciar sesión entran apagadas", async ({ page }) => {
    await page.addInitScript(() => window.localStorage.setItem("redzy.barra", JSON.stringify({ state: { activas: { notificaciones: true, compacto: true, ayuda: true } }, version: 3 })));
    await iniciarSesion(page);
    await expect(page.getByRole("switch", { name: "Compactar" })).not.toBeChecked();
    await expect(page.getByRole("switch", { name: "Ayuda" })).not.toBeChecked();
    await expect(page.getByTestId("ayuda-flotante")).toHaveCount(0);
    expect(await compactoGuardado(page)).toBe(false);
  });

  test("sin elección guardada, entran apagadas", async ({ page }) => {
    await iniciarSesion(page);
    await expect(page.getByRole("switch", { name: "Compactar" })).not.toBeChecked();
    await expect(page.getByRole("switch", { name: "Ayuda" })).not.toBeChecked();
  });
});
