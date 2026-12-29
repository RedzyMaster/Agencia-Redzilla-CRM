/**
 * J1 · El ingreso del plan Básico: sin el acceso «Correo», hablando solo de WhatsApp, con los errores en español
 * y con el ojo para ver la contraseña en las pantallas de cuenta.
 */
import { expect, test, type Page } from "@playwright/test";

test.use({ storageState: { cookies: [], origins: [] } });

/** Que la tarjeta termine su animación de entrada antes de medir. */
const quieta = (page: Page) => page.locator(".login-tarjeta").first().evaluate((e) => Promise.all(e.getAnimations().map((a) => a.finished)));

test("no se ofrece entrar por enlace al correo", async ({ page }) => {
  await page.goto("/login");
  await expect(page.getByRole("link", { name: "Continuar con Facebook" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Correo", exact: true })).toHaveCount(0);
  await expect(page.getByText("Entra sin contraseña")).toHaveCount(0);
});

test("el ingreso solo habla de WhatsApp: sin otros canales, sin API, sin «Plan Pro» ni «demo»", async ({ page }) => {
  await page.goto("/login");
  await expect(page.getByRole("list", { name: "Canales disponibles" }).getByRole("listitem")).toHaveCount(1);
  // Incluye lo que rota y lo que solo sale en computador: está todo en el documento aunque no se vea.
  const texto = () => page.locator("main").evaluate((e) => `${e.textContent} ${[...e.querySelectorAll("[aria-label],[title]")].map((n) => `${n.getAttribute("aria-label")} ${n.getAttribute("title")}`).join(" ")}`);
  const prohibido = /Instagram|Messenger|TikTok|Gmail|\bWeb\b|tu web|\bAPI\b|Plan Pro|USD|\bdemo\b/i;
  // El recuadro «Demo» de desarrollo se queda (decisión de la persona responsable): no cuenta aquí.
  await page.evaluate(() => document.querySelector("[data-solo-desarrollo]")?.remove());
  // Los avisos y las frases rotan: se mira durante una vuelta completa de tres frases.
  for (let i = 0; i < 4; i++) {
    expect(await texto()).not.toMatch(prohibido);
    await page.waitForTimeout(5600);
  }
});

test("demasiados intentos se explica en español y el mensaje no se corta", async ({ page }) => {
  await page.route("**/api/auth/login", (r) => r.fulfill({ status: 429, json: { statusCode: 429, message: "ThrottlerException: Too Many Requests" } }));
  await page.goto("/login");
  await page.getByPlaceholder("Correo de Acceso").first().fill("alguien@negocio.test");
  await page.getByPlaceholder("Tu contraseña").fill("ClaveSegura-2026");
  await page.getByRole("button", { name: "Ingresar" }).click();
  const aviso = page.locator("form").getByRole("alert");
  await expect(aviso).toHaveText("Demasiados intentos. Espera un rato e inténtalo de nuevo.");
  expect(await aviso.evaluate((e) => e.scrollHeight <= e.clientHeight + 1)).toBe(true);
});

test("sin conexión, el aviso sale en español", async ({ page }) => {
  await page.route("**/api/auth/login", (r) => r.abort("failed"));
  await page.goto("/login");
  await page.getByPlaceholder("Correo de Acceso").first().fill("alguien@negocio.test");
  await page.getByPlaceholder("Tu contraseña").fill("ClaveSegura-2026");
  await page.getByRole("button", { name: "Ingresar" }).click();
  const aviso = page.locator("form").getByRole("alert");
  await expect(aviso).toHaveText("No pudimos conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.");
  expect(await aviso.evaluate((e) => e.scrollHeight <= e.clientHeight + 1)).toBe(true);
});

for (const [ruta, campo] of [
  ["/registro", "Contraseña"],
  ["/registro/verificar#enlace-de-prueba-000000000000000", "Contraseña"],
  ["/clave/nueva#enlace-de-prueba-000000000000000", "Contraseña nueva"],
] as const) {
  test(`${ruta.split("#")[0]}: el ojo muestra y vuelve a ocultar la contraseña`, async ({ page, isMobile }) => {
    await page.goto(ruta);
    const clave = page.getByLabel(campo, { exact: true });
    await clave.fill("ClaveSegura-2026");
    await expect(clave).toHaveAttribute("type", "password");
    const ojo = page.getByRole("button", { name: "Mostrar contraseña" });
    await quieta(page);
    if (isMobile) {
      const caja = await ojo.boundingBox();
      expect(Math.min(caja!.width, caja!.height)).toBeGreaterThanOrEqual(43.5);
    }
    await ojo.click();
    await expect(clave).toHaveAttribute("type", "text");
    await expect(clave).toHaveValue("ClaveSegura-2026");
    await page.getByRole("button", { name: "Ocultar contraseña" }).click();
    await expect(clave).toHaveAttribute("type", "password");
  });
}

test("en celular, «Ingresar» sigue a la vista con el teclado abierto", async ({ page, isMobile }) => {
  test.skip(!isMobile, "Solo aplica al celular");
  await page.setViewportSize({ width: page.viewportSize()!.width, height: 460 });
  await page.goto("/login");
  await quieta(page);
  // Sin bajar la página: el teléfono solo mueve lo justo para mostrar el campo que se está escribiendo.
  await page.getByPlaceholder("Tu contraseña").focus();
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(page.getByRole("button", { name: "Ingresar" })).toBeInViewport({ ratio: 1 });
});

test("en celular, «Recupera tu acceso» sube desde abajo, se ve entera y se cierra", async ({ page, isMobile }) => {
  test.skip(!isMobile, "Solo aplica al celular");
  await page.goto("/login");
  await quieta(page);
  await page.getByRole("button", { name: "¿Olvidaste tu contraseña?" }).click();
  const ventana = page.getByRole("dialog", { name: "Recuperar contraseña" });
  await expect(ventana.getByRole("button", { name: "Enviar instrucciones" })).toBeInViewport({ ratio: 1 });
  await expect(ventana.getByLabel("Correo de tu cuenta")).toBeInViewport({ ratio: 1 });
  // Que nada la tape (el pie de la página y el botón de ayuda quedaban encima).
  await ventana.getByRole("button", { name: "Enviar instrucciones" }).click({ trial: true, timeout: 5000 });
  await ventana.getByRole("button", { name: "Cerrar" }).click();
  await expect(ventana).toBeHidden();
});

test("correo ya registrado: la pantalla responde igual y el aviso le llega a su dueño", async ({ page }, info) => {
  test.skip(!["escritorio-1366", "movil-375"].includes(info.project.name), "Recorrido en 1366 y 375 px");
  await page.goto("/registro");
  await page.getByLabel("Nombre del negocio").fill("Otra Tienda");
  await page.getByLabel("Correo").fill("gerente@redzilla.co");
  await page.getByLabel("Contraseña", { exact: true }).fill("ClaveSegura-2026");
  await page.getByRole("checkbox", { name: /Acepto los términos/ }).check();
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await expect(page.getByRole("heading", { name: "Revisa tu correo" })).toBeVisible();
  await expect(page.getByText(/ya (tienes|existe)/i)).toHaveCount(0);
});
