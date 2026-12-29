/**
 * S8 · En las cuatro pantallas que crean un acceso no se puede seguir sin aceptar, y lo aceptado viaja al servidor.
 * El servidor se simula aquí (su rechazo se prueba en `backend/test/terminos-aceptacion.e2e-spec.ts`).
 */
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { VERSION_TERMINOS } from "../src/features/legal/version";

const CAPTURAS = process.env.E2E_CAPTURAS ? join(__dirname, "../../02-DOCS/raw/capturas/s8") : null;
const LLAVE = "llave-de-prueba-larga";

/** Simula la API y devuelve lo que la pantalla mandó al crear el acceso. */
async function simular(page: Page, pideTerminos = true) {
  const enviados: Record<string, unknown>[] = [];
  await page.route("**/api/**", (r) => {
    const ruta = new URL(r.request().url()).pathname;
    if (ruta.endsWith("/auth/refresh")) return r.fulfill({ status: 401, json: { message: "x" } });
    if (ruta.endsWith("/pending")) return r.fulfill({ json: { name: "Tienda La Ñapa", email: "ana@ejemplo.co" } });
    if (ruta.endsWith("/invitations/preview")) return r.fulfill({ json: { pideTerminos } });
    if (/\/(register|google\/complete|facebook\/confirm|invitations\/accept)$/.test(ruta)) {
      enviados.push(r.request().postDataJSON() as Record<string, unknown>);
      // Se responde con error para quedarse en la pantalla: aquí solo importa lo que se envió.
      return r.fulfill({ status: 400, json: { message: "respuesta de prueba" } });
    }
    return r.fulfill({ json: { ok: true } });
  });
  return enviados;
}

const casilla = (page: Page) => page.getByRole("checkbox", { name: /Acepto los términos/ });

async function revisar(page: Page, nombre: string, proyecto: string) {
  // Zona táctil de la casilla y de los enlaces: 44 px como mínimo.
  // Medidas sin la animación de entrada de la tarjeta (offset* no cuenta el escalado).
  const zona = await casilla(page).locator("xpath=..").evaluate((e) => ({ height: (e as HTMLElement).offsetHeight, width: (e as HTMLElement).offsetWidth }));
  expect(Math.round(zona.height)).toBeGreaterThanOrEqual(44);
  expect(Math.round(zona.width)).toBeGreaterThanOrEqual(44);
  for (const [texto, destino] of [["términos", "/terminos"], ["privacidad", "/privacidad"]]) {
    const enlace = page.getByRole("link", { name: texto, exact: true });
    await expect(enlace).toHaveAttribute("href", destino!);
    await expect(enlace).toHaveAttribute("target", "_blank");
    expect(Math.round(await enlace.evaluate((e) => (e as HTMLElement).offsetHeight))).toBeGreaterThanOrEqual(44);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  if (CAPTURAS) {
    await page.waitForTimeout(1500);
    await page.screenshot({ path: join(CAPTURAS, `despues-${nombre}-${proyecto.replace(/\D/g, "")}.png`) });
  }
}

async function intentarSinAceptarYLuegoAceptando(page: Page, boton: string, enviados: Record<string, unknown>[]) {
  await page.getByRole("button", { name: boton }).click();
  await expect(page.getByText("Marca la casilla para aceptar los términos.")).toBeVisible();
  expect(enviados).toHaveLength(0);
  await casilla(page).check();
  await page.getByRole("button", { name: boton }).click();
  await expect.poll(() => enviados.length).toBe(1);
  expect(enviados[0]!.termsVersion).toBe(VERSION_TERMINOS);
}

test("registro con correo: sin la casilla no se envía nada", async ({ page }, info) => {
  const enviados = await simular(page);
  await page.goto("/registro");
  await page.getByLabel("Nombre del negocio").fill("Tienda La Ñapa");
  await page.getByLabel("Correo").fill("ana@ejemplo.co");
  await page.getByLabel("Contraseña", { exact: true }).fill("ClaveSegura-2026");
  await expect(casilla(page)).not.toBeChecked();
  await revisar(page, "registro", info.project.name);
  await intentarSinAceptarYLuegoAceptando(page, "Crear cuenta", enviados);
});

test("registro con Google: sin la casilla no se crea la cuenta", async ({ page }, info) => {
  const enviados = await simular(page);
  await page.goto(`/registro/google#${LLAVE}`);
  await expect(page.getByLabel("Nombre del negocio")).toHaveValue("Tienda La Ñapa");
  await revisar(page, "google", info.project.name);
  await intentarSinAceptarYLuegoAceptando(page, "Crear mi cuenta", enviados);
});

test("registro con Facebook: sin la casilla no se crea la cuenta", async ({ page }, info) => {
  const enviados = await simular(page);
  await page.goto(`/registro/facebook#${LLAVE}`);
  await page.getByRole("button", { name: "Enviarme el código" }).click();
  await page.getByLabel("Código de 6 números").fill("123456");
  await revisar(page, "facebook", info.project.name);
  await intentarSinAceptarYLuegoAceptando(page, "Entrar", enviados);
});

test("invitación del dueño: sin la casilla no se acepta", async ({ page }, info) => {
  const enviados = await simular(page);
  await page.goto(`/invitacion/${LLAVE}`);
  await page.getByLabel("Tu nombre").fill("Ana");
  await page.getByLabel("Contraseña", { exact: true }).fill("ClaveSegura-2026");
  await revisar(page, "invitacion", info.project.name);
  await intentarSinAceptarYLuegoAceptando(page, "Crear mi cuenta", enviados);
});

test("invitación de un asesor: no hay casilla", async ({ page }) => {
  const enviados = await simular(page, false);
  await page.goto(`/invitacion/${LLAVE}`);
  await page.getByLabel("Tu nombre").fill("Ana");
  await page.getByLabel("Contraseña", { exact: true }).fill("ClaveSegura-2026");
  await expect(page.getByRole("button", { name: "Crear mi cuenta" })).toBeEnabled();
  await expect(page.getByRole("checkbox")).toHaveCount(0);
  await page.getByRole("button", { name: "Crear mi cuenta" }).click();
  await expect.poll(() => enviados.length).toBe(1);
  expect(enviados[0]!.termsVersion).toBeUndefined();
});
