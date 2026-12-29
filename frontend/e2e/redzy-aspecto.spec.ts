import type { Locator, Page } from "@playwright/test";
import { auditar } from "./auditoria-celular";
import { abrir, desplazamientoHorizontal, expect, sesionDe, test, tocarAsentado } from "./fixtures";

/**
 * Redzy · aspecto del chat (redzy-preguntar): tema oscuro, color de marca claro, «reducir movimiento» y celular.
 * El contraste se mide pintando cada color en un lienzo: así vale cualquier formato de color que calcule el navegador.
 */
const enCelular = (page: Page) => (page.viewportSize()?.width ?? 1280) < 768;
const panel = (page: Page) => page.getByRole("dialog", { name: "Redzy" });
const hilo = (page: Page) => panel(page).getByTestId("redzy-hilo");
const respuesta = (page: Page) => hilo(page).getByTestId("redzy-respuesta").last();
const escenario = (page: Page) => panel(page).getByTestId("redzy-escenario");
const sugerida = (page: Page, titulo: RegExp) => panel(page).getByTestId("redzy-sugerida").filter({ hasText: titulo });
const quieto = (l: Locator) => l.evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).filter((a) => a.effect?.getComputedTiming().iterations !== Infinity).map((a) => a.finished.catch(() => undefined))));

async function abrirRedzy(page: Page) {
  await abrir(page, "/inicio");
  await tocarAsentado(enCelular(page) ? page.getByTestId("redzy-en-barra") : page.getByRole("button", { name: "Redzy, tu asistente" }).first());
  await expect(panel(page)).toBeVisible();
  await expect(hilo(page)).toBeVisible();
  await quieto(panel(page));
}

/** Toca una sugerida (sin IA) y espera a ver su respuesta. */
async function preguntar(page: Page, titulo: RegExp) {
  const llega = page.waitForResponse((r) => r.url().endsWith("/api/redzy/consultar"));
  await sugerida(page, titulo).click();
  const { answer } = (await (await llega).json()) as { answer: { sentence: string } };
  await expect(respuesta(page)).toContainText(answer.sentence);
  await quieto(panel(page));
}

interface Texto {
  texto: string;
  contraste: number;
  sobreMarca: boolean;
}
/** El contraste de cada texto a la vista dentro de `raiz`, y la luminancia del fondo sobre el que está `raiz`. */
function medir(raiz: Locator): Promise<{ textos: Texto[]; luzDelFondo: number }> {
  return raiz.evaluate((el) => {
    type Color = { r: number; g: number; b: number; a: number };
    const lienzo = document.createElement("canvas");
    lienzo.width = lienzo.height = 1;
    const ctx = lienzo.getContext("2d", { willReadFrequently: true })!;
    const color = (css: string): Color => {
      ctx.fillStyle = "#010203";
      ctx.fillStyle = css;
      if (ctx.fillStyle === "#010203") throw new Error(`El lienzo no entiende el color «${css}»`);
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
      return { r: r!, g: g!, b: b!, a: a! / 255 };
    };
    const sobre = (arriba: Color, abajo: Color): Color => ({ r: arriba.r * arriba.a + abajo.r * (1 - arriba.a), g: arriba.g * arriba.a + abajo.g * (1 - arriba.a), b: arriba.b * arriba.a + abajo.b * (1 - arriba.a), a: 1 });
    const fondoDe = (n: Element): Color => {
      const capas: Color[] = [];
      for (let e: Element | null = n; e; e = e.parentElement) {
        const c = color(getComputedStyle(e).backgroundColor);
        if (c.a > 0) capas.push(c);
        if (c.a >= 0.999) break;
      }
      return capas.reverse().reduce((debajo, capa) => sobre(capa, debajo), { r: 255, g: 255, b: 255, a: 1 });
    };
    const luz = ({ r, g, b }: Color) => {
      const [x, y, z] = [r, g, b].map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
      return 0.2126 * x! + 0.7152 * y! + 0.0722 * z!;
    };
    const marca = color(getComputedStyle(document.documentElement).getPropertyValue("--brand").trim());
    const textos: Texto[] = [];
    for (const e of [el, ...el.querySelectorAll("*")]) {
      const texto = [...e.childNodes].filter((n) => n.nodeType === Node.TEXT_NODE).map((n) => n.textContent).join("").trim();
      // Lo decorativo y lo apagado no entran en la regla de contraste.
      if (!texto || e.closest('[aria-hidden="true"], :disabled, [aria-disabled="true"]')) continue;
      const estilo = getComputedStyle(e);
      const caja = e.getBoundingClientRect();
      if (estilo.visibility === "hidden" || caja.width <= 1 || caja.height <= 1) continue;
      let opacidad = 1;
      for (let p: Element | null = e; p; p = p.parentElement) opacidad *= Number(getComputedStyle(p).opacity);
      if (opacidad === 0) continue;
      const fondo = fondoDe(e);
      const tinta = color(estilo.color);
      const [a, b] = [luz(sobre({ ...tinta, a: tinta.a * opacidad }, fondo)), luz(fondo)];
      const sobreMarca = Math.abs(fondo.r - marca.r) + Math.abs(fondo.g - marca.g) + Math.abs(fondo.b - marca.b) <= 6;
      textos.push({ texto: texto.slice(0, 40), contraste: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05), sobreMarca });
    }
    return { textos, luzDelFondo: luz(fondoDe(el)) };
  });
}

async function todoLegible(page: Page) {
  const { textos } = await medir(panel(page));
  expect(textos.length).toBeGreaterThan(5);
  expect(textos.filter((t) => t.contraste < 4.5)).toEqual([]);
}

test.describe("Redzy · tema oscuro", () => {
  test("A41 · el escenario sigue oscuro, el resto usa el tema oscuro y todo texto cumple AA", async ({ app }) => {
    await app.addInitScript(() => window.localStorage.setItem("theme", "dark"));
    await abrirRedzy(app);
    await expect(app.locator("html")).toHaveClass(/\bdark\b/);
    await expect(escenario(app)).toHaveCSS("background-color", "rgb(21, 21, 24)");
    expect((await medir(hilo(app))).luzDelFondo).toBeLessThan(0.1);
    await todoLegible(app);

    for (const titulo of [/^Esta semana/, /^Sin responder/]) {
      await preguntar(app, titulo);
      await expect(escenario(app)).toHaveCSS("background-color", "rgb(21, 21, 24)");
      await todoLegible(app);
      await panel(app).getByRole("button", { name: "Nueva conversación" }).click();
    }
  });
});

test.describe("Redzy · color de marca claro", () => {
  const MARCA = "#ffe14d";

  test("A47 · el sello «IA» y todo texto sobre ese color cumplen AA", async ({ app }) => {
    const sesion = JSON.parse(sesionDe("gerente")) as { user: { accounts: { branding?: Record<string, unknown> | null }[] } };
    sesion.user.accounts = sesion.user.accounts.map((c) => ({ ...c, branding: { ...c.branding, primaryColor: MARCA } }));
    await app.route("**/api/auth/refresh", (r) => r.fulfill({ json: sesion }));
    await abrirRedzy(app);
    await expect.poll(() => app.evaluate(() => document.documentElement.style.getPropertyValue("--brand"))).toBe(MARCA);

    const legibleSobreLaMarca = async () => {
      const sello = (await medir(escenario(app))).textos.find((t) => t.texto === "IA");
      expect(sello, "el sello «IA» se pinta con el color de la marca").toMatchObject({ sobreMarca: true });
      expect((await medir(panel(app))).textos.filter((t) => t.sobreMarca && t.contraste < 4.5)).toEqual([]);
      expect(sello!.contraste).toBeGreaterThanOrEqual(4.5);
    };
    await legibleSobreLaMarca();
    await preguntar(app, /^Esta semana/);
    await legibleSobreLaMarca();

    // Una propuesta trae el botón principal, que también va sobre la marca. No se aprueba: se cancela.
    const llega = app.waitForResponse((r) => r.url().endsWith("/api/redzy/pedir"));
    await panel(app).getByRole("textbox", { name: "Tarea para Redzy" }).fill("Crea un seguimiento para mañana");
    await panel(app).getByRole("button", { name: "Enviar a Redzy" }).click();
    await llega;
    await expect(hilo(app)).toContainText("Esto es lo que haría. Revísalo antes de aprobar.");
    await expect(panel(app).getByRole("button", { name: "Sí, hazlo" })).toBeVisible();
    await quieto(panel(app));
    await legibleSobreLaMarca();
    await panel(app).getByRole("button", { name: "Cancelar" }).click();
  });
});

test.describe("Redzy · reducir movimiento", () => {
  const sinFin = (l: Locator) => l.evaluate((el) => el.getAnimations({ subtree: true }).filter((a) => a.effect?.getComputedTiming().iterations === Infinity).length);

  test("A45 · Redzy no flota y los puntos de «Trabajando…» no se mueven", async ({ app }) => {
    await app.emulateMedia({ reducedMotion: "reduce" });
    await abrirRedzy(app);
    const figura = escenario(app).locator("img");
    await expect(figura).toHaveCSS("animation-name", "none");
    expect(await sinFin(panel(app))).toBe(0);
    // Sin la preferencia sí flota: si no, lo de arriba no probaría nada.
    await app.emulateMedia({ reducedMotion: "no-preference" });
    await expect(figura).not.toHaveCSS("animation-name", "none");
    await app.emulateMedia({ reducedMotion: "reduce" });

    let soltar: () => void = () => undefined;
    const compuerta = new Promise<void>((ok) => (soltar = ok));
    await app.route("**/api/redzy/consultar", async (route) => {
      await compuerta;
      await route.fallback();
    });
    await sugerida(app, /^Esta semana/).click();
    await expect(panel(app).getByTestId("redzy-trabajando")).toBeVisible();
    await expect.poll(() => sinFin(panel(app))).toBe(0);
    await app.emulateMedia({ reducedMotion: "no-preference" });
    await expect.poll(() => sinFin(panel(app))).toBeGreaterThan(0);
    soltar();
    await expect(respuesta(app)).toBeVisible();
  });
});

test.describe("Redzy · celular", () => {
  test("A40 · al abrir y con las seis cifras del día nada se corta ni mide menos de 44 px", async ({ app }) => {
    test.skip(!enCelular(app), "Es la medida de celular (360 a 390 de ancho)");
    const sinHallazgos = async () => {
      await quieto(panel(app));
      expect(await desplazamientoHorizontal(app)).toBe(0);
      expect([...(await auditar(app)), ...(await auditar(app, { fase: "final" }))]).toEqual([]);
    };
    await abrirRedzy(app);
    await sinHallazgos();
    await preguntar(app, /^Cómo va el día/);
    await expect(respuesta(app).getByTestId("redzy-cifra")).toHaveCount(6);
    await sinHallazgos();
  });
});
