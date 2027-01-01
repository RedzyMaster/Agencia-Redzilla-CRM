import type { Page } from "@playwright/test";
import { abrir, expect, sesionDe, test, tocarAsentado, USUARIOS, type Rol } from "./fixtures";

/**
 * Redzy · privacidad del chat (redzy-preguntar): la conversación es de una persona en una cuenta. Todo pasa en la misma
 * pestaña y sin recargar (recargar ya borra la memoria y no probaría nada). Se pregunta con una sugerida: no gasta IA.
 */
interface Previa {
  sentence: string;
  nombres: string[];
}
interface Cuenta {
  id: string;
  name: string;
}
interface Sesion {
  accessToken: string;
  user: { whatsapp?: string | null; accounts: (Cuenta & { porOperador?: boolean })[] };
}

const enCelular = (page: Page) => (page.viewportSize()?.width ?? 1280) < 768;
const panel = (page: Page) => page.getByRole("dialog", { name: "Redzy" });
const hilo = (page: Page) => panel(page).getByTestId("redzy-hilo");
const turnos = (page: Page) => hilo(page).getByTestId("redzy-turno");
const sinResponder = (page: Page) => panel(page).getByTestId("redzy-sugerida").filter({ hasText: /^Sin responder/ });
const sesion = (rol: Rol) => JSON.parse(sesionDe(rol)) as Sesion;

async function abrirPanel(page: Page) {
  if (!(await panel(page).isVisible())) {
    if (enCelular(page)) await page.getByTestId("redzy-en-barra").or(page.getByTestId("redzy-en-chat")).click();
    else {
      const boton = page.getByRole("button", { name: "Redzy, tu asistente" }).first();
      const ayuda = page.getByRole("switch", { name: "Ayuda" });
      await expect(boton.or(ayuda).first()).toBeVisible();
      // Al ingresar, «Ayuda» entra apagada y con ella el botón de Redzy del computador.
      if ((await ayuda.count()) && !(await ayuda.isChecked())) await ayuda.click();
      await tocarAsentado(boton);
    }
  }
  await expect(panel(page)).toBeVisible();
  await expect(hilo(page)).toBeVisible();
}
async function cerrarPanel(page: Page) {
  await panel(page).getByRole("button", { name: "Cerrar" }).click();
  await expect(panel(page)).toBeHidden();
}

/** Deja una conversación con datos de la cuenta y devuelve lo que no debe volver a verse. */
async function conversar(page: Page): Promise<Previa> {
  await abrirPanel(page);
  const llega = page.waitForResponse((r) => r.url().endsWith("/api/redzy/consultar"));
  await sinResponder(page).click();
  const { answer } = (await (await llega).json()) as { answer: { sentence: string; list?: { items: { title: string }[] } } };
  await expect(turnos(page)).toHaveCount(2);
  await expect(hilo(page)).toContainText(answer.sentence);
  return { sentence: answer.sentence, nombres: answer.list?.items.map((i) => i.title) ?? [] };
}

async function chatVacio(page: Page, previa: Previa) {
  await abrirPanel(page);
  await expect(turnos(page)).toHaveCount(0);
  await expect(panel(page)).not.toContainText(previa.sentence);
  for (const nombre of previa.nombres) await expect(panel(page)).not.toContainText(nombre);
}

async function delMenu(page: Page, opcion: string) {
  await page.getByRole("button", { name: enCelular(page) ? "Más secciones y perfil" : "Menú de mi perfil" }).click();
  await page.getByRole("menuitem", { name: opcion }).click();
}

/** Otra persona ingresa en la misma pestaña. El ingreso se contesta con su sesión de la corrida: no viaja ninguna clave real. */
async function entraOtraPersona(page: Page, rol: Rol) {
  const body = sesionDe(rol);
  await page.route("**/api/auth/login", (r) => r.fulfill({ contentType: "application/json", body }));
  await page.route("**/api/auth/refresh", (r) => r.fulfill({ contentType: "application/json", body }));
  await page.getByRole("button", { name: "Entrar con contraseña" }).click();
  await page.locator('input[name="email"]').fill(USUARIOS[rol]);
  await page.locator('input[name="password"]').fill("clave-de-prueba");
  await page.getByRole("button", { name: "Ingresar", exact: true }).click();
  await expect(page).not.toHaveURL(/\/login/, { timeout: 20_000 });
  await expect(page.locator("main").first()).toBeVisible();
}

/** Lo que la pantalla pida para esa cuenta sale con la sesión de `rol`, que sí es miembro de ella. */
async function prestarCuenta(page: Page, cuentaId: string, rol: Rol) {
  const { accessToken } = sesion(rol);
  await page.route("**/api/**", (route) => {
    const r = route.request();
    if (r.headers()["x-account-id"] !== cuentaId || r.url().includes("/api/admin")) return route.fallback();
    return route.fallback({ headers: { ...r.headers(), authorization: `Bearer ${accessToken}` } });
  });
}

/** El gerente queda con dos cuentas: la suya y la de la otra empresa de la demostración. */
async function conDosCuentas(page: Page) {
  const mia = sesion("gerente");
  const propia = mia.user.accounts[0]!;
  const otra = sesion("otraEmpresa").user.accounts[0]!;
  mia.user.accounts = [propia, otra];
  // Sin esto, en la cuenta donde es dueño saldría la ventana que pide el WhatsApp.
  mia.user.whatsapp = "+573000000000";
  await prestarCuenta(page, otra.id, "otraEmpresa");
  await page.route("**/api/auth/refresh", (r) => r.fulfill({ json: mia }));
  return { propia, otra };
}
async function cambiarDeCuenta(page: Page, de: Cuenta, a: Cuenta) {
  await page.locator("aside").getByRole("button", { name: new RegExp(de.name) }).first().click();
  await page.getByRole("menuitem", { name: new RegExp(a.name) }).click();
  await expect(page).toHaveURL(/\/bandeja/);
}

/** La sesión vence al tocar algo que pide datos: el servidor lo rechaza y no deja renovarla. */
async function vencerSesion(page: Page) {
  await page.route("**/api/auth/refresh", (r) => r.fulfill({ status: 401, json: { message: "sin sesión" } }));
  await page.route("**/api/redzy/consultar", (r) => r.fulfill({ status: 401, json: { message: "sesión vencida" } }));
  await hilo(page).getByTestId("redzy-atajo").first().click();
  await expect(page).toHaveURL(/\/login/);
  await page.unroute("**/api/redzy/consultar");
}

async function salir(page: Page) {
  await cerrarPanel(page);
  await page.route("**/api/auth/refresh", (r) => r.fulfill({ status: 401, json: { message: "sin sesión" } }));
  await delMenu(page, "Cerrar sesión");
  await expect(page).toHaveURL(/\/login/);
}

/**
 * La misma persona vuelve primero, sin nadie en medio: así se ve que el chat se borró al salir, y no solo cuando otro lo
 * usa. Después sale otra vez y entra otra persona.
 */
test.describe("Redzy · cerrar sesión y sesión vencida", () => {
  for (const [titulo, seVa] of [
    ["A37 · al cerrar sesión el chat se borra: ni quien vuelve ni quien entra después lo ve", salir],
    ["A37 · si la sesión vence el chat se borra: ni quien vuelve ni quien entra después lo ve", vencerSesion],
  ] as const) {
    test(titulo, async ({ app }) => {
      // Dos ingresos y dos conversaciones: no cabe en el tope normal si la pantalla compila en frío.
      test.slow();
      // El cierre no llega al servidor: la sesión de la corrida la usan las demás pruebas.
      await app.route("**/api/auth/logout", (r) => r.fulfill({ status: 204 }));
      await abrir(app, "/inicio");

      const previa = await conversar(app);
      await seVa(app);
      await entraOtraPersona(app, "gerente");
      await chatVacio(app, previa);

      const otraVez = await conversar(app);
      await seVa(app);
      await entraOtraPersona(app, "asesor");
      await chatVacio(app, otraVez);
      await expect(panel(app).getByText("¡Hola, Camilo!")).toBeVisible();
    });
  }
});

test.describe("Redzy · cambiar de cuenta", () => {
  test("A38 · el chat queda vacío y la pregunta siguiente no lleva nada de la cuenta anterior", async ({ app }) => {
    test.skip(enCelular(app), "El selector de cuenta está en la barra lateral, desde 768 px");
    const { propia, otra } = await conDosCuentas(app);
    await abrir(app, "/inicio");
    const previa = await conversar(app);
    await cerrarPanel(app);
    await cambiarDeCuenta(app, propia, otra);
    await chatVacio(app, previa);

    const envio = app.waitForRequest("**/api/redzy/pedir");
    await panel(app).getByRole("textbox", { name: "Tarea para Redzy" }).fill("¿y ayer?");
    await panel(app).getByRole("button", { name: "Enviar a Redzy" }).click();
    expect((await envio).postDataJSON()).toEqual({ text: "¿y ayer?" });

    // Al volver a la cuenta de antes tampoco reaparece: se borró al cambiar.
    await cerrarPanel(app);
    await cambiarDeCuenta(app, otra, propia);
    await chatVacio(app, previa);
  });

  test("A38 · ir a otra cuenta y volver, sin usar Redzy allá, también borra el chat", async ({ app }) => {
    test.skip(enCelular(app), "El selector de cuenta está en la barra lateral, desde 768 px");
    const { propia, otra } = await conDosCuentas(app);
    await abrir(app, "/inicio");
    const previa = await conversar(app);
    await cerrarPanel(app);
    await cambiarDeCuenta(app, propia, otra);
    await cambiarDeCuenta(app, otra, propia);
    await chatVacio(app, previa);
  });

  test("A38 · una respuesta que llega después de cambiar de cuenta se descarta", async ({ app }) => {
    test.skip(enCelular(app), "El selector de cuenta está en la barra lateral, desde 768 px");
    const { propia, otra } = await conDosCuentas(app);
    await abrir(app, "/inicio");
    await abrirPanel(app);
    let soltar: () => void = () => undefined;
    const compuerta = new Promise<void>((ok) => (soltar = ok));
    await app.route("**/api/redzy/consultar", async (route) => {
      await compuerta;
      await route.fallback();
    });
    await sinResponder(app).click();
    await expect(hilo(app).locator('[data-testid="redzy-turno"][data-de="persona"]')).toHaveCount(1);
    await cerrarPanel(app);
    await cambiarDeCuenta(app, propia, otra);

    const llega = app.waitForResponse((r) => r.url().endsWith("/api/redzy/consultar"));
    soltar();
    const res = await llega;
    const { answer } = (await res.json()) as { answer: { sentence: string } };
    await res.finished();
    // Dos cuadros: lo que la pantalla fuera a hacer con la respuesta ya lo hizo.
    await app.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))));
    await abrirPanel(app);
    await expect(turnos(app)).toHaveCount(0);
    await expect(panel(app)).not.toContainText(answer.sentence);

    await cerrarPanel(app);
    await cambiarDeCuenta(app, otra, propia);
    await chatVacio(app, { sentence: answer.sentence, nombres: [] });
  });
});

/* Lo que el panel recuerda fuera del hilo: lo escrito, el «Deshacer» y lo que está haciendo. Aquí lo que se propone y se hace va simulado. */
const caja = (page: Page) => panel(page).getByRole("textbox", { name: "Tarea para Redzy" });
const avisoDeshacer = (page: Page) => panel(page).getByTestId("redzy-aviso-deshacer");
async function escribir(page: Page, frase: string) {
  await caja(page).fill(frase);
  await panel(page).getByRole("button", { name: "Enviar a Redzy" }).click();
}
const dosCuadros = (page: Page) => page.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))));

const tarea = (titulo: string) => ({ type: "CREATE_FOLLOWUP", title: titulo, count: null, examples: [], warnings: [], approved: { type: "CREATE_FOLLOWUP", title: titulo }, href: null, blocked: null });
const hecha = (titulo: string) => ({ ok: true, changed: 1, message: `Listo: ${titulo}.`, title: `Creó ${titulo}`, actionId: titulo, reversible: true, undoUntil: new Date(Date.now() + 60_000).toISOString() });

/** «pregunta…» devuelve una pregunta; «dos…», dos tareas; lo demás, una. */
async function simularPedidos(page: Page) {
  await page.route("**/api/redzy/pedir", (r) => {
    const { text } = r.request().postDataJSON() as { text: string };
    if (text.startsWith("pregunta")) return r.fulfill({ json: { kind: "clarify", message: "¿De cuál?", needsClarification: true, items: [] } });
    const items = (text.startsWith("dos") ? ["la primera tarea", "la segunda tarea"] : ["la primera tarea"]).map(tarea);
    return r.fulfill({ json: { kind: "plan", message: "Esto es lo que haría.", needsClarification: false, items } });
  });
}
/** Retiene las ejecuciones hasta que la prueba las suelta y anota con qué cuenta salió cada una. */
async function retenerEjecuciones(page: Page) {
  const cuentas: string[] = [];
  let soltar: () => void = () => undefined;
  const compuerta = new Promise<void>((ok) => (soltar = ok));
  await page.route("**/api/redzy/ejecutar", async (route) => {
    cuentas.push(route.request().headers()["x-account-id"]!);
    await compuerta;
    const { action } = route.request().postDataJSON() as { action: { title: string } };
    await route.fulfill({ json: hecha(action.title) });
  });
  return { cuentas, soltar: () => soltar() };
}
/** Aprueba, cierra el panel con la acción aún sin terminar, cambia de cuenta y solo entonces la deja terminar. */
async function cambiarMientrasSeHace(page: Page, frase: string, soltar: () => void, de: Cuenta, a: Cuenta) {
  await abrir(page, "/inicio");
  await abrirPanel(page);
  await escribir(page, frase);
  const sale = page.waitForRequest("**/api/redzy/ejecutar");
  await panel(page).getByRole("button", { name: "Sí, hazlo" }).click();
  await sale;
  await cerrarPanel(page);
  await cambiarDeCuenta(page, de, a);
  const llega = page.waitForResponse((r) => r.url().endsWith("/api/redzy/ejecutar"));
  soltar();
  await (await llega).finished();
  // Dos cuadros: lo que la pantalla fuera a hacer con la respuesta ya lo hizo.
  await dosCuadros(page);
}

test.describe("Redzy · lo que el panel recuerda es de una cuenta", () => {
  test("A38 · lo escrito, el «Deshacer» y el aviso de «muy largo» no pasan a la otra cuenta", async ({ app }) => {
    test.skip(enCelular(app), "El selector de cuenta está en la barra lateral, desde 768 px");
    const { propia, otra } = await conDosCuentas(app);
    await simularPedidos(app);
    await app.route("**/api/redzy/ejecutar", (r) => r.fulfill({ json: hecha("la primera tarea") }));
    await abrir(app, "/inicio");
    await abrirPanel(app);
    await escribir(app, "una tarea");
    await panel(app).getByRole("button", { name: "Sí, hazlo" }).click();
    await expect(avisoDeshacer(app)).toBeVisible();
    // La hora se detiene: así el aviso no se vence solo mientras se cambia de cuenta.
    await app.clock.setFixedTime(Date.now());
    await escribir(app, "pregunta por algo");
    await expect(turnos(app).last()).toContainText("¿De cuál?");
    await escribir(app, "a".repeat(590));
    await expect(panel(app).getByText(/queda muy largo/)).toBeVisible();
    await cerrarPanel(app);
    await cambiarDeCuenta(app, propia, otra);

    await abrirPanel(app);
    await expect(avisoDeshacer(app)).toHaveCount(0);
    await expect(panel(app).getByText(/queda muy largo/)).toHaveCount(0);
    await expect(caja(app)).toHaveValue("");
  });

  test("A38 · una acción que termina después de cambiar de cuenta no deja su «Deshacer» en la otra", async ({ app }) => {
    test.skip(enCelular(app), "El selector de cuenta está en la barra lateral, desde 768 px");
    const { propia, otra } = await conDosCuentas(app);
    await simularPedidos(app);
    const { soltar } = await retenerEjecuciones(app);
    // La hora detenida: el aviso no se vence solo, así que si apareciera en la otra cuenta se vería.
    await app.clock.setFixedTime(Date.now());
    await cambiarMientrasSeHace(app, "una tarea", soltar, propia, otra);
    await abrirPanel(app);
    await expect(avisoDeshacer(app)).toHaveCount(0);
  });

  test("A38 · al volver a la cuenta con la acción sin terminar, no queda nada que aprobar otra vez", async ({ app }) => {
    test.skip(enCelular(app), "El selector de cuenta está en la barra lateral, desde 768 px");
    const { propia, otra } = await conDosCuentas(app);
    await simularPedidos(app);
    const { cuentas, soltar } = await retenerEjecuciones(app);
    await abrir(app, "/inicio");
    await abrirPanel(app);
    await escribir(app, "una tarea");
    const sale = app.waitForRequest("**/api/redzy/ejecutar");
    await panel(app).getByRole("button", { name: "Sí, hazlo" }).click();
    await sale;
    await cerrarPanel(app);
    await cambiarDeCuenta(app, propia, otra);
    await cambiarDeCuenta(app, otra, propia);
    await abrirPanel(app);
    await expect(turnos(app)).toHaveCount(0);
    await expect(panel(app).getByRole("button", { name: "Sí, hazlo" })).toHaveCount(0);
    soltar();
    expect(cuentas).toEqual([propia.id]);
  });

  test("A38 · si la cuenta cambia entre una acción y otra, lo que falta no se hace en la cuenta nueva", async ({ app }) => {
    test.skip(enCelular(app), "El selector de cuenta está en la barra lateral, desde 768 px");
    const { propia, otra } = await conDosCuentas(app);
    await simularPedidos(app);
    const { cuentas, soltar } = await retenerEjecuciones(app);
    await cambiarMientrasSeHace(app, "dos tareas", soltar, propia, otra);
    expect(cuentas).toEqual([propia.id]);
  });
});

test.describe("Redzy · soporte entra a una cuenta", () => {
  test.use({ rol: "operador" });

  test("A38 · al entrar como soporte a otra cuenta, el chat queda vacío", async ({ app }) => {
    // El operador de la demostración no tiene cuenta propia: se le presta la del gerente.
    const operador = sesion("operador");
    const propia = { ...sesion("gerente").user.accounts[0]!, porOperador: false };
    operador.user.accounts = [propia, ...operador.user.accounts.filter((c) => c.id !== propia.id)];
    await prestarCuenta(app, propia.id, "gerente");
    await app.route("**/api/auth/refresh", (r) => r.fulfill({ json: operador }));

    await abrir(app, "/inicio");
    const previa = await conversar(app);
    await cerrarPanel(app);
    await delMenu(app, "Volver al administrador");
    await expect(app).toHaveURL(/\/admin\/empresas/);
    const empresa = (enCelular(app) ? app.getByTestId("tarjeta-empresa") : app.getByRole("row")).filter({ hasText: "Clínica Sonrisa" });
    await empresa.getByRole("button", { name: "Entrar" }).click();
    const ventana = app.getByRole("dialog", { name: "Entrar a ver la empresa" });
    await ventana.getByLabel("Motivo").fill("Revisar la cuenta por soporte");
    await ventana.getByRole("button", { name: "Entrar" }).click();
    await expect(app).toHaveURL(/\/bandeja/, { timeout: 20_000 });
    const aviso = app.getByTestId("aviso-de-soporte");
    await expect(aviso).toBeVisible();

    await chatVacio(app, previa);
    await cerrarPanel(app);
    // Se sale para no dejar abierta la entrada de soporte.
    await aviso.getByRole("button", { name: "Salir" }).click();
    await expect(app).toHaveURL(/\/admin\/empresas/);
  });
});
