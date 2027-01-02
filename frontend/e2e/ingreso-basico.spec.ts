/**
 * J1 · El ingreso del plan Básico: sin el acceso «Correo», hablando solo de WhatsApp, con los errores en español
 * y con el ojo para ver la contraseña en las pantallas de cuenta.
 */
import { expect, test, type Page } from "@playwright/test";

test.use({ storageState: { cookies: [], origins: [] } });

/** Que la tarjeta termine su animación de entrada antes de medir. */
const quieta = (page: Page) => page.locator(".login-tarjeta").first().evaluate((e) => Promise.all(e.getAnimations().map((a) => a.finished)));

test("el ingreso empieza por el correo: pide un código y con la contraseña encendida, queda como respaldo", async ({ page }) => {
  await page.route("**/api/auth/codigo", (r) => (r.request().method() === "POST" ? r.fulfill({ status: 202, json: { ok: true } }) : r.continue()));
  await page.goto("/login");
  await expect(page.getByPlaceholder("Tu contraseña")).toHaveCount(0);
  await page.getByPlaceholder("Correo de Acceso").first().fill("alguien@negocio.test");
  await page.getByRole("button", { name: "Enviarme el código" }).click();
  const codigo = page.getByLabel("Código de 6 números");
  await codigo.fill("12 34");
  await expect(codigo).toHaveValue("1234");
  await page.getByRole("button", { name: "Ingresar" }).click();
  await expect(page.getByText("Escribe los 6 números")).toBeVisible();
  await page.getByRole("button", { name: "Usar otro correo" }).click();
  await expect(page.getByRole("button", { name: "Enviarme el código" })).toBeVisible();
  await page.getByRole("button", { name: "Entrar con contraseña" }).click();
  await expect(page.getByPlaceholder("Tu contraseña")).toBeVisible();
});

test("sin correo en el servidor se muestra la contraseña y no se ofrece código", async ({ page }) => {
  await page.route("**/api/auth/codigo", (r) => r.fulfill({ json: { disponible: false, clave: true } }));
  await page.goto("/login");
  await expect(page.getByPlaceholder("Tu contraseña")).toBeVisible();
  await expect(page.getByRole("button", { name: "Ingresar" })).toBeVisible();
  await expect(page.getByRole("button", { name: /código/ })).toHaveCount(0);
});

test("la invitación se acepta con el código que llega al correo, sin contraseña", async ({ page }) => {
  let enviado: Record<string, unknown> = {};
  await page.route("**/api/auth/invitations/preview", (r) => r.fulfill({ json: { pideTerminos: false, conCodigo: true, correo: "pe•••@negocio.test" } }));
  await page.route("**/api/auth/invitations/codigo", (r) => r.fulfill({ status: 202, json: { ok: true } }));
  await page.route("**/api/auth/invitations/accept", (r) => {
    enviado = r.request().postDataJSON() as Record<string, unknown>;
    return r.fulfill({ status: 400, json: { message: "Prueba: no se crea nada" } });
  });
  await page.goto("/invitacion/enlace-de-prueba-123");
  await expect(page.getByLabel("Contraseña")).toHaveCount(0);
  await page.getByLabel("Tu nombre").fill("Persona Nueva");
  await page.getByRole("button", { name: "Enviarme el código" }).click();
  await expect(page.getByText("pe•••@negocio.test")).toBeVisible();
  await page.getByLabel("Código de 6 números").fill("123456");
  await page.getByRole("button", { name: "Crear mi cuenta" }).click();
  await expect(page.getByText("Prueba: no se crea nada")).toBeVisible();
  expect(enviado).toMatchObject({ codigo: "123456" });
  expect(enviado).not.toHaveProperty("password");
});

test("no se ofrece entrar por enlace al correo", async ({ page }) => {
  await page.goto("/login");
  await expect(page.getByRole("link", { name: "Continuar con Facebook" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Correo", exact: true })).toHaveCount(0);
  await expect(page.getByText("Entra sin contraseña")).toHaveCount(0);
});

test("el ingreso solo habla de WhatsApp: sin otros canales, sin API, sin «Plan Pro» ni «demo»", async ({ page }) => {
  // El reloj se adelanta a mano para ver todo lo que rota, no solo lo de los primeros segundos.
  await page.clock.install();
  await page.goto("/login");
  const canales = page.getByRole("list", { name: "Canales disponibles" }).getByRole("listitem");
  await expect(canales).toHaveCount(1);
  await expect(canales).toHaveAttribute("title", "WhatsApp");
  // Incluye lo que rota y lo que solo sale en computador: está todo en el documento aunque no se vea.
  const texto = () => page.locator("main").evaluate((e) => `${e.textContent} ${[...e.querySelectorAll("[aria-label],[title]")].map((n) => `${n.getAttribute("aria-label")} ${n.getAttribute("title")}`).join(" ")}`);
  const prohibido = /Instagram|Messenger|TikTok|Gmail|\bWeb\b|tu web|\bAPI\b|Plan Pro|USD|\bdemo\b/i;
  // El recuadro «Demo» de desarrollo se queda (decisión de la persona responsable): no cuenta aquí.
  await page.evaluate(() => document.querySelector("[data-solo-desarrollo]")?.remove());
  // Cada aviso flotante tarda hasta 16 pasos de 4,2 s en mostrar sus tres textos.
  for (let i = 0; i < 16; i++) {
    expect(await texto()).not.toMatch(prohibido);
    await page.clock.runFor(4200);
  }
});

test("demasiados intentos se explica en español y el mensaje no se corta", async ({ page }) => {
  await page.route("**/api/auth/login", (r) => r.fulfill({ status: 429, json: { statusCode: 429, message: "ThrottlerException: Too Many Requests" } }));
  await page.goto("/login");
  await page.getByRole("button", { name: "Entrar con contraseña" }).click();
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
  await page.getByRole("button", { name: "Entrar con contraseña" }).click();
  await page.getByPlaceholder("Correo de Acceso").first().fill("alguien@negocio.test");
  await page.getByPlaceholder("Tu contraseña").fill("ClaveSegura-2026");
  await page.getByRole("button", { name: "Ingresar" }).click();
  const aviso = page.locator("form").getByRole("alert");
  await expect(aviso).toHaveText("No pudimos conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.");
  expect(await aviso.evaluate((e) => e.scrollHeight <= e.clientHeight + 1)).toBe(true);
});

test("si el servidor está caído (503), el aviso sale en español", async ({ page }) => {
  await page.route("**/api/auth/login", (r) => r.fulfill({ status: 503, json: { statusCode: 503, message: "Service Unavailable" } }));
  await page.goto("/login");
  await page.getByRole("button", { name: "Entrar con contraseña" }).click();
  await page.getByPlaceholder("Correo de Acceso").first().fill("alguien@negocio.test");
  await page.getByPlaceholder("Tu contraseña").fill("ClaveSegura-2026");
  await page.getByRole("button", { name: "Ingresar" }).click();
  await expect(page.locator("form").getByRole("alert")).toHaveText("No pudimos conectar con el servidor. Intenta de nuevo en un momento.");
});

test("la contraseña del ingreso no pasa por el corrector del navegador", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Entrar con contraseña" }).click();
  const clave = page.getByPlaceholder("Tu contraseña");
  await expect(clave).toHaveAttribute("spellcheck", "false");
  await expect(clave).toHaveAttribute("autocapitalize", "none");
});

/** Como un teléfono de verdad: el teclado tapa la pantalla (baja la vista) sin encoger la página. */
async function abrirTeclado(page: Page, alto = 460, escala = 1) {
  await page.evaluate(([h, s]) => {
    Object.defineProperty(window.visualViewport!, "height", { configurable: true, get: () => h });
    Object.defineProperty(window.visualViewport!, "scale", { configurable: true, get: () => s });
    window.visualViewport!.dispatchEvent(new Event("resize"));
  }, [alto, escala] as const);
}

/** Deja la página arriba del todo y espera a que se pinte, para ver si algo la mueve después. */
const arriba = (page: Page) => page.evaluate(() => new Promise<void>((r) => { window.scrollTo(0, 0); requestAnimationFrame(() => r()); }));

test.describe("en celular, el teclado y el zoom", () => {
  test.beforeEach(async ({ page, isMobile }) => {
    test.skip(!isMobile, "Solo aplica al celular");
    await page.goto("/login");
    await page.getByRole("button", { name: "Entrar con contraseña" }).click();
    await quieta(page);
  });

  test("si el teléfono acerca y abre el teclado a la vez, «Ingresar» queda a la vista", async ({ page }) => {
    await page.getByPlaceholder("Tu contraseña").focus();
    await abrirTeclado(page, 307, 1.5);
    const boton = page.getByRole("button", { name: "Ingresar" });
    await expect.poll(async () => { const c = (await boton.boundingBox())!; return c.y + c.height; }).toBeLessThanOrEqual(307);
  });

  test("acercar con los dedos sin teclado no esconde nada", async ({ page }) => {
    await abrirTeclado(page, 406, 2);
    await expect(page.locator("body")).not.toHaveAttribute("data-teclado");
  });

  test("acercar con el teclado ya abierto no mueve la página", async ({ page }) => {
    await page.getByPlaceholder("Tu contraseña").focus();
    await abrirTeclado(page);
    await arriba(page);
    await abrirTeclado(page, 200, 1.5);
    await page.waitForTimeout(500);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
  });

  test("con el foco fuera del formulario la página no se mueve", async ({ page }) => {
    await page.getByRole("button", { name: "¿Olvidaste tu contraseña?" }).click();
    await page.getByLabel("Correo de tu cuenta").focus();
    await arriba(page);
    await abrirTeclado(page, 200);
    await page.waitForTimeout(500);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
  });
});

test("en un celular pequeño, el teclado no saca de la vista el campo que se está escribiendo", async ({ page, isMobile }) => {
  test.skip(!isMobile, "Solo aplica al celular");
  await page.goto("/registro");
  await quieta(page);
  const negocio = page.getByLabel("Nombre del negocio");
  await negocio.focus();
  await abrirTeclado(page, 200);
  await page.waitForTimeout(500);
  expect((await negocio.boundingBox())!.y).toBeGreaterThanOrEqual(0);
});

for (const [ruta, campo, boton] of [
  ["/login", "Tu contraseña", "Ingresar"],
  ["/registro", "Correo", "Crear cuenta"],
] as const) {
  test(`en celular, con el teclado encima de la página, «${boton}» queda a la vista`, async ({ page, isMobile }) => {
    test.skip(!isMobile, "Solo aplica al celular");
    await page.goto(ruta);
    await quieta(page);
    if (ruta === "/login") {
      await page.getByRole("button", { name: "Entrar con contraseña" }).click();
      await page.getByPlaceholder(campo).focus();
    } else await page.getByLabel("Correo").focus();
    await abrirTeclado(page);
    await expect.poll(async () => (await page.getByRole("button", { name: boton }).boundingBox())!.y + (await page.getByRole("button", { name: boton }).boundingBox())!.height).toBeLessThanOrEqual(460);
  });
}

for (const [ruta, campo] of [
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
    // El campo no pierde el foco: en el celular el teclado no se cierra.
    await expect(clave).toBeFocused();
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
  await page.getByRole("button", { name: "Entrar con contraseña" }).click();
  await quieta(page);
  // Sin bajar la página: el teléfono solo mueve lo justo para mostrar el campo que se está escribiendo.
  await page.getByPlaceholder("Tu contraseña").focus();
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(page.getByRole("button", { name: "Ingresar" })).toBeInViewport({ ratio: 1 });
});

test("en celular, «Recupera tu acceso» sube desde abajo, se ve entera y se cierra", async ({ page, isMobile }) => {
  test.skip(!isMobile, "Solo aplica al celular");
  await page.goto("/login");
  await page.getByRole("button", { name: "Entrar con contraseña" }).click();
  await quieta(page);
  await page.getByRole("button", { name: "¿Olvidaste tu contraseña?" }).click();
  const ventana = page.getByRole("dialog", { name: "Recuperar contraseña" });
  await expect(ventana.getByRole("button", { name: "Enviar instrucciones" })).toBeInViewport({ ratio: 1 });
  await expect(ventana.getByLabel("Correo de tu cuenta")).toBeInViewport({ ratio: 1 });
  // Que nada la tape (el pie de la página y el botón de ayuda quedaban encima).
  const enviar = ventana.getByRole("button", { name: "Enviar instrucciones" });
  await enviar.click({ trial: true, timeout: 5000 });
  // Ni siquiera por un borde: se mira el centro y las cuatro esquinas.
  await expect
    .poll(() =>
      enviar.evaluate((b) => {
        const c = b.getBoundingClientRect();
        const puntos = [[0.5, 0.5], [0.04, 0.2], [0.96, 0.2], [0.04, 0.8], [0.96, 0.8]] as const;
        return puntos.filter(([x, y]) => !b.contains(document.elementFromPoint(c.left + c.width * x, c.top + c.height * y))).length;
      }),
    )
    .toBe(0);
  await ventana.getByRole("button", { name: "Cerrar" }).click();
  await expect(ventana).toBeHidden();
});

test("correo ya registrado: la pantalla responde igual que con uno nuevo", async ({ page }, info) => {
  test.skip(!["escritorio-1366", "movil-375"].includes(info.project.name), "Recorrido en 1366 y 375 px");
  await page.goto("/registro");
  await page.getByLabel("Nombre del negocio").fill("Otra Tienda");
  await page.getByLabel("Correo").fill("gerente@redzilla.co");
  await page.getByRole("checkbox", { name: /Acepto los términos/ }).check();
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await expect(page.getByRole("heading", { name: "Revisa tu correo" })).toBeVisible();
  await expect(page.getByText(/ya (tienes|existe)/i)).toHaveCount(0);
});
