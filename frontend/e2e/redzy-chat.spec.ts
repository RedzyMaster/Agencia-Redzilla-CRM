import type { APIRequestContext, Locator, Page } from "@playwright/test";
import { auditar } from "./auditoria-celular";
import { abrir, desplazamientoHorizontal, expect, sesionDe, test, tocarAsentado, type Rol } from "./fixtures";
import { aguantarElLimite, llegada } from "./redzy-limite";

/**
 * Redzy · el chat (redzy-preguntar): hilo, sugeridas, espera, reintento, aclaraciones, listas largas y celular.
 * Contra la API de pruebas con la IA de prueba. Lo que se simula (un fallo de red, la IA caída, los dos Camilos) se dice en su título.
 */
interface Respuesta {
  sentence: string;
  periodLabel?: string;
  list?: { items: { title: string; href?: string }[] };
}
interface Plan {
  answer?: Respuesta;
}

const enCelular = (page: Page) => (page.viewportSize()?.width ?? 1280) < 768;
const panel = (page: Page) => page.getByRole("dialog", { name: "Redzy" });
const hilo = (page: Page) => panel(page).getByTestId("redzy-hilo");
const turnos = (page: Page) => hilo(page).getByTestId("redzy-turno");
const dePersona = (page: Page) => hilo(page).locator('[data-testid="redzy-turno"][data-de="persona"]');
const deRedzy = (page: Page) => hilo(page).locator('[data-testid="redzy-turno"][data-de="redzy"]');
const respuesta = (page: Page) => hilo(page).getByTestId("redzy-respuesta").last();
const cifras = (page: Page) => hilo(page).getByTestId("redzy-cifra");
const escenario = (page: Page) => panel(page).getByTestId("redzy-escenario");
const trabajando = (page: Page) => panel(page).getByTestId("redzy-trabajando");
const sugeridas = (page: Page) => panel(page).getByTestId("redzy-sugerida");
const sugerida = (page: Page, titulo: RegExp) => sugeridas(page).filter({ hasText: titulo });
const caja = (page: Page) => panel(page).getByRole("textbox", { name: "Tarea para Redzy" });
const enviar = (page: Page) => panel(page).getByRole("button", { name: "Enviar a Redzy" });
const nueva = (page: Page) => panel(page).getByRole("button", { name: "Nueva conversación" });
const primerNombre = (rol: Rol) => (JSON.parse(sesionDe(rol)) as { user: { name: string } }).user.name.split(" ")[0];
/** Las animaciones que terminan solas (la hoja que sube) ya terminaron. */
const quieto = (l: Locator) => l.evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).filter((a) => a.effect?.getComputedTiming().iterations !== Infinity).map((a) => a.finished.catch(() => undefined))));

async function abrirPanel(page: Page) {
  const boton = enCelular(page) ? page.getByTestId("redzy-en-barra").or(page.getByTestId("redzy-en-chat")) : page.getByRole("button", { name: "Redzy, tu asistente" }).first();
  await tocarAsentado(boton);
  await expect(panel(page)).toBeVisible();
  await expect(hilo(page)).toBeVisible();
}
async function abrirRedzy(page: Page) {
  await abrir(page, "/inicio");
  await abrirPanel(page);
}

async function escribir(page: Page, frase: string) {
  await caja(page).fill(frase);
  await enviar(page).click();
}
/** Escribe y espera lo que contesta el servidor. */
async function preguntar(page: Page, frase: string): Promise<Plan> {
  const llega = llegada(page, "pedir");
  await escribir(page, frase);
  return (await (await llega).json()) as Plan;
}
/** Toca algo que consulta sin IA (sugerida, atajo, opción, «Ver más»). */
async function tocar(page: Page, control: Locator): Promise<Respuesta> {
  const llega = llegada(page, "consultar");
  await control.click();
  return ((await (await llega).json()) as { answer: Respuesta }).answer;
}
/** Retiene la petición hasta que la prueba la suelta: así se mira el «mientras tanto» sin esperas fijas. */
async function retener(page: Page, camino: "pedir" | "consultar") {
  let soltar: () => void = () => undefined;
  const compuerta = new Promise<void>((ok) => (soltar = ok));
  const cuerpos: unknown[] = [];
  await page.route(`**/api/redzy/${camino}`, async (route) => {
    cuerpos.push(route.request().postDataJSON());
    await compuerta;
    await route.fallback();
  });
  return { cuerpos, soltar: () => soltar() };
}

/* Datos propios: se crean por la API como gerente y se borran al terminar el archivo. */
const cabeceras = () => {
  const s = JSON.parse(sesionDe("gerente")) as { accessToken: string; user: { accounts: { id: string }[] } };
  return { authorization: `Bearer ${s.accessToken}`, "x-account-id": s.user.accounts[0]!.id };
};
async function api<T>(request: APIRequestContext, method: string, ruta: string, data?: unknown): Promise<T> {
  const res = await request.fetch(`/api${ruta}`, { method, headers: cabeceras(), data });
  const texto = await res.text();
  expect(res.ok(), `${method} ${ruta} → ${res.status()} ${texto.slice(0, 200)}`).toBe(true);
  return (texto ? JSON.parse(texto) : undefined) as T;
}
const creados = { personas: new Set<string>(), etiquetas: new Set<string>() };
const marca = () => `${Date.now()}`.slice(-8);

async function crearEtiqueta(request: APIRequestContext, name: string) {
  const { id } = await api<{ id: string }>(request, "POST", "/tags", { name });
  creados.etiquetas.add(id);
  return id;
}

/** Espera a que el mensaje del simulador haya creado el contacto y su chat. */
async function fichaDe(request: APIRequestContext, telefono: string) {
  let personId = "";
  let conversationId = "";
  await expect
    .poll(
      async () => {
        personId = (await api<{ items: { id: string }[] }>(request, "GET", `/contacts?search=${telefono}`)).items[0]?.id ?? "";
        if (!personId) return false;
        creados.personas.add(personId);
        conversationId = (await api<{ items: { id: string }[] }>(request, "GET", `/conversations?personId=${personId}`)).items[0]?.id ?? "";
        return !!conversationId;
      },
      { timeout: 20_000, message: `llegó el mensaje de ${telefono}` },
    )
    .toBe(true);
  return { personId, conversationId };
}

/** Once chats sin responder con una etiqueta propia: más de 10, para «Ver los N» y «Ver más». */
const DEL_LOTE = 11;
let lote: Promise<{ etiqueta: string; etiquetaId: string }> | null = null;
async function crearLote(request: APIRequestContext) {
  const sello = marca();
  const etiqueta = `e2e lote ${sello}`;
  const etiquetaId = await crearEtiqueta(request, etiqueta);
  const canal = (await api<{ id: string; name: string }[]>(request, "GET", "/channels")).find((c) => c.name === "WhatsApp Ventas")!;
  await Promise.all(
    Array.from({ length: DEL_LOTE }, async (_, i) => {
      const telefono = `57301${String(Math.floor(Math.random() * 1e7)).padStart(7, "0")}`;
      await api(request, "POST", "/dev/simulate/inbound", { channelId: canal.id, phone: telefono, name: `Lote ${sello} ${String.fromCharCode(65 + i)}`, text: "Hola, quiero información" });
      const { personId, conversationId } = await fichaDe(request, telefono);
      // La IA se apaga antes de que conteste (espera unos segundos). Se le contesta una vez y la persona vuelve a escribir:
      // queda el caso de todos los días, un chat abierto, con responsable y sin responder.
      await api(request, "PATCH", `/conversations/${conversationId}/ai`, { enabled: false });
      await api(request, "POST", `/conversations/${conversationId}/messages`, { type: "TEXT", body: "Claro, ya te cuento" });
      await api(request, "POST", "/dev/simulate/inbound", { channelId: canal.id, phone: telefono, text: "¿Sigues ahí?" });
      await api(request, "POST", `/tags/persons/${personId}/${etiquetaId}`);
    }),
  );
  await expect.poll(async () => (await api<{ items: unknown[] }>(request, "GET", `/conversations?view=unanswered&tagId=${etiquetaId}`)).items.length, { message: "los 11 siguen sin responder" }).toBe(DEL_LOTE);
  return { etiqueta, etiquetaId };
}
const elLote = (request: APIRequestContext) => (lote ??= crearLote(request));

test.beforeEach(async ({ app }) => aguantarElLimite(app));
test.afterAll(async ({ playwright }, info) => {
  if (!creados.personas.size && !creados.etiquetas.size) return;
  const request = await playwright.request.newContext({ baseURL: info.project.use.baseURL });
  try {
    if (creados.personas.size) await api(request, "POST", "/contacts/delete", { ids: [...creados.personas] });
    for (const id of creados.etiquetas) await api(request, "DELETE", `/tags/${id}`);
  } finally {
    await request.dispose();
  }
});

const DE_EQUIPO = "Etiqueta como interesados a los que preguntaron por precio esta semana";
const HOY = { kind: "TODAY" };
const SEMANA = { kind: "THIS_WEEK" };
/** Las preguntas sugeridas de cada rol, en orden, con la consulta que lleva cada una (plan §3). */
const POR_ROL = [
  {
    rol: "gerente",
    ejemplo: DE_EQUIPO,
    sugeridas: [
      { titulo: "Cómo va el día", query: { type: "DAY_SUMMARY" } },
      { titulo: "Sin responder", query: { type: "CONVERSATIONS", state: "UNANSWERED" } },
      { titulo: "Esta semana", query: { type: "REPORT", period: SEMANA } },
      { titulo: "El equipo esta semana", query: { type: "TEAM", period: SEMANA } },
    ],
  },
  {
    rol: "propietario",
    ejemplo: DE_EQUIPO,
    sugeridas: [
      { titulo: "Cómo va el día", query: { type: "DAY_SUMMARY" } },
      { titulo: "Sin responder", query: { type: "CONVERSATIONS", state: "UNANSWERED" } },
      { titulo: "Esta semana", query: { type: "REPORT", period: SEMANA } },
      { titulo: "El equipo hoy", query: { type: "TEAM_ACTIVITY", period: HOY } },
    ],
  },
  {
    rol: "asesor",
    ejemplo: "Programa un mensaje para Ana en una hora",
    sugeridas: [
      { titulo: "Cómo va mi día", query: { type: "DAY_SUMMARY" } },
      { titulo: "Mis sin responder", query: { type: "CONVERSATIONS", state: "UNANSWERED" } },
      { titulo: "Mi semana", query: { type: "REPORT", period: SEMANA } },
      { titulo: "Mis seguimientos", query: { type: "FOLLOWUPS" } },
    ],
  },
] as const;

for (const caso of POR_ROL) {
  test.describe(`Redzy · al abrir (${caso.rol})`, () => {
    test.use({ rol: caso.rol });

    test("A31 · saluda por el nombre y ofrece solo las preguntas de su rol; el ejemplo de tarea llena la caja sin enviar", async ({ app }) => {
      let pedidas = 0;
      app.on("request", (r) => {
        if (/\/api\/redzy\/(pedir|consultar)$/.test(r.url())) pedidas++;
      });
      await abrirRedzy(app);
      await expect(escenario(app)).toHaveAttribute("data-pose", "saluda");
      await expect(panel(app).getByText(`¡Hola, ${primerNombre(caso.rol)}!`)).toBeVisible();
      await expect(panel(app).getByText("Pregúntame por tu cuenta o pídeme una tarea.")).toBeVisible();
      await expect(panel(app).getByRole("tab", { name: "Conversación" })).toHaveAttribute("aria-selected", "true");
      await expect(panel(app).getByRole("tab", { name: "Lo que hizo Redzy" })).toBeVisible();
      await expect(panel(app).getByText("Puedes preguntarme", { exact: true })).toBeVisible();
      await expect(sugeridas(app)).toHaveText(caso.sugeridas.map((s) => new RegExp(`^${s.titulo}`)));
      await expect(panel(app).getByText("O pedirme una tarea", { exact: true })).toBeVisible();
      await expect(turnos(app)).toHaveCount(0);

      await panel(app).getByRole("button", { name: caso.ejemplo }).click();
      await expect(caja(app)).toHaveValue(caso.ejemplo);
      expect(pedidas).toBe(0);
    });

    test("A32 · tocar una sugerida la envía como si se hubiera escrito, sin IA", async ({ app }) => {
      let escritas = 0;
      app.on("request", (r) => {
        if (r.url().endsWith("/api/redzy/pedir")) escritas++;
      });
      await abrirRedzy(app);
      for (const { titulo, query } of caso.sugeridas) {
        const envio = app.waitForRequest("**/api/redzy/consultar");
        const r = await tocar(app, sugerida(app, new RegExp(`^${titulo}`)));
        expect((await envio).postDataJSON()).toEqual({ query });
        await expect(dePersona(app)).toContainText([titulo]);
        await expect(respuesta(app)).toContainText(r.sentence);
        await nueva(app).click();
        await expect(turnos(app)).toHaveCount(0);
      }
      expect(escritas).toBe(0);
    });
  });
}

test.describe("Redzy · mientras busca", () => {
  test("A34 A46 · «Trabajando…» sale en menos de 400 ms; Redzy saluda, trabaja y atiende", async ({ app }) => {
    await abrirRedzy(app);
    await expect(escenario(app)).toHaveAttribute("data-pose", "saluda");
    await expect(escenario(app).locator("img")).toHaveAttribute("src", /saluda/);
    const espera = await retener(app, "pedir");
    // Se mide dentro de la página: del clic en enviar a que la señal entra en pantalla.
    await app.evaluate(() => {
      const m: { envio?: number; senal?: number } = {};
      (window as unknown as { medida: typeof m }).medida = m;
      document.addEventListener("click", (e) => {
        if ((e.target as Element).closest('[aria-label="Enviar a Redzy"]')) m.envio = performance.now();
      }, true);
      new MutationObserver(() => {
        if (m.senal === undefined && document.querySelector('[data-testid="redzy-trabajando"]')) m.senal = performance.now();
      }).observe(document.body, { childList: true, subtree: true });
    });
    await escribir(app, "dígame las conversaciones de hoy");
    await expect(trabajando(app)).toBeVisible();
    await expect(trabajando(app)).toContainText("Trabajando…");
    const ms = await app.evaluate(() => {
      const m = (window as unknown as { medida: { envio?: number; senal?: number } }).medida;
      return m.senal! - m.envio!;
    });
    expect(ms).toBeLessThan(400);
    await expect(escenario(app)).toHaveAttribute("data-pose", "trabaja");
    await expect(escenario(app).locator("img")).toHaveAttribute("src", /trabaja/);
    await expect(escenario(app)).toContainText("Trabajando…");

    const llega = llegada(app, "pedir");
    espera.soltar();
    await llega;
    await expect(respuesta(app)).toBeVisible();
    await expect(trabajando(app)).toHaveCount(0);
    await expect(escenario(app)).toHaveAttribute("data-pose", "atiende");
    await expect(escenario(app).locator("img")).toHaveAttribute("src", /atiende/);
    await expect(escenario(app)).toContainText("Listo para ayudarte");
  });

  test("A42 · mientras no responde, enviar está apagado y no sale una segunda pregunta", async ({ app }) => {
    await abrirRedzy(app);
    const espera = await retener(app, "pedir");
    await escribir(app, "dígame las conversaciones de hoy");
    await expect(trabajando(app)).toBeVisible();
    if (await caja(app).isEditable()) {
      await caja(app).fill("el informe de hoy");
      await expect(enviar(app)).toBeDisabled();
      await caja(app).press("Enter");
    }
    await expect(enviar(app)).toBeDisabled();
    const llega = llegada(app, "pedir");
    espera.soltar();
    await llega;
    await expect(respuesta(app)).toBeVisible();
    expect(espera.cuerpos).toHaveLength(1);
    await expect(dePersona(app)).toHaveCount(1);
  });

  test("A42 · mientras no responde, los atajos de una respuesta anterior no lanzan otra consulta", async ({ app }) => {
    await abrirRedzy(app);
    await preguntar(app, "dígame las conversaciones de hoy");
    const atajo = hilo(app).getByTestId("redzy-atajo").first();
    await expect(atajo).toBeVisible();
    const consultas: string[] = [];
    app.on("request", (r) => {
      if (r.url().endsWith("/api/redzy/consultar")) consultas.push(r.url());
    });
    const espera = await retener(app, "pedir");
    await escribir(app, "el informe de hoy");
    await expect(trabajando(app)).toBeVisible();
    // Se toca aunque la pantalla lo apague o lo quite: lo que importa es que no salga nada. Sin puntero: no depende de dónde quedó.
    if (await atajo.isVisible()) await atajo.evaluate((el: HTMLElement) => el.click());
    await app.waitForTimeout(500);
    expect(consultas).toEqual([]);
    const llega = llegada(app, "pedir");
    espera.soltar();
    await llega;
    expect(espera.cuerpos).toHaveLength(1);
    await expect(dePersona(app)).toHaveCount(2);
  });
});

test.describe("Redzy · el hilo", () => {
  test("A33 · dos preguntas seguidas: la primera sigue arriba y el chat baja a la última respuesta", async ({ app }) => {
    await abrirRedzy(app);
    const primera = (await preguntar(app, "dígame las conversaciones de hoy")).answer!;
    await expect(respuesta(app)).toContainText(primera.sentence);
    const segunda = await tocar(app, deRedzy(app).last().getByTestId("redzy-atajo").filter({ hasText: "¿Y ayer?" }));
    await expect(turnos(app)).toHaveCount(4);
    expect(await turnos(app).evaluateAll((els) => els.map((e) => e.getAttribute("data-de")))).toEqual(["persona", "redzy", "persona", "redzy"]);
    await expect(turnos(app)).toContainText(["dígame las conversaciones de hoy", primera.sentence, "¿Y ayer?", segunda.sentence]);
    await expect(turnos(app).nth(1)).toBeVisible();
    await expect(turnos(app).nth(3)).toBeInViewport();
  });

  test("A36 · «Nueva conversación» deja el chat limpio y la pregunta siguiente no hereda el tema", async ({ app }) => {
    const cuerpos: { text: string; context?: { type: string } }[] = [];
    app.on("request", (r) => {
      if (r.url().endsWith("/api/redzy/pedir")) cuerpos.push(r.postDataJSON());
    });
    await abrirRedzy(app);
    await tocar(app, sugerida(app, /^Esta semana/));
    // Antes de limpiar, el seguimiento sí lleva el tema: si no, lo de abajo no probaría nada.
    expect((await preguntar(app, "¿y en 7 días?")).answer).toBeDefined();
    expect(cuerpos[0]!.context?.type).toBe("REPORT");

    await nueva(app).click();
    await expect(turnos(app)).toHaveCount(0);
    await expect(sugeridas(app)).toHaveCount(4);
    await expect(escenario(app)).toHaveAttribute("data-pose", "saluda");
    const despues = await preguntar(app, "¿y en 7 días?");
    expect(cuerpos[1]).toEqual({ text: "¿y en 7 días?" });
    expect(despues.answer).toBeUndefined();
    await expect(deRedzy(app)).toHaveCount(1);
    await expect(deRedzy(app).last()).toContainText("No te entendí bien");
    await expect(cifras(app)).toHaveCount(0);
  });

  test("A43 · si falla una pregunta escrita, lo dice, la conversación sigue y «Reintentar» la manda igual (fallo de red simulado)", async ({ app }) => {
    await abrirRedzy(app);
    const antes = await tocar(app, sugerida(app, /^Esta semana/));
    const cuerpos: unknown[] = [];
    await app.route("**/api/redzy/pedir", async (route) => {
      cuerpos.push(route.request().postDataJSON());
      return cuerpos.length === 1 ? route.abort("failed") : route.fallback();
    });
    await escribir(app, "dígame las conversaciones de hoy");
    await expect(deRedzy(app).last()).toContainText("No pude consultarlo. Intenta de nuevo.");
    await expect(hilo(app)).toContainText(antes.sentence);
    await expect(hilo(app)).toContainText("dígame las conversaciones de hoy");

    const llega = llegada(app, "pedir");
    await hilo(app).getByRole("button", { name: "Reintentar" }).click();
    const plan = (await (await llega).json()) as Plan;
    await expect(respuesta(app)).toContainText(plan.answer!.sentence);
    expect(cuerpos).toHaveLength(2);
    expect(cuerpos[1]).toEqual(cuerpos[0]);
  });

  test("A43 · si falla una sugerida, «Reintentar» vuelve por el mismo camino, sin IA (fallo de red simulado)", async ({ app }) => {
    let escritas = 0;
    app.on("request", (r) => {
      if (r.url().endsWith("/api/redzy/pedir")) escritas++;
    });
    await abrirRedzy(app);
    const cuerpos: unknown[] = [];
    await app.route("**/api/redzy/consultar", async (route) => {
      cuerpos.push(route.request().postDataJSON());
      return cuerpos.length === 1 ? route.abort("failed") : route.fallback();
    });
    await sugerida(app, /^Sin responder/).click();
    await expect(deRedzy(app).last()).toContainText("No pude consultarlo. Intenta de nuevo.");
    const r = await tocar(app, hilo(app).getByRole("button", { name: "Reintentar" }));
    await expect(respuesta(app)).toContainText(r.sentence);
    expect(cuerpos).toHaveLength(2);
    expect(cuerpos[1]).toEqual(cuerpos[0]);
    expect(escritas).toBe(0);
  });

  test("el hilo es la región viva: está antes de preguntar y la respuesta entra en él", async ({ app }) => {
    await abrirRedzy(app);
    const registro = panel(app).getByRole("log", { name: "Conversación con Redzy" });
    await expect(registro).toHaveAttribute("aria-live", "polite");
    await registro.evaluate((nodo) => ((nodo as HTMLElement).dataset.marca = "antes"));
    const plan = await preguntar(app, "¿Cómo va el día?");
    await expect(registro).toContainText(plan.answer!.sentence);
    await expect(registro).toHaveAttribute("data-marca", "antes");
  });

  test("la respuesta dice primero la frase y debajo el periodo, como en el boceto", async ({ app }) => {
    await abrirRedzy(app);
    const { sentence, periodLabel } = (await preguntar(app, "¿Cómo va el día?")).answer!;
    expect(periodLabel).toBeTruthy();
    const globo = respuesta(app).locator(":scope > div").first();
    await expect.poll(async () => (await globo.innerText()).replace(/\s+/g, " ").trim()).toBe(`${sentence} Periodo: ${periodLabel}`);
  });

  test("A43 · al reintentar la última pregunta, la respuesta queda a la vista (las respuestas se simulan)", async ({ app }) => {
    const conLista = (frase: string) => ({
      kind: "answer",
      message: frase,
      needsClarification: false,
      items: [],
      answer: { query: { type: "CONTACTS" }, sentence: frase, figures: [], chips: [], list: { title: "Contactos", total: 8, items: Array.from({ length: 8 }, (_, i) => ({ key: `${frase}-${i}`, kind: "contact", title: `Persona ${i}` })) } },
    });
    let veces = 0;
    await app.route("**/api/redzy/pedir", (r) => {
      if (++veces === 3) return r.fulfill({ status: 500, json: { message: "caída" } });
      // El primer reintento vuelve a fallar, con un aviso más largo que el anterior.
      if (veces === 4) return r.fulfill({ status: 503, json: { message: `Redzy no está disponible. ${"Inténtalo de nuevo más tarde. ".repeat(6)}` } });
      return r.fulfill({ json: conLista(`Respuesta a ${(r.request().postDataJSON() as { text: string }).text}`) });
    });
    await abrirRedzy(app);
    for (const frase of ["la primera", "la segunda"]) {
      await escribir(app, frase);
      await expect(respuesta(app)).toContainText(`Respuesta a ${frase}`);
    }
    await escribir(app, "la tercera");
    const reintentar = panel(app).getByRole("button", { name: "Reintentar" });
    await reintentar.click();
    await expect(turnos(app).last()).toContainText("Inténtalo de nuevo más tarde");
    await expect(reintentar).toBeInViewport({ ratio: 1 });
    await reintentar.click();
    await expect(turnos(app).last()).toContainText("Respuesta a la tercera");
    // A la vista: entera, o desde su comienzo si es más alta que la zona.
    await expect
      .poll(() =>
        turnos(app)
          .last()
          .evaluate((turno) => {
            let zona = turno.parentElement!;
            while (!/(auto|scroll)/.test(getComputedStyle(zona).overflowY)) zona = zona.parentElement!;
            const t = turno.getBoundingClientRect();
            const z = zona.getBoundingClientRect();
            return (t.top >= z.top - 1 && t.bottom <= z.bottom + 1) || Math.abs(t.top - z.top) <= 16;
          }),
      )
      .toBe(true);
  });

  test("A43 · al reintentar una pregunta de más arriba la vista se queda en ella, no salta a lo último (las respuestas se simulan)", async ({ app }) => {
    const conLista = (frase: string) => ({
      kind: "answer",
      message: frase,
      needsClarification: false,
      items: [],
      answer: { query: { type: "CONTACTS" }, sentence: frase, figures: [], chips: [], list: { title: "Contactos", total: 8, items: Array.from({ length: 8 }, (_, i) => ({ key: `${frase}-${i}`, kind: "contact", title: `Persona ${i}` })) } },
    });
    let veces = 0;
    await app.route("**/api/redzy/pedir", (r) => {
      if (++veces === 1) return r.fulfill({ status: 500, json: { message: "caída" } });
      return r.fulfill({ json: conLista(`Respuesta a ${(r.request().postDataJSON() as { text: string }).text}`) });
    });
    await abrirRedzy(app);
    await escribir(app, "la primera");
    await expect(panel(app).getByRole("button", { name: "Reintentar" })).toBeVisible();
    for (const frase of ["la segunda", "la tercera"]) {
      await escribir(app, frase);
      await expect(respuesta(app)).toContainText(`Respuesta a ${frase}`);
    }
    const reintentada = turnos(app).nth(1);
    await expect(reintentada).not.toBeInViewport();

    await panel(app).getByRole("button", { name: "Reintentar" }).click();
    await expect(reintentada).toContainText("Respuesta a la primera");
    // Dos cuadros: si la pantalla fuera a moverse al llegar la respuesta, ya lo hizo.
    await app.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))));
    await expect(reintentada.getByText("Respuesta a la primera")).toBeInViewport();
    await expect(turnos(app).last().getByText("Respuesta a la tercera")).not.toBeInViewport();
  });
});

test.describe("Redzy · aclaraciones y avisos", () => {
  test("una pregunta de Redzy se puede cancelar: suelta lo pendiente, el hilo queda y lo siguiente va solo", async ({ app }) => {
    await abrirRedzy(app);
    await preguntar(app, "Programa un mensaje");
    const aclaracion = deRedzy(app).last();
    await expect(aclaracion).toContainText("¿De qué contacto?");
    await aclaracion.getByRole("button", { name: "Cancelar" }).click();

    await expect(aclaracion).toContainText("¿De qué contacto?");
    await expect(dePersona(app)).toContainText("Programa un mensaje");
    await expect(panel(app).getByRole("button", { name: "Cancelar" })).toHaveCount(0);
    await expect(caja(app)).toHaveAttribute("placeholder", "Pregúntale o pídele algo");

    const envio = app.waitForRequest("**/api/redzy/pedir");
    const plan = await preguntar(app, "¿Cómo va el día?");
    expect((await envio).postDataJSON()).toEqual({ text: "¿Cómo va el día?" });
    await expect(respuesta(app)).toContainText(plan.answer!.sentence);
  });

  test("A22 · dos asesores llamados Camilo: pregunta cuál y al tocar uno responde (la aclaración se simula)", async ({ app }) => {
    await abrirRedzy(app);
    const { members } = await api<{ members: { userId: string; name: string }[] }>(app.request, "GET", "/members");
    const de = (nombre: string) => ({ type: "CONVERSATIONS", period: HOY, assigneeId: members.find((m) => m.name === nombre)!.userId });
    // La demostración solo tiene un Camilo: la segunda opción lleva la consulta de otra asesora.
    const options = [
      { label: "Camilo Rojas", query: de("Camilo Rojas") },
      { label: "Camilo Segundo", query: de("Valentina Ruiz") },
    ];
    await app.route("**/api/redzy/pedir", (r) => r.fulfill({ json: { kind: "clarify", message: "¿A cuál «Camilo» te refieres?", needsClarification: true, items: [], options } }));
    await escribir(app, "las conversaciones de Camilo");
    await expect(deRedzy(app).last()).toContainText("¿A cuál «Camilo» te refieres?");
    for (const o of options) await expect(hilo(app).getByRole("button", { name: o.label, exact: true })).toBeVisible();
    await expect(cifras(app)).toHaveCount(0);

    const envio = app.waitForRequest("**/api/redzy/consultar");
    const r = await tocar(app, hilo(app).getByRole("button", { name: "Camilo Rojas", exact: true }));
    expect((await envio).postDataJSON()).toEqual({ query: options[0]!.query });
    expect(r.sentence).toContain("Camilo Rojas");
    await expect(respuesta(app)).toContainText(r.sentence);
  });

  test("A22 · dos etiquetas casi iguales: pregunta cuál y la opción tocada responde con esa (aclaración real)", async ({ app }) => {
    await abrirRedzy(app);
    const sello = marca();
    await crearEtiqueta(app.request, `Doble ${sello}`);
    await crearEtiqueta(app.request, `doble ${sello}`);
    await preguntar(app, `las conversaciones con la etiqueta «DOBLE ${sello}»`);
    await expect(deRedzy(app).last()).toContainText(`¿Cuál etiqueta «DOBLE ${sello}»?`);
    await expect(hilo(app).getByRole("button", { name: `doble ${sello}`, exact: true })).toBeVisible();
    const r = await tocar(app, hilo(app).getByRole("button", { name: `Doble ${sello}`, exact: true }));
    expect(r.sentence).toContain(`con la etiqueta «Doble ${sello}»`);
    await expect(respuesta(app)).toContainText(r.sentence);
  });

  test("A24 · más de 12 meses: dice el máximo y no muestra cifras", async ({ app }) => {
    await abrirRedzy(app);
    await preguntar(app, "el informe de los últimos 400 días");
    await expect(deRedzy(app).last()).toContainText("Puedo mirar hasta 12 meses. Dime un periodo más corto.");
    await expect(cifras(app)).toHaveCount(0);
  });

  test("A26 · sin IA o con el tope del día agotado: el aviso de siempre y ninguna cifra (el 503 se simula)", async ({ app }) => {
    await abrirRedzy(app);
    const avisos = ["Redzy no está disponible", "No se pudo atender la tarea: Redzy agotó su tope de hoy. Conecta tu propia IA o vuelve mañana."];
    for (const message of avisos) {
      await app.route("**/api/redzy/pedir", (r) => r.fulfill({ status: 503, json: { statusCode: 503, message } }));
      await escribir(app, "dígame las conversaciones de hoy");
      await expect(deRedzy(app).last()).toContainText(message);
    }
    await expect(cifras(app)).toHaveCount(0);
  });

  test("A44 · dos preguntas en un mensaje: responde la primera y avisa que la otra va aparte", async ({ app }) => {
    await abrirRedzy(app);
    const plan = await preguntar(app, "dígame las conversaciones de hoy y mis seguimientos");
    await expect(respuesta(app)).toContainText(plan.answer!.sentence);
    await expect(deRedzy(app).last()).toContainText("La otra pregunta mándamela aparte.");
    await expect(deRedzy(app)).toHaveCount(1);
  });
});

test.describe("Redzy · listas largas y «Abrir»", () => {
  // Preparar los once chats toma más que una prueba corriente.
  test.beforeEach(() => test.slow());

  test("A28 A35 · «Abrir» lleva a ese chat y, al volver y abrir a Redzy, la conversación sigue ahí", async ({ app }) => {
    await abrirRedzy(app);
    const { etiqueta } = await elLote(app.request);
    const r = (await preguntar(app, `las sin responder con la etiqueta «${etiqueta}»`)).answer!;
    const [primera] = r.list!.items;
    const fila = respuesta(app).getByTestId("redzy-fila").first();
    await expect(fila).toContainText(primera!.title);
    await fila.getByRole("link", { name: /^Abrir/ }).or(fila.getByRole("button", { name: /^Abrir/ })).click();
    await expect(app).toHaveURL(new RegExp(`${primera!.href}(\\?|$)`));
    await expect(panel(app)).toBeHidden();

    await app.goBack();
    await expect(app).toHaveURL(/\/inicio/);
    await abrirPanel(app);
    await expect(turnos(app)).toHaveCount(2);
    await expect(respuesta(app)).toContainText(r.sentence);
  });

  test("A29 · con más de 10 que la Bandeja puede mostrar igual, «Ver los 11 en la Bandeja» abre esa misma lista", async ({ app }) => {
    await abrirRedzy(app);
    const { etiqueta, etiquetaId } = await elLote(app.request);
    await preguntar(app, `las sin responder con la etiqueta «${etiqueta}»`);
    await expect(respuesta(app).getByTestId("redzy-fila")).toHaveCount(10);
    const enlace = respuesta(app).getByRole("link", { name: `Ver los ${DEL_LOTE} en la Bandeja` });
    await expect(enlace).toHaveAttribute("href", `/bandeja?vista=sin-responder&etiqueta=${etiquetaId}`);
    await enlace.click();
    await expect(app).toHaveURL(new RegExp(`/bandeja\\?.*etiqueta=${etiquetaId}`));
    await expect(panel(app)).toBeHidden();

    const enLaApi = (await api<{ items: { id: string }[] }>(app.request, "GET", `/conversations?view=unanswered&tagId=${etiquetaId}`)).items.map((c) => c.id).sort();
    await expect
      .poll(() => app.locator('main a[href^="/bandeja/"]').evaluateAll((els) => [...new Set(els.map((e) => e.getAttribute("href")!.split("?")[0]!.split("/")[2]!))].sort()))
      .toEqual(enLaApi);
  });

  test("A30 · cuando ninguna pantalla puede mostrar esa lista, «Ver más» trae los siguientes en el chat", async ({ app }) => {
    await abrirRedzy(app);
    const { etiqueta } = await elLote(app.request);
    await preguntar(app, `dígame las conversaciones de hoy con la etiqueta «${etiqueta}»`);
    await expect(respuesta(app).getByTestId("redzy-fila")).toHaveCount(10);
    const envio = app.waitForRequest("**/api/redzy/consultar");
    await tocar(app, respuesta(app).getByRole("button", { name: "Ver más" }));
    expect((await envio).postDataJSON().cursor).toBeTruthy();

    const filas = hilo(app).getByTestId("redzy-fila");
    await expect(filas).toHaveCount(DEL_LOTE);
    expect(new Set((await filas.allTextContents()).map((t) => t.match(/Lote \d+ [A-K]/)?.[0])).size).toBe(DEL_LOTE);
    await expect(deRedzy(app).last().getByRole("button", { name: "Ver más" })).toHaveCount(0);
  });

  test("A40 · en celular, una respuesta con cifras y lista cabe sin desplazarse de lado y todo lo táctil mide 44 px", async ({ app }) => {
    test.skip(!enCelular(app), "Es la medida de celular (360 a 390 de ancho)");
    await abrirRedzy(app);
    const { etiqueta } = await elLote(app.request);
    await preguntar(app, `dígame las conversaciones de hoy con la etiqueta «${etiqueta}»`);
    await expect(respuesta(app).getByTestId("redzy-fila")).toHaveCount(10);
    await expect(respuesta(app).getByTestId("redzy-cifra")).toHaveCount(3);
    await quieto(panel(app));

    expect(await desplazamientoHorizontal(app)).toBe(0);
    const conDesliz = await panel(app).evaluate((el) => [el, ...el.querySelectorAll("*")].filter((e) => ["auto", "scroll"].includes(getComputedStyle(e).overflowX) && e.scrollWidth > e.clientWidth + 1).length);
    expect(conDesliz).toBe(0);
    expect(await auditar(app)).toEqual([]);
    const ancho = app.viewportSize()!.width;
    for (const control of await panel(app).locator("button:visible, a:visible, textarea:visible").all()) {
      const c = (await control.boundingBox())!;
      const nombre = (await control.textContent())?.trim() || (await control.getAttribute("aria-label")) || "control";
      expect(Math.min(c.width, c.height), nombre).toBeGreaterThanOrEqual(43.5);
      expect(c.x, nombre).toBeGreaterThanOrEqual(0);
      expect(c.x + c.width, nombre).toBeLessThanOrEqual(ancho + 0.5);
    }
  });
});

/** Arrastra hacia abajo desde ese punto, más allá de los 90 px que cierran la hoja. */
async function deslizar(page: Page, desde: Locator) {
  const c = (await desde.boundingBox())!;
  const [x, y] = [c.x + c.width / 2, c.y + c.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + 220, { steps: 10 });
  await page.mouse.up();
}

test.describe("Redzy · deslizar la cabecera en celular", () => {
  test("A40 · desde su texto cierra el chat; empezando en «Nueva» o en «Cerrar» no, y el botón responde", async ({ app }) => {
    test.skip(!enCelular(app), "Deslizar para cerrar es de celular");
    await abrirRedzy(app);
    await tocar(app, sugerida(app, /^Esta semana/));
    await expect(respuesta(app)).toBeVisible();
    await quieto(panel(app));
    await deslizar(app, escenario(app).getByText("Listo para ayudarte"));
    await expect(panel(app)).toBeHidden();

    await abrirPanel(app);
    await expect(turnos(app)).toHaveCount(2);
    await quieto(panel(app));
    await deslizar(app, nueva(app));
    await expect(panel(app)).toBeVisible();
    await expect(turnos(app)).toHaveCount(2);
    await nueva(app).click();
    await expect(turnos(app)).toHaveCount(0);

    await tocar(app, sugerida(app, /^Esta semana/));
    await expect(respuesta(app)).toBeVisible();
    await quieto(panel(app));
    const cerrar = panel(app).getByRole("button", { name: "Cerrar" });
    await deslizar(app, cerrar);
    await expect(panel(app)).toBeVisible();
    await cerrar.click();
    await expect(panel(app)).toBeHidden();
  });
});

test.describe("Redzy · pantallas difíciles", () => {
  test("A40 · con poca altura (celular acostado) la caja y «Cerrar» siguen a la vista y Redzy saluda igual", async ({ app }) => {
    test.skip(!enCelular(app), "Es la medida de celular");
    await app.setViewportSize({ width: 740, height: 360 });
    await abrirRedzy(app);
    await quieto(panel(app));
    await expect(caja(app)).toBeInViewport({ ratio: 0.99 });
    await expect(panel(app).getByRole("button", { name: "Cerrar" })).toBeInViewport({ ratio: 0.99 });
    await expect(panel(app).getByText(`¡Hola, ${primerNombre("gerente")}!`)).toBeVisible();
    await expect(sugeridas(app)).toHaveCount(4);
    await expect(escenario(app)).toHaveCount(1);
  });

  test("A40 · en celular una cifra de dinero grande no se parte en mitad del número (la respuesta se simula)", async ({ app }) => {
    test.skip(!enCelular(app), "Es la medida de celular");
    await app.route("**/api/redzy/consultar", async (route) => {
      const res = await route.fetch();
      const cuerpo = (await res.json()) as { answer: { figures: { label: string; value: number | string }[] } };
      cuerpo.answer.figures = [
        { label: "Chats atendidos", value: 1250 },
        { label: "Ventas", value: "$\u00a01.250.000.000 · 12 ventas" },
      ];
      await route.fulfill({ response: res, json: cuerpo });
    });
    await abrirRedzy(app);
    await tocar(app, sugerida(app, /^Esta semana/));
    await expect(cifras(app)).toHaveCount(2);
    await quieto(panel(app));
    const partidas = await cifras(app).locator("dd").evaluateAll((dds) =>
      dds
        .filter((dd) => {
          const numero = document.createRange();
          numero.selectNodeContents(dd.firstChild!);
          return numero.getClientRects().length > 1;
        })
        .map((dd) => dd.textContent),
    );
    expect(partidas).toEqual([]);
  });
});

test.describe("Redzy · como el boceto (las respuestas se simulan)", () => {
  const conAtajo = (frase: string) => ({
    kind: "answer",
    message: frase,
    needsClarification: false,
    items: [],
    answer: {
      query: { type: "CONVERSATIONS", state: "UNANSWERED" },
      sentence: frase,
      figures: [{ label: "Sin responder", value: 2 }],
      chips: [{ label: "Sin leer", query: { type: "CONVERSATIONS", state: "UNREAD" } }],
      list: { title: "Sin responder · la que más espera, primero", total: 1, items: [{ key: "a", kind: "chat", title: "Ana", detail: "Espera hace 5 min" }] },
    },
  });

  test("T025 · los atajos son de la última respuesta, lo contado va en negrita y la lista dice su orden", async ({ app }) => {
    await app.route("**/api/redzy/pedir", (r) => r.fulfill({ json: conAtajo(`En los últimos 7 días te escribieron 8 personas y 3 siguen sin respuesta en «VIP 2 chats» (${(r.request().postDataJSON() as { text: string }).text}, año 2026). Encontré 4 con «7». Tienes 6 seguimientos: 1 vencido, 2 de hoy y 5 próximos. La IA pasó 9 a un asesor. Hoy a Asesor 2 le escribió 1 persona. Del 12 al 13 de mayo.`) }));
    await abrirRedzy(app);
    for (const frase of ["uno", "otro"]) {
      await escribir(app, frase);
      await expect(respuesta(app)).toContainText(frase);
    }
    await expect(hilo(app).getByTestId("redzy-atajo")).toHaveCount(1);
    await expect(turnos(app).last().getByTestId("redzy-atajo")).toBeVisible();
    // Se resalta lo contado; el periodo, el año y el nombre de la etiqueta no.
    await expect(respuesta(app).locator("strong")).toHaveText(["8 personas", "3", "4", "6 seguimientos", "1", "2", "5", "9", "1 persona"]);
    await expect(respuesta(app).getByRole("heading")).toContainText("Sin responder · la que más espera, primero");
  });

  test("T025 · al abrir se ve también la tarea de ejemplo, sin deslizar", async ({ app }) => {
    await abrirRedzy(app);
    await quieto(panel(app));
    await expect(panel(app).getByRole("button", { name: /Etiqueta como interesados/ })).toBeInViewport({ ratio: 1 });
  });
});

test.describe("Redzy · al abrir en el plan Básico", () => {
  test.use({ rol: "asesor" });

  test("R1 · no ofrece los seguimientos: en su lugar, quién le escribió hoy", async ({ app }) => {
    // La cuenta de demostración es «Profesional»: la sesión llega marcada como básica, igual que la manda el servidor.
    const sesion = JSON.parse(sesionDe("asesor")) as { user: { accounts: object[] } };
    sesion.user.accounts = sesion.user.accounts.map((c) => ({ ...c, plan: "Básico", basico: true }));
    await app.route("**/api/auth/refresh", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(sesion) }));
    await abrirRedzy(app);
    await expect(panel(app).getByRole("button", { name: /Quién me escribió/ })).toBeVisible();
    await expect(panel(app).getByRole("button", { name: /Mis seguimientos/ })).toHaveCount(0);
  });
});
