import type { Page } from "@playwright/test";
import { abrir, expect, test } from "./fixtures";

/**
 * La pantalla de agentes: la lista y el editor en tres pasos con chat de prueba. El servidor de agentes se simula en
 * memoria para no cambiar la base compartida; las rutas reales se prueban en el backend.
 */
type Agente = {
  id: string;
  name: string;
  state: "OFF" | "TEST" | "REVIEW" | "ACTIVE" | "ASSIST";
  channelIds: string[];
  testPhones: string[];
  instructions: string;
  tone: string | null;
  knowledgeBase: string;
  qualificationCriteria: { key: string; question: string }[];
  replyDelaySeconds: number;
  actions: string[];
};

const agente = (id: string, name: string, x: Partial<Agente> = {}): Agente => ({
  id,
  name,
  state: "OFF",
  channelIds: [],
  testPhones: [],
  instructions: "",
  tone: null,
  knowledgeBase: "",
  qualificationCriteria: [],
  replyDelaySeconds: 0,
  actions: [],
  ...x,
});

const CANALES = [
  { id: "c1", name: "WhatsApp principal", type: "WHATSAPP" },
  { id: "c2", name: "Chat web", type: "WEBCHAT" },
  { id: "c3", name: "Telegram", type: "TELEGRAM" },
];

async function simular(app: Page) {
  const estado = {
    agentes: [
      agente("a1", "Ventas", { state: "ACTIVE", channelIds: ["c1"], instructions: "Vende planes", knowledgeBase: "Plan básico" }),
      agente("a2", "Soporte", { state: "REVIEW", channelIds: ["c2"], instructions: "Ayuda", knowledgeBase: "Horarios" }),
      agente("a3", "Recepción"),
    ],
    enviados: [] as { metodo: string; ruta: string; cuerpo: unknown }[],
  };
  await app.route(/\/api\/channels(\?.*)?$/, (r) => (r.request().method() === "GET" ? r.fulfill({ json: CANALES }) : r.fallback()));
  await app.route(/\/api\/ai\/agents(\/.*)?$/, async (route) => {
    const peticion = route.request();
    const metodo = peticion.method();
    const [, id, accion] = /\/api\/ai\/agents(?:\/([^/?]+))?(?:\/([^/?]+))?/.exec(peticion.url()) ?? [];
    if (accion === "preview" && peticion.url().endsWith("/preview/file")) {
      const tipo = peticion.headers()["content-type"];
      estado.enviados.push({ metodo, ruta: `${id}/preview/file`, cuerpo: tipo });
      return route.fulfill({ json: tipo.startsWith("video") ? { ok: false, reason: "La IA todavía no puede ver un video" } : { ok: true, content: "[El cliente envió una imagen. Lo que se ve: «Un recibo»]" } });
    }
    if (accion === "files") return route.fulfill({ json: [] });
    const cuerpo = peticion.postDataJSON() as Record<string, never> | null;
    if (metodo !== "GET") estado.enviados.push({ metodo, ruta: `${id ?? ""}${accion ? `/${accion}` : ""}`, cuerpo });
    const uno = estado.agentes.find((a) => a.id === id);
    if (metodo === "GET") return route.fulfill({ json: estado.agentes });
    if (accion === "preview") {
      const punto = (cuerpo as unknown as { location?: { lat: number; lng: number } }).location;
      const sent = punto ? `[El cliente envió una ubicación: ${punto.lat}, ${punto.lng}]` : String(cuerpo!.message);
      return route.fulfill({ json: { reply: `Respuesta a: ${sent}`, sent, handoff: false, handoffReason: null } });
    }
    if (accion === "channels") {
      const ids = (cuerpo as unknown as { channelIds: string[] }).channelIds;
      for (const a of estado.agentes) a.channelIds = a.id === id ? ids : a.channelIds.filter((c) => !ids.includes(c));
      return route.fulfill({ json: uno });
    }
    if (metodo === "POST") {
      const nuevo = agente(`a${estado.agentes.length + 1}`, accion === "duplicate" ? `${uno!.name} (copia)` : (cuerpo as unknown as { name: string }).name);
      estado.agentes.push(nuevo);
      return route.fulfill({ status: 201, json: nuevo });
    }
    if (metodo === "DELETE") {
      estado.agentes = estado.agentes.filter((a) => a.id !== id);
      return route.fulfill({ json: { deleted: true } });
    }
    Object.assign(uno!, cuerpo);
    return route.fulfill({ json: uno });
  });
  return estado;
}

const fila = (app: Page, nombre: string) => app.getByTestId("agente-fila").filter({ hasText: nombre });
const paso = (app: Page, n: 1 | 2 | 3 | 4) => app.getByTestId(`paso-${n}`);

async function elegirEstado(app: Page, nombre: string) {
  await app.getByRole("button", { name: /^Estado del agente/ }).click();
  await app.getByRole("menuitem", { name: new RegExp(`^${nombre}`) }).click();
}

test.describe("Agentes (dueño)", () => {
  test.use({ rol: "propietario" });

  test("la lista dice nombre, canales, estado, qué falta y qué canal quedó sin agente", async ({ app }) => {
    await simular(app);
    await abrir(app, "/agente-ia");
    await expect(app.getByRole("tab", { name: "Agentes" })).toHaveAttribute("aria-selected", "true");
    await expect(fila(app, "Ventas")).toContainText("WhatsApp principal");
    await expect(fila(app, "Ventas")).toContainText("Activo");
    await expect(fila(app, "Soporte")).toContainText("Con revisión");
    await expect(fila(app, "Recepción")).toContainText("Apagado");
    await expect(fila(app, "Recepción")).toContainText("Falta: cómo debe atender, qué debe saber y dónde responde");
    await expect(app.getByTestId("agentes-pie")).toContainText("3 de 5 agentes");
    await expect(app.getByTestId("agentes-pie")).toContainText("Telegram no tiene agente");
  });

  test("crear un agente lo abre con los tres pasos por hacer y lo técnico plegado", async ({ app }) => {
    const estado = await simular(app);
    await abrir(app, "/agente-ia");
    await app.getByRole("button", { name: "Crear agente" }).click();
    await app.getByRole("dialog").getByLabel("Nombre del agente").fill("Cobranza");
    await app.getByRole("dialog").getByRole("button", { name: "Crear" }).click();
    await expect(app.getByRole("heading", { name: "Cobranza" })).toBeVisible();
    for (const n of [1, 2, 4] as const) await expect(paso(app, n)).toContainText("Falta");
    await expect(paso(app, 3)).toContainText("Opcional");
    await expect(app.getByTestId("mas-opciones")).not.toHaveJSProperty("open", true);
    expect(estado.enviados[0]).toMatchObject({ metodo: "POST", cuerpo: { name: "Cobranza" } });
  });

  test("guardar manda solo lo cambiado y avisa antes de quitarle un canal a otro agente", async ({ app }) => {
    const estado = await simular(app);
    await abrir(app, "/agente-ia?agente=a3");
    const guardar = app.getByRole("button", { name: "Guardar cambios" });
    await expect(guardar).toBeDisabled();
    await app.getByLabel("Instrucciones").fill("Recibe y pasa al equipo");
    await expect(paso(app, 1)).toContainText("Listo");
    await paso(app, 4).getByRole("checkbox", { name: /Chat web/ }).check();
    await expect(paso(app, 4)).toContainText("Al guardar, Chat web deja de atenderlo Soporte");
    await guardar.click();
    await expect.poll(() => estado.enviados.length).toBe(2);
    expect(estado.enviados[0]).toEqual({ metodo: "PUT", ruta: "a3", cuerpo: { instructions: "Recibe y pasa al equipo" } });
    expect(estado.enviados[1]).toEqual({ metodo: "PUT", ruta: "a3/channels", cuerpo: { channelIds: ["c2"] } });
    await expect(guardar).toBeDisabled();
  });

  test("elegir «Pruebas» pide los números, con el indicativo del país", async ({ app }) => {
    const estado = await simular(app);
    await abrir(app, "/agente-ia?agente=a1");
    await elegirEstado(app, "Pruebas");
    const numeros = app.getByLabel("Números de prueba");
    await numeros.fill("300 111 2233");
    await expect(app.getByRole("alert").filter({ hasText: "indicativo" })).toBeVisible();
    await expect(app.getByRole("button", { name: "Guardar cambios" })).toBeDisabled();
    await numeros.fill("+57 300 111 2233");
    await app.getByRole("button", { name: "Guardar cambios" }).click();
    await expect.poll(() => estado.enviados[0]?.cuerpo).toEqual({ state: "TEST", testPhones: ["+57 300 111 2233"] });
  });

  test("el chat de prueba responde varios mensajes y manda lo anterior", async ({ app }) => {
    const estado = await simular(app);
    await abrir(app, "/agente-ia?agente=a1");
    const chat = app.getByTestId("chat-de-prueba");
    for (const texto of ["Hola", "¿Cuánto vale?"]) {
      await chat.getByLabel("Mensaje de prueba").fill(texto);
      await chat.getByRole("button", { name: "Enviar", exact: true }).click();
      await expect(chat).toContainText(`Respuesta a: ${texto}`);
    }
    expect(estado.enviados[1].cuerpo).toEqual({
      message: "¿Cuánto vale?",
      history: [
        { role: "user", content: "Hola" },
        { role: "assistant", content: "Respuesta a: Hola" },
      ],
    });
  });

  test("el chat de prueba muestra el mensaje al instante y junta los seguidos antes de responder", async ({ app }) => {
    const estado = await simular(app);
    estado.agentes[0].replyDelaySeconds = 3;
    await abrir(app, "/agente-ia?agente=a1");
    const chat = app.getByTestId("chat-de-prueba");
    const caja = chat.getByLabel("Mensaje de prueba");
    for (const texto of ["hola", "quiero precios"]) {
      await caja.fill(texto);
      await caja.press("Enter");
      await expect(chat.getByText(texto, { exact: true })).toBeVisible();
      await expect(caja).toHaveValue("");
    }
    await expect(chat.getByRole("status")).toContainText("espera");
    expect(estado.enviados).toEqual([]);
    await expect(chat).toContainText("Respuesta a: hola", { timeout: 10_000 });
    expect(estado.enviados.map((x) => x.cuerpo)).toEqual([{ message: "hola\nquiero precios", history: [] }]);
  });

  test("si una respuesta falla, lo escrito mientras tanto también se contesta", async ({ app }) => {
    await simular(app);
    await abrir(app, "/agente-ia?agente=a1");
    let intentos = 0;
    await app.route(/\/api\/ai\/agents\/a1\/preview$/, async (route) => {
      if (++intentos > 1) return route.fallback();
      await new Promise((r) => setTimeout(r, 1500));
      return route.fulfill({ status: 500, json: { message: "sin cupo" } });
    });
    const chat = app.getByTestId("chat-de-prueba");
    const caja = chat.getByLabel("Mensaje de prueba");
    await caja.fill("hola");
    await caja.press("Enter");
    await expect(chat.getByRole("status")).toContainText("respondiendo");
    await caja.fill("precios");
    await caja.press("Enter");
    await expect(chat).toContainText("Respuesta a: hola", { timeout: 10_000 });
    await expect(chat).toContainText("precios");
    expect(intentos).toBe(2);
  });

  test("un paso completo llega plegado y se abre al tocarlo", async ({ app }) => {
    await simular(app);
    await abrir(app, "/agente-ia?agente=a1");
    await expect(app.getByLabel("Instrucciones")).toBeVisible();
    await expect(app.getByLabel("Base de conocimiento")).toBeHidden();
    await paso(app, 2).locator("summary").click();
    await expect(app.getByLabel("Base de conocimiento")).toBeVisible();
  });

  test("un número a medias escrito en «Pruebas» no viaja al cambiar de estado", async ({ app }) => {
    const estado = await simular(app);
    await abrir(app, "/agente-ia?agente=a1");
    await elegirEstado(app, "Pruebas");
    await app.getByLabel("Números de prueba").fill("300");
    await elegirEstado(app, "Apagado");
    await app.getByRole("button", { name: "Guardar cambios" }).click();
    await expect.poll(() => estado.enviados.length).toBe(1);
    expect(estado.enviados[0].cuerpo).toEqual({ state: "OFF" });
  });

  test("no deja guardar lo que el servidor rechazaría y dice por qué", async ({ app }) => {
    await simular(app);
    await abrir(app, "/agente-ia?agente=a1");
    const guardar = app.getByRole("button", { name: "Guardar cambios" });
    await app.getByTestId("mas-opciones").locator("summary").click();
    await app.getByRole("button", { name: "Agregar pregunta" }).click();
    await expect(app.getByRole("alert").filter({ hasText: "pregunta" })).toBeVisible();
    await expect(guardar).toBeDisabled();
    await app.getByRole("button", { name: "Quitar pregunta" }).click();
    await elegirEstado(app, "Pruebas");
    await expect(app.getByText("Sin números, no le contesta a nadie.")).toBeVisible();
    await app.getByLabel("Números de prueba").fill(Array.from({ length: 11 }, (_, i) => `+57 300 111 22${10 + i}`).join(", "));
    await expect(app.getByRole("alert").filter({ hasText: "10 números" })).toBeVisible();
    await expect(guardar).toBeDisabled();
  });

  test("un agente incompleto sigue mostrando sus canales, y un error al cargar se dice", async ({ app }) => {
    const estado = await simular(app);
    estado.agentes[0].knowledgeBase = "";
    await abrir(app, "/agente-ia");
    await expect(fila(app, "Ventas")).toContainText("WhatsApp principal");
    await expect(fila(app, "Ventas")).toContainText("Falta: qué debe saber");
    await app.route(/\/api\/ai\/agents$/, (r) => r.fulfill({ status: 500, json: { message: "falla" } }));
    await abrir(app, "/agente-ia");
    await expect(app.getByRole("alert").filter({ hasText: "No pudimos cargar los agentes" })).toBeVisible();
  });

  test("el chat de prueba recibe un archivo y dice qué entendió; lo que no puede leer pasaría a una persona", async ({ app }) => {
    const estado = await simular(app);
    await abrir(app, "/agente-ia?agente=a1");
    const chat = app.getByTestId("chat-de-prueba");
    await chat.getByTestId("archivo-de-prueba").setInputFiles({ name: "recibo.png", mimeType: "image/png", buffer: Buffer.from("x") });
    await expect(chat).toContainText("recibo.png");
    await expect(chat).toContainText("Lo que se ve: «Un recibo»");
    await expect(chat).toContainText("Respuesta a: [El cliente envió una imagen");
    await chat.getByTestId("archivo-de-prueba").setInputFiles({ name: "clip.mp4", mimeType: "video/mp4", buffer: Buffer.from("x") });
    await expect(chat).toContainText("Pasaría a una persona: La IA todavía no puede ver un video");
    await chat.getByTestId("archivo-de-prueba").setInputFiles({ name: "enorme.pdf", mimeType: "application/pdf", buffer: Buffer.alloc(15 * 1024 * 1024) });
    await expect(chat).toContainText("Pasaría a una persona: El archivo pesa demasiado para leerlo");
    expect(estado.enviados.map((x) => x.ruta)).toEqual(["a1/preview/file", "a1/preview", "a1/preview/file"]);
  });

  test("el chat de prueba recibe una ubicación pegada de Google Maps", async ({ app }) => {
    const estado = await simular(app);
    await abrir(app, "/agente-ia?agente=a1");
    const chat = app.getByTestId("chat-de-prueba");
    await chat.getByRole("button", { name: "Enviar una ubicación" }).click();
    const dialogo = app.getByRole("dialog");
    await dialogo.getByLabel("Coordenadas").fill("Pasto");
    await expect(dialogo.getByRole("button", { name: "Enviar" })).toBeDisabled();
    await dialogo.getByLabel("Coordenadas").fill("1.2136, -77.2811");
    await dialogo.getByRole("button", { name: "Enviar" }).click();
    await expect(chat).toContainText("Respuesta a: [El cliente envió una ubicación: 1.2136, -77.2811]");
    expect(estado.enviados[0].cuerpo).toEqual({ location: { lat: 1.2136, lng: -77.2811 }, history: [] });
  });

  test("borrar pide confirmar y dice qué canales se quedan sin agente", async ({ app }) => {
    const estado = await simular(app);
    await abrir(app, "/agente-ia?agente=a2");
    await app.getByRole("button", { name: "Opciones de Soporte" }).click();
    await app.getByRole("menuitem", { name: "Borrar agente" }).click();
    await expect(app.getByRole("dialog")).toContainText("Chat web se queda sin agente");
    await app.getByRole("dialog").getByRole("button", { name: "Borrar", exact: true }).click();
    await expect(fila(app, "Ventas")).toBeVisible();
    await expect(fila(app, "Soporte")).toHaveCount(0);
    expect(estado.enviados).toEqual([{ metodo: "DELETE", ruta: "a2", cuerpo: null }]);
  });

  test("salir con cambios sin guardar lo pregunta", async ({ app }) => {
    await simular(app);
    await abrir(app, "/agente-ia?agente=a1");
    await app.getByLabel("Instrucciones").fill("Otra cosa");
    await app.getByRole("button", { name: "Agentes", exact: true }).click();
    await expect(app.getByRole("dialog")).toContainText("sin guardar");
    await app.getByRole("dialog").getByRole("button", { name: "Salir sin guardar" }).click();
    await expect(fila(app, "Ventas")).toBeVisible();
  });

  test("nada se desplaza de lado", async ({ app }) => {
    await simular(app);
    for (const ruta of ["/agente-ia", "/agente-ia?agente=a1"]) {
      await abrir(app, ruta);
      await expect(app.getByRole("tabpanel")).toBeVisible();
      expect(await app.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    }
  });
});

test.describe("Agentes (gerente)", () => {
  test.use({ rol: "gerente" });

  test("los ve y los prueba, pero no los cambia", async ({ app }) => {
    await simular(app);
    await abrir(app, "/agente-ia");
    await expect(fila(app, "Ventas")).toBeVisible();
    await expect(app.getByRole("button", { name: "Crear agente" })).toHaveCount(0);
    await fila(app, "Ventas").click();
    await expect(app.getByLabel("Instrucciones")).toBeDisabled();
    await expect(app.getByRole("button", { name: "Guardar cambios" })).toHaveCount(0);
    await expect(app.getByTestId("chat-de-prueba").getByLabel("Mensaje de prueba")).toBeEnabled();
  });
});

test.describe("Estado y borrado (dueño)", () => {
  test.use({ rol: "propietario" });

  test("el estado se elige en un desplegable que explica cada opción", async ({ app }) => {
    await simular(app);
    await abrir(app, "/agente-ia?agente=a1");
    await app.getByRole("button", { name: "Estado del agente: Activo" }).click();
    const menu = app.getByRole("menu");
    await expect(menu.getByRole("menuitem")).toHaveCount(4);
    await expect(menu).toContainText("Contesta solo a los números de prueba.");
    await menu.getByRole("menuitem", { name: /^Apagado/ }).click();
    await expect(app.getByRole("button", { name: "Estado del agente: Apagado" })).toBeVisible();
  });

  test("se borra desde la lista, tras confirmar", async ({ app }) => {
    const estado = await simular(app);
    await abrir(app, "/agente-ia");
    await app.getByRole("button", { name: "Opciones de Soporte" }).click();
    await app.getByRole("menuitem", { name: "Borrar agente" }).click();
    await expect(app.getByRole("dialog")).toContainText("Chat web se queda sin agente");
    await app.getByRole("dialog").getByRole("button", { name: "Cancelar" }).click();
    expect(estado.enviados).toEqual([]);
    await app.getByRole("button", { name: "Opciones de Soporte" }).click();
    await app.getByRole("menuitem", { name: "Borrar agente" }).click();
    await app.getByRole("dialog").getByRole("button", { name: "Borrar", exact: true }).click();
    await expect.poll(() => estado.enviados[0]?.metodo).toBe("DELETE");
    await expect(fila(app, "Soporte")).toHaveCount(0);
  });
});

test.describe("Conversación natural (dueño)", () => {
  test.use({ rol: "propietario" });

  test("viene encendida, avisa del costo y se puede apagar", async ({ app }) => {
    const estado = await simular(app);
    await abrir(app, "/agente-ia?agente=a1");
    const tarjeta = app.getByTestId("conversacion-natural");
    const interruptor = tarjeta.getByRole("switch", { name: "Conversación natural" });
    await expect(interruptor).toBeChecked();
    await expect(tarjeta).toContainText("WhatsApp puede cobrar cada mensaje");
    await interruptor.click();
    await expect(tarjeta).toContainText("un solo mensaje");
    await app.getByRole("button", { name: "Guardar cambios" }).click();
    await expect.poll(() => estado.enviados[0]?.cuerpo).toEqual({ naturalConversation: false });
  });
});
