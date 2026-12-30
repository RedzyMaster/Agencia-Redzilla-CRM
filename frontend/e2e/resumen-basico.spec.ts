/**
 * A1 · El Resumen del plan Básico: qué atender hoy, en celular y en computador. Las cifras reales las prueba
 * backend/test/resumen.e2e-spec.ts; aquí la respuesta va puesta para ver cada estado.
 */
import type { Page } from "@playwright/test";
import { abrir, desplazamientoHorizontal, expect, sesionDe, test, type Rol } from "./fixtures";

const enHoras = (h: number) => new Date(Date.now() + h * 3_600_000 + 60_000).toISOString();

const periodo = { desde: "2026-12-23", hasta: "2026-12-29", unidad: "day" };
const dias = ["23", "24", "25", "26", "27", "28", "29"];
const detalle = (n: number) => ({
  porDia: dias.map((d, i) => ({ dia: `2026-12-${d}`, nuevos: n && i % 3, recurrentes: n && i, recibidos: n && 10 + i, enviados: n && 12 + i, minutos: n ? 30 - i * 2 : null, pronto: n ? 40 + i * 3 : null, quieren: n && i % 4, creados: n && 1 + (i % 3) })),
  antes: { recibidos: n && 77, enviados: n && 95 },
  contactos: n && 312,
  volvieron: n && 29,
  interes: { escribieron: n && 48, duda: n && 21, precio: n && 15, comprar: n && 7, reclamo: n && 2 },
  origen: n ? [{ fuente: "Escribió directo", chats: 34 }, { fuente: "Promo con un título de anuncio larguísimo que no cabe", chats: 14 }] : [],
  rapidez: { menos15: n && 28, hasta60: n && 11, mas60: n && 5, sin: n && 4 },
  quien: { equipo: n && 31, ia: n && 13, automatico: 0, sin: n && 4 },
  aPersona: n && 5,
});

const lleno = () => ({
  periodo,
  enVentana: 8,
  detalle: detalle(1),
  porResponder: {
    chats: [
      { conversationId: "c1", name: "Zora Pérez", preview: "¿Cuánto vale el grande?", closesAt: enHoras(2), urgent: true },
      { conversationId: "c2", name: "Cristian con un nombre larguísimo que no cabe en una sola línea", preview: null, closesAt: enHoras(21), urgent: false },
    ],
    waiting: 3,
    closingSoon: 1,
    closed: 1,
  },
  compradores: [{ conversationId: "c1", name: "Zora Pérez", tag: "Pide precio" }],
  cifras: { escribieron: { value: 48, change: 33 }, esperando: 3, respuesta: { minutes: 12, previous: 16, pronto: 58, prontoAntes: 49 }, contactosNuevos: { value: 13, change: -10 }, quieren: { value: 7, previous: 5 } },
  horas: [[0, 0, 0, 0], [0, 0, 1, 0], [0, 0, 0, 0], [1, 0, 9, 0], [0, 0, 3, 0], [0, 0, 0, 0], [0, 0, 0, 0]],
  equipo: { personas: [{ userId: "u1", name: "Edwin", waiting: 2, chats: 21, minutos: 9 }, { userId: "u2", name: "Laura", waiting: 0, chats: 0, minutos: null }], sinAsignar: 1 },
});

const vacio = () => ({
  periodo,
  enVentana: 0,
  detalle: detalle(0),
  porResponder: { chats: [], waiting: 0, closingSoon: 0, closed: 0 },
  compradores: [],
  cifras: { escribieron: { value: 0, change: 0 }, esperando: 0, respuesta: { minutes: null, previous: null, pronto: null, prontoAntes: null }, contactosNuevos: { value: 0, change: 0 }, quieren: { value: 0, previous: 0 } },
  horas: Array.from({ length: 7 }, () => [0, 0, 0, 0]),
  equipo: { personas: [], sinAsignar: 0 },
});

async function preparar(page: Page, respuesta: () => object, rol: Rol = "propietario") {
  const sesion = JSON.parse(sesionDe(rol)) as { user: { accounts: object[] } };
  sesion.user.accounts = sesion.user.accounts.map((c) => ({ ...c, plan: "Básico", basico: true }));
  await page.route("**/api/auth/refresh", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(sesion) }));
  await page.route("**/api/analytics/resumen*", (route) => route.fulfill({ json: respuesta() }));
}

const enCelular = (page: Page) => (page.viewportSize()?.width ?? 1280) < 768;

test.describe("dueño", () => {
  test.use({ rol: "propietario" });

  test("con clientes esperando: lo urgente arriba, su chat a un toque y las cifras", async ({ app }, info) => {
    await preparar(app, lleno);
    await abrir(app, "/inicio");
    const saludo = app.getByTestId("saludo");
    await expect(saludo.getByRole("heading", { level: 2 })).toHaveText("2 clientes te esperan. 1 se cierra en menos de 4 horas.");
    await expect(saludo.getByRole("link", { name: "Responder a Zora" })).toHaveAttribute("href", "/bandeja/c1");
    const lista = app.getByTestId("por-responder");
    await expect(lista.getByText("quedan 2 h")).toBeVisible();
    await expect(lista.getByText("Te envió un archivo")).toBeVisible();
    await expect(lista.getByText("1 ya pasó las 24 h: solo plantilla")).toBeVisible();
    await expect(app.getByTestId("quieren-comprar").getByText("Pide precio")).toBeVisible();
    const cifras = app.getByTestId("cifras-resumen");
    for (const texto of ["48", "▲ 33 % más", "12 min", "▼ 4 min más rápido", "▼ 10 % menos"]) await expect(cifras.getByText(texto, { exact: true })).toBeVisible();
    await expect(app.getByTestId("en-ventana").getByText("8 personas pueden recibir un mensaje normal ahora")).toBeVisible();
    const foto = async (nombre: string) => {
      expect(await desplazamientoHorizontal(app)).toBeLessThanOrEqual(0);
      await app.screenshot({ path: `e2e/capturas/a1-resumen/${info.project.name}-${nombre}.png`, fullPage: true });
    };
    await foto("lleno");

    await app.getByRole("tab", { name: "Clientes" }).click();
    await expect(app.getByTestId("horas").getByText("jueves en la tarde")).toBeVisible();
    await expect(app.getByTestId("interes").getByText("Preguntaron precio")).toBeVisible();
    await expect(app.getByTestId("origen").getByText("Escribió directo")).toBeVisible();
    await foto("clientes");

    await app.getByRole("tab", { name: "Atención" }).click();
    await expect(app.getByTestId("equipo-ahora").getByText("Sin asignar")).toBeVisible();
    await expect(app.getByTestId("equipo-ahora").getByText("al día")).toBeVisible();
    await expect(app.getByTestId("quien-contesto").getByText("La IA sola")).toBeVisible();
    await expect(app.getByText("▲ 9 puntos")).toBeVisible();
    await foto("atencion");

    await app.getByRole("tab", { name: "Mensajes" }).click();
    await expect(app.getByTestId("mensajes-por-dia")).toBeVisible();
    await foto("mensajes");
  });

  test("en celular el saludo cabe en la primera vista y los Redzy de cada bloque se ven", async ({ app }) => {
    test.skip(!enCelular(app), "solo celular");
    await preparar(app, lleno);
    await abrir(app, "/inicio");
    // Mientras cargan los primeros pasos el saludo puede estar más abajo: se espera a que se asiente.
    await expect.poll(async () => {
      const caja = await app.getByTestId("saludo").boundingBox();
      return caja ? caja.y + caja.height : Infinity;
    }).toBeLessThanOrEqual(app.viewportSize()!.height);
    for (const pose of ["malabares", "flotador", "pesca"]) await expect(app.getByTestId(`redzy-${pose}`)).toBeVisible();
  });

  test("sin nada: cada bloque dice qué pasa o no se muestra", async ({ app }, info) => {
    await preparar(app, vacio);
    await abrir(app, "/inicio");
    await expect(app.getByTestId("saludo").getByRole("heading", { level: 2 })).toHaveText("Nadie está esperando respuesta.");
    await expect(app.getByTestId("saludo").getByRole("link", { name: "Ir a la bandeja" })).toBeVisible();
    await expect(app.getByTestId("por-responder").getByText("Todo al día", { exact: false })).toBeVisible();
    await expect(app.getByTestId("quieren-comprar")).toHaveCount(0);
    await expect(app.getByTestId("cifras-resumen").getByText("—")).toBeVisible();
    await app.getByRole("tab", { name: "Clientes" }).click();
    await expect(app.getByTestId("horas").getByText("Cuando te escriban tus clientes", { exact: false })).toBeVisible();
    await app.getByRole("tab", { name: "Atención" }).click();
    await expect(app.getByText("Aún no hay respuestas en estas fechas.")).toBeVisible();
    await app.getByRole("tab", { name: "Hoy" }).click();
    expect(await desplazamientoHorizontal(app)).toBeLessThanOrEqual(0);
    await app.screenshot({ path: `e2e/capturas/a1-resumen/${info.project.name}-vacio.png`, fullPage: true });
  });

  test("un número desconectado y una plantilla rechazada se avisan; si no hay nada, no hay aviso", async ({ app }) => {
    await preparar(app, lleno);
    await app.route("**/api/channels", (route) => route.fulfill({ json: [{ id: "n1", type: "WHATSAPP", name: "Ventas", status: "DISCONNECTED", settings: {} }] }));
    await app.route("**/api/templates", (route) => route.fulfill({ json: [{ id: "t1", name: "promo", status: "REJECTED" }] }));
    await abrir(app, "/inicio");
    const avisos = app.getByTestId("avisos");
    await expect(avisos.getByText("está desconectado", { exact: false })).toBeVisible();
    await expect(avisos.getByText("1 plantilla rechazada por WhatsApp")).toBeVisible();
    await expect(avisos.getByRole("link", { name: "Revisar" })).toHaveAttribute("href", "/ajustes?tab=canales");
    await expect(avisos.getByRole("link", { name: "Ver", exact: true })).toHaveAttribute("href", "/ajustes?tab=plantillas");
    await app.route("**/api/channels", (route) => route.fulfill({ json: [] }));
    await app.route("**/api/templates", (route) => route.fulfill({ json: [] }));
    await app.reload();
    await expect(app.getByTestId("por-responder")).toBeVisible();
    await expect(app.getByTestId("avisos")).toHaveCount(0);
  });

  test("las fechas se eligen con un atajo o en el calendario y van al servidor", async ({ app }, info) => {
    await preparar(app, lleno);
    const pedidas: string[] = [];
    app.on("request", (r) => {
      if (r.url().includes("/api/analytics/resumen")) pedidas.push(new URL(r.url()).search);
    });
    await abrir(app, "/inicio");
    const boton = app.getByTestId("filtro-fechas");
    await expect(boton).toContainText("23 dic – 29 dic");
    await boton.click();
    const ventana = app.getByRole("dialog");
    await ventana.getByRole("button", { name: "Ayer" }).click();
    await expect(ventana).toHaveCount(0);
    await expect.poll(() => pedidas.at(-1)).toMatch(/desde=\d{4}-\d\d-\d\d&hasta=/);
    await boton.click();
    await ventana.getByRole("button", { name: "Mes anterior" }).click();
    const dias = ventana.locator("button[aria-pressed][aria-label]");
    await dias.nth(2).click();
    await dias.nth(8).click();
    expect(await desplazamientoHorizontal(app)).toBeLessThanOrEqual(0);
    await app.screenshot({ path: `e2e/capturas/a1-resumen/${info.project.name}-fechas.png` });
    await ventana.getByRole("button", { name: "Aplicar" }).click();
    await expect.poll(() => pedidas.at(-1)).toMatch(/desde=\d{4}-\d\d-03&hasta=\d{4}-\d\d-09/);
    await expect(boton).toContainText("Fechas elegidas");
  });

  test("«Pregúntale a Redzy» abre el asistente", async ({ app }) => {
    await preparar(app, vacio);
    await abrir(app, "/inicio");
    await app.getByTestId("saludo").getByRole("button", { name: "Pregúntale a Redzy" }).click();
    await expect(app.getByRole("dialog")).toBeVisible();
  });
});

test.describe("asesor", () => {
  test.use({ rol: "asesor" });

  test("ve solo la parte de arriba, con lo suyo", async ({ app }) => {
    await preparar(app, () => ({ ...lleno(), equipo: null, detalle: null }), "asesor");
    await abrir(app, "/inicio");
    await expect(app.getByTestId("por-responder")).toBeVisible();
    await expect(app.getByTestId("cifras-resumen")).toBeVisible();
    await expect(app.getByRole("tab")).toHaveCount(0);
    for (const bloque of ["horas", "equipo-ahora", "redzy-y-la-ia", "ultima-difusion", "avisos"]) await expect(app.getByTestId(bloque)).toHaveCount(0);
  });
});
