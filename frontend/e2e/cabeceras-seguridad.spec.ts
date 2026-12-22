import type { Page } from "@playwright/test";
import { desplazamientoHorizontal, expect, test } from "./fixtures";

/**
 * S6 · Cabeceras de seguridad. Corre en computador y celular (ver `playwright.config.ts`).
 * La CSP se prueba de verdad: cada pantalla se abre escuchando lo que el navegador bloquea.
 */
const API = (process.env.E2E_API_URL ?? "http://localhost:4000/api").replace(/\/$/, "");

/** Apunta cada recurso que la CSP bloquea (o avisa que bloquearía). */
async function vigilar(page: Page) {
  const bloqueos: string[] = [];
  await page.exposeFunction("__bloqueado", (detalle: string) => bloqueos.push(detalle));
  await page.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", (e) => {
      void (window as unknown as { __bloqueado: (d: string) => void }).__bloqueado(`${e.effectiveDirective} ${e.blockedURI} en ${location.pathname}`);
    });
  });
  return bloqueos;
}

async function abrir(page: Page, ruta: string) {
  const respuesta = await page.goto(ruta);
  expect(respuesta?.headers()["content-security-policy"], ruta).toContain("default-src 'self'");
  await expect(page.locator("h1, h2, [role=heading]").first(), ruta).toBeVisible({ timeout: 20_000 });
  await page.waitForLoadState("networkidle").catch(() => undefined);
  expect(await desplazamientoHorizontal(page), `desplazamiento lateral en ${ruta}`).toBeLessThanOrEqual(0);
}

test.describe("cabeceras de seguridad", () => {
  test("la web las envía", async ({ request }) => {
    for (const ruta of ["/", "/login", "/registro", "/brand/icon-192.png"]) {
      const h = (await request.get(ruta)).headers();
      expect(h["strict-transport-security"], ruta).toBe("max-age=31536000");
      expect(h["x-frame-options"], ruta).toBe("DENY");
      expect(h["x-content-type-options"], ruta).toBe("nosniff");
      expect(h["referrer-policy"], ruta).toBe("strict-origin-when-cross-origin");
      expect(h["permissions-policy"], ruta).toContain("microphone=(self)");
      expect(h["permissions-policy"], ruta).toContain("camera=()");
      expect(h["content-security-policy"], ruta).toContain("frame-ancestors 'none'");
      expect(h["content-security-policy-report-only"], ruta).toBeUndefined();
      expect(h["x-powered-by"], ruta).toBeUndefined();
    }
  });

  test("el service worker conserva su política más estricta", async ({ request }) => {
    const h = (await request.get("/sw.js")).headers();
    expect(h["content-security-policy"]).toBe("default-src 'self'; script-src 'self'");
    expect(h["x-content-type-options"]).toBe("nosniff");
  });

  test("la API las envía", async ({ request }) => {
    const h = (await request.get(`${API}/health`)).headers();
    expect(h["strict-transport-security"]).toBe("max-age=31536000");
    expect(h["x-frame-options"]).toBe("DENY");
    expect(h["x-content-type-options"]).toBe("nosniff");
    expect(h["referrer-policy"]).toBe("no-referrer");
    expect(h["permissions-policy"]).toContain("camera=()");
    expect(h["content-security-policy"]).toContain("default-src 'none'");
    expect(h["x-powered-by"]).toBeUndefined();
  });

  test("la documentación pública de la API se sigue viendo", async ({ page }) => {
    const bloqueos = await vigilar(page);
    await page.goto(`${API}/v1/docs`);
    await expect(page.getByRole("heading", { name: /API pública/ }).first()).toBeVisible({ timeout: 20_000 });
    expect(bloqueos).toEqual([]);
  });

  test("las pantallas sin sesión cargan sin bloqueos", async ({ page }) => {
    test.setTimeout(90_000);
    const bloqueos = await vigilar(page);
    for (const ruta of ["/login", "/registro", "/privacidad", "/terminos"]) await abrir(page, ruta);
    expect(bloqueos).toEqual([]);
  });

  test("el ingreso del administrador, en su propia dirección, carga sin bloqueos", async ({ page, baseURL }) => {
    const bloqueos = await vigilar(page);
    await abrir(page, `http://admin.localhost:${new URL(baseURL!).port}/login`);
    expect(bloqueos).toEqual([]);
  });

  test("lo que viene de fuera y se usa está permitido; lo demás se bloquea", async ({ page }) => {
    // Nada sale a internet: se responde en el sitio. La CSP se evalúa igual, antes de pedirlo.
    await page.route(/^https:\/\/(?!localhost)/, (r) => r.fulfill({ contentType: r.request().resourceType() === "script" ? "application/javascript" : "text/html", body: "" }));
    const bloqueos = await vigilar(page);
    await page.goto("/login");
    await page.evaluate(async () => {
      const poner = (tag: "iframe" | "script" | "img", src: string) =>
        new Promise<void>((listo) => {
          const e = document.createElement(tag);
          e.onload = e.onerror = () => listo();
          e.src = src;
          document.body.append(e);
          setTimeout(listo, 3000);
        });
      await poner("iframe", "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
      await poner("iframe", "https://player.vimeo.com/video/76979871");
      await poner("iframe", "https://maps.google.com/maps?q=4.6,-74&output=embed");
      await poner("script", "https://connect.facebook.net/es_LA/sdk.js");
      await poner("iframe", "https://www.facebook.com/plugins/x");
      await poner("img", "https://scontent.fbcdn.net/anuncio.jpg");
    });
    await page.waitForTimeout(500);
    expect(bloqueos).toEqual([]);

    await page.evaluate(() => {
      const s = document.createElement("script");
      s.src = "https://malo.example/robar.js";
      const f = document.createElement("iframe");
      f.src = "https://malo.example/pagina";
      document.body.append(s, f);
    });
    await expect.poll(() => bloqueos.length).toBeGreaterThanOrEqual(2);
  });
});

test.describe("con la sesión del dueño", () => {
  test.use({ rol: "propietario" });

  test("las pantallas principales cargan sin bloqueos", async ({ app }) => {
    test.setTimeout(180_000);
    const bloqueos = await vigilar(app);
    for (const ruta of ["/inicio", "/pipeline", "/contactos", "/difusiones", "/automatizaciones", "/agente-ia", "/informes", "/ajustes", "/suscripcion", "/ayuda"]) await abrir(app, ruta);
    expect(bloqueos).toEqual([]);
  });

  test("la bandeja abre un chat y el tiempo real conecta", async ({ app }) => {
    test.setTimeout(90_000);
    const bloqueos = await vigilar(app);
    const socket = app.waitForEvent("websocket", { predicate: (ws) => ws.url().includes("/socket.io"), timeout: 30_000 });
    await app.goto("/bandeja");
    const ws = await socket;
    await ws.waitForEvent("framereceived");
    await app.locator('a[href^="/bandeja/"]').first().click();
    await expect(app.getByRole("textbox").last()).toBeVisible({ timeout: 20_000 });
    await app.waitForLoadState("networkidle").catch(() => undefined);
    expect(await desplazamientoHorizontal(app)).toBeLessThanOrEqual(0);
    expect(bloqueos).toEqual([]);
  });
});

test.describe("con la sesión del equipo de la plataforma", () => {
  test.use({ rol: "operador" });

  test("el administrador carga sin bloqueos", async ({ app }) => {
    test.setTimeout(90_000);
    const bloqueos = await vigilar(app);
    await abrir(app, "/admin/empresas");
    expect(bloqueos).toEqual([]);
  });
});
