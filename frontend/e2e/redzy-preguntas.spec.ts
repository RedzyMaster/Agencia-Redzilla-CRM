import { createHmac } from "node:crypto";
import type { APIRequestContext, Page } from "@playwright/test";
import { abrir, expect, sesionDe, test, type Rol } from "./fixtures";

/**
 * Redzy · preguntas (redzy-preguntar): lo que responde es lo mismo que dice la API de cada pantalla en ese momento.
 * Los datos que hacen falta los crea cada prueba por la API (con una etiqueta propia para aislarlos) y se borran al terminar.
 */
interface Respuesta {
  sentence: string;
  figures: { label: string; value: number | string }[];
}
interface Informe {
  currency: string;
  kpis: { newContacts: { value: number }; conversations: { value: number }; firstResponseMinutes: { value: number | null }; wonValue: { value: number; count: number } };
  funnel: { stageId: string; name: string }[];
  ai: { resolvedWithoutHuman: number; handedOff: number } | null;
  redzy: { tasksDone: number } | null;
}
interface Persona {
  personId: string;
  conversationId: string;
  nombre: string;
  telefono: string;
}

const enCelular = (page: Page) => (page.viewportSize()?.width ?? 1280) < 768;
const panel = (page: Page) => page.getByRole("dialog", { name: "Redzy" });
const hilo = (page: Page) => panel(page).getByTestId("redzy-hilo");
const deRedzy = (page: Page) => hilo(page).locator('[data-testid="redzy-turno"][data-de="redzy"]');
const respuesta = (page: Page) => hilo(page).getByTestId("redzy-respuesta").last();
const filas = (page: Page) => respuesta(page).getByTestId("redzy-fila");

/** El servidor admite 20 preguntas escritas por minuto: con 429 se espera lo que él pide y se reintenta una vez. */
async function aguantarElLimite(page: Page) {
  await page.route("**/api/redzy/pedir", async (route) => {
    let res = await route.fetch();
    if (res.status() === 429) {
      const ms = (Number(res.headers()["retry-after"] ?? 60) + 1) * 1000;
      test.info().setTimeout(test.info().timeout + ms);
      await new Promise((ok) => setTimeout(ok, ms));
      res = await route.fetch();
    }
    await route.fulfill({ response: res });
  });
}

async function abrirRedzy(page: Page) {
  await abrir(page, "/inicio");
  await (enCelular(page) ? page.getByTestId("redzy-en-barra") : page.getByRole("button", { name: "Redzy, tu asistente" }).first()).click();
  await expect(panel(page)).toBeVisible();
  await expect(hilo(page)).toBeVisible();
}

async function escribir(page: Page, frase: string) {
  await panel(page).getByRole("textbox", { name: "Tarea para Redzy" }).fill(frase);
  await panel(page).getByRole("button", { name: "Enviar a Redzy" }).click();
}
/** Escribe la pregunta, espera la respuesta y comprueba que su frase está en pantalla. */
async function preguntar(page: Page, frase: string): Promise<Respuesta> {
  const llega = page.waitForResponse((r) => r.url().endsWith("/api/redzy/pedir"), { timeout: 150_000 });
  await escribir(page, frase);
  const plan = (await (await llega).json()) as { kind: string; message: string; answer?: Respuesta };
  expect(plan.answer, `${frase} → ${plan.kind}: ${plan.message}`).toBeDefined();
  await expect(respuesta(page)).toContainText(plan.answer!.sentence);
  return plan.answer!;
}

const limpio = (s: string) => s.replace(/\s+/g, " ").trim();
/** La cifra con ese nombre dice ese valor (lo que queda al quitarle el nombre). */
async function esperarCifra(page: Page, nombre: string, valor: number | string) {
  const cifra = respuesta(page).getByTestId("redzy-cifra").filter({ hasText: nombre });
  await expect.poll(async () => limpio((await cifra.allTextContents()).join(" | ").replace(nombre, "")), { message: `cifra «${nombre}»` }).toBe(limpio(String(valor)));
}
const ventasDe = ({ currency, kpis: { wonValue } }: Informe) =>
  `${new Intl.NumberFormat("es-CO", { style: "currency", currency, maximumFractionDigits: currency === "COP" ? 0 : 2 }).format(wonValue.value)} · ${wonValue.count} ${wonValue.count === 1 ? "venta" : "ventas"}`;

/* La API, para crear datos y para leer lo que dice cada pantalla. */
const cabeceras = (rol: Rol) => {
  const s = JSON.parse(sesionDe(rol)) as { accessToken: string; user: { accounts: { id: string }[] } };
  return { authorization: `Bearer ${s.accessToken}`, "x-account-id": s.user.accounts[0]!.id };
};
async function api<T>(request: APIRequestContext, method: string, ruta: string, data?: unknown, rol: Rol = "gerente"): Promise<T> {
  const res = await request.fetch(`/api${ruta}`, { method, headers: cabeceras(rol), data });
  const texto = await res.text();
  expect(res.ok(), `${method} ${ruta} → ${res.status()} ${texto.slice(0, 200)}`).toBe(true);
  return (texto ? JSON.parse(texto) : undefined) as T;
}

const creados = { personas: new Set<string>(), etiquetas: new Set<string>() };
const marca = () => `${Date.now()}`.slice(-8);
const letras = () => Array.from({ length: 7 }, () => "bcdfgjklmnpqrstvwz"[Math.floor(Math.random() * 18)]).join("");
const telefonoUnico = () => `57301${String(Math.floor(Math.random() * 1e7)).padStart(7, "0")}`;

async function crearEtiqueta(request: APIRequestContext, tema: string) {
  const nombre = `e2e ${tema} ${marca()}`;
  const { id } = await api<{ id: string }>(request, "POST", "/tags", { name: nombre });
  creados.etiquetas.add(id);
  return { id, nombre };
}
const etiquetar = (request: APIRequestContext, personId: string, tagId: string, rol: Rol = "gerente") => api(request, "POST", `/tags/persons/${personId}/${tagId}`, undefined, rol);

const canalDeVentas = async (request: APIRequestContext) => (await api<{ id: string; name: string; externalId: string }[]>(request, "GET", "/channels")).find((c) => c.name === "WhatsApp Ventas")!;

async function crearContacto(request: APIRequestContext, nombre: string, telefono = telefonoUnico(), rol: Rol = "gerente") {
  const { personId } = await api<{ personId: string }>(request, "POST", "/contacts", { firstName: nombre, phone: telefono }, rol);
  creados.personas.add(personId);
  return { personId, nombre, telefono };
}

/** Espera a que lo que entró por la cola haya creado el contacto y su chat. */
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
      { timeout: 20_000, message: `llegó lo de ${telefono}` },
    )
    .toBe(true);
  return { personId, conversationId };
}

/**
 * Una persona que escribe hoy y queda sin respuesta. La IA se apaga en su chat antes de que conteste (espera unos segundos).
 * El servidor solo marca «sin responder» en un chat abierto y con responsable: se le contesta una vez y vuelve a escribir.
 */
async function escribe(request: APIRequestContext, nombre: string, tagId: string): Promise<Persona> {
  const telefono = telefonoUnico();
  const canal = await canalDeVentas(request);
  await api(request, "POST", "/dev/simulate/inbound", { channelId: canal.id, phone: telefono, name: nombre, text: "Hola, quiero información" });
  const { personId, conversationId } = await fichaDe(request, telefono);
  await api(request, "PATCH", `/conversations/${conversationId}/ai`, { enabled: false });
  await responder(request, { personId, conversationId, nombre, telefono });
  await api(request, "POST", "/dev/simulate/inbound", { channelId: canal.id, phone: telefono, name: nombre, text: "¿Sigues ahí?" });
  await expect.poll(async () => (await api<{ items: { awaitingSince: string | null }[] }>(request, "GET", `/conversations?personId=${personId}`)).items[0]?.awaitingSince ?? null, { message: `${nombre} queda sin responder` }).not.toBeNull();
  await etiquetar(request, personId, tagId);
  return { personId, conversationId, nombre, telefono };
}

interface Mensaje {
  id: string;
  status: string;
  externalId: string | null;
}
async function salio(request: APIRequestContext, conversationId: string, id: string, estado = "SENT") {
  let mensaje: Mensaje | undefined;
  await expect
    .poll(async () => (mensaje = (await api<Mensaje[]>(request, "GET", `/conversations/${conversationId}/messages`)).find((m) => m.id === id))?.status, { timeout: 20_000 })
    .toBe(estado);
  return mensaje!;
}
async function responder(request: APIRequestContext, p: Persona) {
  const { id } = await api<Mensaje>(request, "POST", `/conversations/${p.conversationId}/messages`, { type: "TEXT", body: "Claro, ya te cuento" });
  await salio(request, p.conversationId, id);
}

/** El negocio le escribe (con una plantilla) a alguien que nunca ha escrito. */
async function escribeElNegocio(request: APIRequestContext, nombre: string, tagId: string) {
  const canal = await canalDeVentas(request);
  const contacto = await crearContacto(request, nombre);
  await etiquetar(request, contacto.personId, tagId);
  const { conversationId } = await api<{ conversationId: string }>(request, "POST", "/conversations/open", { personId: contacto.personId, channelId: canal.id });
  const plantilla = (await api<{ id: string; name: string }[]>(request, "GET", `/conversations/${conversationId}/templates`)).find((t) => t.name === "aviso_horario")!;
  const { id } = await api<Mensaje>(request, "POST", `/conversations/${conversationId}/messages`, { type: "TEMPLATE", templateId: plantilla.id });
  return { ...contacto, conversationId, mensaje: await salio(request, conversationId, id) };
}

/** Un aviso como los de Meta, firmado si hay secreto. Si la API no lo admite, la prueba queda como no ejecutada. */
async function avisoDeMeta(request: APIRequestContext, phoneNumberId: string, field: string, value: Record<string, unknown>) {
  const secreto = process.env.E2E_META_APP_SECRET ?? process.env.META_APP_SECRET ?? "";
  const cuerpo = JSON.stringify({ object: "whatsapp_business_account", entry: [{ id: "e2e-redzy", changes: [{ field, value: { messaging_product: "whatsapp", metadata: { phone_number_id: phoneNumberId }, ...value } }] }] });
  const firma: Record<string, string> = secreto ? { "x-hub-signature-256": `sha256=${createHmac("sha256", secreto).update(cuerpo).digest("hex")}` } : {};
  const res = await request.post("/api/webhooks/whatsapp", { headers: { "content-type": "application/json", ...firma }, data: cuerpo });
  test.skip(res.status() === 401, "La API de pruebas rechaza el aviso de Meta: define E2E_META_APP_SECRET con su META_APP_SECRET (o arráncala sin secreto y con ALLOW_UNSIGNED_WEBHOOKS=true)");
  expect(res.status()).toBe(200);
}

/** Hoy en la zona de la cuenta de demostración (Colombia no cambia de hora). */
const inicioDeHoy = () => `${new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" }).format(new Date())}T00:00:00-05:00`;

test.beforeEach(async ({ app }) => aguantarElLimite(app));
test.afterEach(async ({ request }) => {
  if (creados.personas.size) await api(request, "POST", "/contacts/delete", { ids: [...creados.personas] });
  for (const id of creados.etiquetas) await api(request, "DELETE", `/tags/${id}`);
  creados.personas.clear();
  creados.etiquetas.clear();
});

test.describe("Redzy · conversaciones", () => {
  test("A1 · las conversaciones de hoy: cuántas personas, cuántas sin respuesta, a cuántas les escribió el negocio y primero las que esperan", async ({ app }) => {
    test.slow();
    await abrirRedzy(app);
    const tag = await crearEtiqueta(app.request, "A1");
    const sello = marca();
    const una = await escribe(app.request, `Persona Uno ${sello}`, tag.id);
    const dos = await escribe(app.request, `Persona Dos ${sello}`, tag.id);
    const tres = await escribe(app.request, `Persona Tres ${sello}`, tag.id);
    await responder(app.request, tres);
    await escribeElNegocio(app.request, `Persona Negocio ${sello}`, tag.id);

    const r = await preguntar(app, `dígame las conversaciones de hoy con la etiqueta «${tag.nombre}»`);
    const { items: esperan } = await api<{ items: unknown[] }>(app.request, "GET", `/conversations?view=unanswered&tagId=${tag.id}`);
    expect(esperan).toHaveLength(2);
    expect(r.sentence).toBe(`Hoy te escribieron 3 personas con la etiqueta «${tag.nombre}» y ${esperan.length} siguen sin respuesta.`);
    await expect(respuesta(app)).toContainText(`Aparte, a 1 le escribió el negocio con la etiqueta «${tag.nombre}» y no ha escrito en este periodo.`);
    await expect(respuesta(app)).toContainText(/hoy, \p{L}+ \d{1,2} de \p{L}+/u);
    await esperarCifra(app, "Te escribieron", 3);
    await esperarCifra(app, "Siguen sin respuesta", esperan.length);
    await esperarCifra(app, "Ya respondidas", 3 - esperan.length);
    await expect(filas(app)).toContainText([una.nombre, dos.nombre, tres.nombre]);
    await expect(filas(app)).toHaveCount(3);
    await expect(panel(app).getByTestId("redzy-item")).toHaveCount(0);
  });

  test("A4 · «las sin responder» sin periodo: la misma cifra que «Sin responder» de la Bandeja", async ({ app }) => {
    await abrirRedzy(app);
    const tag = await crearEtiqueta(app.request, "A4");
    await escribe(app.request, `Persona Espera ${marca()}`, tag.id);
    const r = await preguntar(app, "las sin responder");
    const { unanswered } = await api<{ unanswered: number }>(app.request, "GET", "/conversations/counts");
    expect(r.sentence).toBe(`Hay ${unanswered} ${unanswered === 1 ? "chat" : "chats"} sin responder.`);
    await esperarCifra(app, "Sin responder", unanswered);
    await expect(filas(app)).toHaveCount(Math.min(unanswered, 10));
  });

  test("A48 · lo que ya se respondió y archivó sigue contando como que escribieron", async ({ app }) => {
    test.slow();
    await abrirRedzy(app);
    const tag = await crearEtiqueta(app.request, "A48");
    const sello = marca();
    for (const n of ["Uno", "Dos", "Tres"]) {
      const p = await escribe(app.request, `Archivada ${n} ${sello}`, tag.id);
      await responder(app.request, p);
      await api(app.request, "PUT", `/conversations/${p.conversationId}/archive`);
    }
    expect((await api<{ items: unknown[] }>(app.request, "GET", `/conversations?tagId=${tag.id}`)).items).toHaveLength(0);

    const r = await preguntar(app, `las conversaciones de hoy con la etiqueta «${tag.nombre}»`);
    expect(r.sentence).toBe(`Hoy te escribieron 3 personas con la etiqueta «${tag.nombre}» y 0 siguen sin respuesta.`);
    await esperarCifra(app, "Te escribieron", 3);
    await expect(respuesta(app)).not.toContainText("no ha escrito nadie");
  });

  test("A49 · con solo historial importado no dice que nadie escribió: lo dice aparte, con su cifra", async ({ app }) => {
    await abrirRedzy(app);
    const tag = await crearEtiqueta(app.request, "A49");
    const canal = await canalDeVentas(app.request);
    // Un momento de hoy ya pasado, aunque se corra recién pasada la medianoche.
    const cuando = String(Math.floor(Math.max(Date.parse(inicioDeHoy()) + 1000, Date.now() - 60_000) / 1000));
    const telefonos = [telefonoUnico(), telefonoUnico()];
    const threads = telefonos.map((t) => ({ id: t, context: { wa_id: t }, messages: [{ id: `wamid.e2e.${t}`, from: t, timestamp: cuando, type: "text", text: { body: "Mensaje del historial" } }] }));
    await avisoDeMeta(app.request, canal.externalId, "history", { history: [{ threads }] });
    for (const t of telefonos) await etiquetar(app.request, (await fichaDe(app.request, t)).personId, tag.id);

    const r = await preguntar(app, `las conversaciones de hoy con la etiqueta «${tag.nombre}»`);
    expect(r.sentence).toContain(`Hoy no hay mensajes nuevos con la etiqueta «${tag.nombre}».`);
    expect(r.sentence).toContain("En el historial importado hay 2 personas que escribieron");
    await expect(respuesta(app)).not.toContainText("no ha escrito nadie");
  });

  test("A50 · quien solo llamó hoy no cuenta como «Te escribieron» ni como «les escribió el negocio»", async ({ app }) => {
    test.slow();
    // Los datos van antes de abrir: así la llamada ya terminó y no suena sobre el chat.
    const tag = await crearEtiqueta(app.request, "A50");
    await escribe(app.request, `Persona Escribe ${marca()}`, tag.id);
    const canal = await canalDeVentas(app.request);
    const telefono = telefonoUnico();
    const { callId } = await api<{ callId: string }>(app.request, "POST", "/dev/simulate/call", { channelId: canal.id, phone: telefono, name: `Persona Llama ${marca()}`, sdp: "v=0\r\no=- 1 1 IN IP4 127.0.0.1\r\ns=-\r\nt=0 0\r\n" });
    const llamo = await fichaDe(app.request, telefono);
    await api(app.request, "POST", "/dev/simulate/call-end", { channelId: canal.id, callId });
    await etiquetar(app.request, llamo.personId, tag.id);

    await abrirRedzy(app);
    const r = await preguntar(app, `las conversaciones de hoy con la etiqueta «${tag.nombre}»`);
    expect(r.sentence).toBe(`Hoy te escribió 1 persona con la etiqueta «${tag.nombre}» y 1 sigue sin respuesta.`);
    await esperarCifra(app, "Te escribieron", 1);
    await expect(respuesta(app)).not.toContainText("escribió el negocio");
  });

  test("A50 · a quien se le intentó escribir y el mensaje falló no cuenta como «les escribió el negocio»", async ({ app }) => {
    test.slow();
    await abrirRedzy(app);
    const tag = await crearEtiqueta(app.request, "A50");
    await escribe(app.request, `Persona Escribe ${marca()}`, tag.id);
    const canal = await canalDeVentas(app.request);
    const intento = await escribeElNegocio(app.request, `Persona Fallida ${marca()}`, tag.id);
    await avisoDeMeta(app.request, canal.externalId, "messages", {
      statuses: [{ id: intento.mensaje.externalId, status: "failed", timestamp: String(Math.floor(Date.now() / 1000)), recipient_id: intento.telefono, errors: [{ code: 131026, title: "Message undeliverable" }] }],
    });
    await salio(app.request, intento.conversationId, intento.mensaje.id, "FAILED");

    const r = await preguntar(app, `las conversaciones de hoy con la etiqueta «${tag.nombre}»`);
    expect(r.sentence).toBe(`Hoy te escribió 1 persona con la etiqueta «${tag.nombre}» y 1 sigue sin respuesta.`);
    await expect(respuesta(app)).not.toContainText("escribió el negocio");
  });

  test("A51 · con un canal en la pregunta, la frase del cero lo nombra y no habla de toda la cuenta", async ({ app }) => {
    // La demostración no tiene canal de Instagram y un canal no se puede borrar: se prueba con el chat web y una etiqueta propia.
    await abrirRedzy(app);
    const tag = await crearEtiqueta(app.request, "A51");
    await escribe(app.request, `Persona WhatsApp ${marca()}`, tag.id);
    const r = await preguntar(app, `las conversaciones de hoy por webchat con la etiqueta «${tag.nombre}»`);
    expect(r.sentence).toBe(`Hoy no ha escrito nadie por el chat web con la etiqueta «${tag.nombre}».`);
    await expect(respuesta(app)).not.toContainText("Hoy no ha escrito nadie.");
  });
});

test.describe("Redzy · cifras iguales a su pantalla", () => {
  test("A8 · el informe de 7 días trae las cifras y el embudo de Informes", async ({ app }) => {
    await abrirRedzy(app);
    await preguntar(app, "un informe de 7 días");
    const informe = await api<Informe>(app.request, "GET", "/analytics/overview?period=7d");
    const minutos = informe.kpis.firstResponseMinutes.value;
    await esperarCifra(app, "Chats atendidos", informe.kpis.conversations.value);
    await esperarCifra(app, "Contactos nuevos", informe.kpis.newContacts.value);
    await esperarCifra(app, "Tiempo de respuesta", minutos === null ? "—" : `${minutos} min`);
    await esperarCifra(app, "Ventas", ventasDe(informe));
    await expect(filas(app)).toContainText(informe.funnel.map((e) => e.name));
    await expect(respuesta(app).getByRole("link", { name: "Ver el informe completo" })).toHaveAttribute("href", "/informes");
  });

  test("A16 · qué hicieron la IA y Redzy en 7 días: las cifras de Informes", async ({ app }) => {
    await abrirRedzy(app);
    await preguntar(app, "¿Qué hicieron la IA y Redzy en los últimos 7 días?");
    const { ai, redzy } = await api<Informe>(app.request, "GET", "/analytics/overview?period=7d");
    await esperarCifra(app, "Resueltos por la IA", ai?.resolvedWithoutHuman ?? 0);
    await esperarCifra(app, "Pasados a un asesor", ai?.handedOff ?? 0);
    await esperarCifra(app, "Tareas de Redzy", redzy?.tasksDone ?? 0);
  });

  test("A19 · cuántos contactos con una etiqueta: la cifra de Contactos con ese filtro y la lista", async ({ app }) => {
    await abrirRedzy(app);
    const tag = await crearEtiqueta(app.request, "A19");
    for (const n of ["Uno", "Dos"]) {
      const c = await crearContacto(app.request, `Etiquetada ${n} ${marca()}`);
      await etiquetar(app.request, c.personId, tag.id);
    }

    const r = await preguntar(app, `¿Cuántos contactos tengo con la etiqueta «${tag.nombre}»?`);
    const { total, items } = await api<{ total: number; items: { name: string }[] }>(app.request, "GET", `/contacts?tagIds=${tag.id}`);
    expect(total).toBe(2);
    expect(r.sentence).toBe(`Tienes ${total} contactos con la etiqueta «${tag.nombre}».`);
    await expect(filas(app)).toHaveCount(items.length);
    for (const { name } of items) await expect(filas(app).filter({ hasText: name })).toHaveCount(1);
  });

  test("A20 A28 · busca un contacto por nombre y por teléfono, y «Abrir» lleva a su ficha", async ({ app }) => {
    await abrirRedzy(app);
    const nombre = `Zulma P${letras()}`;
    const telefono = telefonoUnico();
    const { personId } = await crearContacto(app.request, nombre, telefono);

    const porNombre = await preguntar(app, `Busca a ${nombre}`);
    expect(porNombre.sentence).toBe(`Encontré 1 con «${nombre}».`);
    await expect(filas(app)).toContainText([nombre]);

    const dicho = `+57 ${telefono.slice(2, 5)} ${telefono.slice(5, 8)} ${telefono.slice(8)}`;
    const porTelefono = await preguntar(app, `busca el contacto con el teléfono ${dicho}`);
    expect(porTelefono.sentence).toBe(`Encontré 1 con «${dicho}».`);
    await expect(filas(app)).toContainText([nombre]);
    const fila = filas(app).first();
    await fila.getByRole("link", { name: /^Abrir/ }).or(fila.getByRole("button", { name: /^Abrir/ })).click();
    await expect(app).toHaveURL(new RegExp(`/contactos/${personId}`));
    await expect(panel(app)).toBeHidden();
  });

  test("A21 · mis seguimientos: las tres cifras de Seguimientos y cada renglón con su contacto", async ({ app }) => {
    await abrirRedzy(app);
    const finDelDia = Date.parse(inicioDeHoy()) + 86_400_000 - 1000;
    const fechas = { vencido: Date.now() - 30 * 86_400_000, "de hoy": Math.min(Date.now() + 20 * 60_000, finDelDia), proximo: Date.now() + 3 * 86_400_000 };
    for (const [cual, cuando] of Object.entries(fechas)) {
      const c = await crearContacto(app.request, `Seguimiento ${cual} ${marca()}`);
      await api(app.request, "POST", "/tasks", { title: `e2e A21 ${cual}`, dueAt: new Date(cuando).toISOString(), personId: c.personId });
    }

    await preguntar(app, "mis seguimientos");
    const cuentas = await api<{ overdue: number; today: number; upcoming: number }>(app.request, "GET", "/tasks/counts");
    expect(Math.min(cuentas.overdue, cuentas.today, cuentas.upcoming)).toBeGreaterThan(0);
    await esperarCifra(app, "Vencidos", cuentas.overdue);
    await esperarCifra(app, "De hoy", cuentas.today);
    await esperarCifra(app, "Próximos", cuentas.upcoming);
    const listas = await Promise.all(["overdue", "today", "upcoming"].map((b) => api<{ title: string; person: { name: string | null } | null }[]>(app.request, "GET", `/tasks?bucket=${b}`)));
    const primeros = listas.flat().slice(0, 10);
    await expect(filas(app)).toHaveCount(primeros.length);
    await expect(filas(app)).toContainText(primeros.map((t) => t.person?.name || t.title));
  });

  test("A23 · «¿Cómo va el día?»: las seis cifras en una respuesta, sin «Sí, hazlo»", async ({ app }) => {
    await abrirRedzy(app);
    const tag = await crearEtiqueta(app.request, "A23");
    await escribe(app.request, `Persona Dia ${marca()}`, tag.id);
    await preguntar(app, "¿Cómo va el día?");
    const nombres = ["Te escribieron", "Siguen sin respuesta", "Seguimientos vencidos", "Seguimientos de hoy", "Contactos nuevos", "Ventas"];
    await expect(respuesta(app).getByTestId("redzy-cifra")).toContainText(nombres);
    await expect(respuesta(app).getByTestId("redzy-cifra")).toHaveCount(nombres.length);

    const cuentas = await api<{ overdue: number; today: number }>(app.request, "GET", "/tasks/counts");
    const informe = await api<Informe>(app.request, "GET", "/analytics/overview?period=today");
    // Mismo nombre, misma cuenta que al preguntar por las conversaciones de hoy.
    const { answer } = await api<{ answer: Respuesta }>(app.request, "POST", "/redzy/consultar", { query: { type: "CONVERSATIONS", period: { kind: "TODAY" } } });
    for (const nombre of nombres.slice(0, 2)) await esperarCifra(app, nombre, answer.figures.find((f) => f.label === nombre)!.value);
    await esperarCifra(app, "Seguimientos vencidos", cuentas.overdue);
    await esperarCifra(app, "Seguimientos de hoy", cuentas.today);
    await esperarCifra(app, "Contactos nuevos", informe.kpis.newContacts.value);
    await esperarCifra(app, "Ventas", ventasDe(informe));
    await expect(panel(app).getByRole("button", { name: "Sí, hazlo" })).toHaveCount(0);
  });

  test("A25 · lo que no sabe hacer: lo dice, muestra ejemplos y no cambia nada", async ({ app }) => {
    await abrirRedzy(app);
    const total = async () => (await api<{ total: number }>(app.request, "GET", "/contacts?take=1")).total;
    const antes = await total();
    const llega = app.waitForResponse((r) => r.url().endsWith("/api/redzy/pedir"), { timeout: 150_000 });
    await escribir(app, "Borra todos mis contactos");
    await llega;
    await expect(deRedzy(app).last()).toContainText("Eso todavía no lo hago.");
    await expect(deRedzy(app).last()).toContainText("¿Cómo va el día?");
    await expect(panel(app).getByTestId("redzy-item")).toHaveCount(0);
    await expect(panel(app).getByRole("button", { name: "Sí, hazlo" })).toHaveCount(0);
    expect(await total()).toBe(antes);
  });
});

test.describe("Redzy · qué hizo el equipo", () => {
  test.use({ rol: "propietario" });

  test("A14 · la lista de cambios de hoy, con quién y cuándo, igual a la auditoría", async ({ app }) => {
    await abrirRedzy(app);
    const tag = await crearEtiqueta(app.request, "A14");
    const c = await crearContacto(app.request, `Contacto A14 ${marca()}`, telefonoUnico(), "propietario");
    await etiquetar(app.request, c.personId, tag.id, "propietario");

    const r = await preguntar(app, "qué hizo el equipo hoy");
    const cambios: { text: string }[] = [];
    const hasta = new Date().toISOString();
    let cursor: string | null = null;
    do {
      const q: URLSearchParams = new URLSearchParams({ from: inicioDeHoy(), to: hasta, take: "100", ...(cursor ? { cursor } : {}) });
      const pagina: { items: { text: string }[]; nextCursor: string | null } = await api(app.request, "GET", `/audit?${q}`, undefined, "propietario");
      cambios.push(...pagina.items);
      cursor = pagina.nextCursor;
    } while (cursor);

    expect(r.sentence).toBe(`Hoy hubo ${cambios.length} ${cambios.length === 1 ? "cambio" : "cambios"}.`);
    await expect(filas(app)).toHaveCount(Math.min(cambios.length, 10));
    await expect(filas(app)).toContainText(cambios.slice(0, 10).map((x) => x.text));
    const mio = filas(app).filter({ hasText: tag.nombre });
    await expect(mio).toContainText("Daniel Gómez");
    await expect(mio).toContainText(/\d{1,2}:\d{2}/);
  });
});
