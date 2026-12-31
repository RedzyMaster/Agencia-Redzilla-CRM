import type { Page } from "@playwright/test";
import { abrir, expect, test } from "./fixtures";

/**
 * La ficha lateral se lee de arriba abajo: identidad, agente IA con su resumen, origen, medios y archivos,
 * la etapa del pipeline por embudo, las notas y, al final, los errores (solo si hay; la lista tiene altura fija y scroll).
 * Cada bloque se pliega y recuerda cómo se dejó.
 */
const filas = (page: Page) => page.locator('a[href^="/bandeja/"]');
const fichaDe = (page: Page) => page.getByRole("complementary", { name: "Ficha del contacto" });

async function abrirFicha(page: Page) {
  const ver = page.getByRole("button", { name: "Ver ficha" });
  const hayChat = ver.or(page.getByRole("button", { name: "Ocultar ficha" }));
  // Tras recargar, el chat sigue abierto (y en el celular ya no hay lista donde pulsar).
  if (!/\/bandeja\/[^/]+/.test(page.url())) await filas(page).first().click();
  await expect(hayChat).toBeVisible();
  if (await ver.isVisible()) await ver.click();
  await expect(fichaDe(page)).toBeVisible();
}

const mensaje = (extra: Record<string, unknown>) => ({
  id: "x",
  conversationId: "c",
  direction: "INBOUND",
  senderType: "CONTACT",
  senderUserId: null,
  type: "TEXT",
  body: null,
  mediaUrl: null,
  templateName: null,
  status: "RECEIVED",
  error: null,
  aiModel: null,
  createdAt: new Date().toISOString(),
  ...extra,
});

/** Añade mensajes inventados a lo que ya devuelve el servidor para esa conversación. */
async function conMensajes(page: Page, extra: Record<string, unknown>[]) {
  await page.route(/\/api\/conversations\/[^/]+\/messages(\?.*)?$/, async (route) => {
    if (route.request().method() !== "GET") return route.fallback();
    const res = await route.fetch();
    const json = (await res.json()) as unknown;
    const lista = Array.isArray(json) ? json : ((json as { items?: unknown[] }).items ?? []);
    await route.fulfill({ response: res, json: Array.isArray(json) ? [...lista, ...extra] : { ...(json as object), items: [...lista, ...extra] } });
  });
}

const adjunto = (kind: "IMAGE" | "VIDEO" | "AUDIO" | "DOCUMENT") => ({ id: `att-${kind}-${Math.random()}`, kind, mimeType: "x/y", fileName: null });

test.describe("Ficha lateral: orden y bloques", () => {
  test("los bloques salen en el orden del boceto y el resumen vive junto al agente de IA", async ({ app }) => {
    await abrir(app, "/bandeja?vista=todas");
    await abrirFicha(app);
    const ficha = fichaDe(app);
    const y = async (texto: string | RegExp) => (await ficha.getByText(texto, { exact: typeof texto === "string" }).first().boundingBox())!.y;
    const identidad = (await ficha.locator("section[aria-label='Identidad']").boundingBox())!.y;
    const ia = await y("Redzy y resumen");
    const medios = await y("Medios y archivos");
    const notas = await y("Notas Internas");
    expect(identidad).toBeLessThan(ia);
    expect(ia).toBeLessThan(medios);
    expect(medios).toBeLessThan(notas);
    // El bloque «Embudo de Ventas» está oculto por ahora.
    await expect(ficha.getByRole("button", { name: "Embudo de Ventas" })).toHaveCount(0);
    // El resumen ya no es una tarjeta aparte: está dentro del bloque del agente.
    const bloqueIa = ficha.locator("section").filter({ hasText: /^Redzy y resumen/i });
    await expect(bloqueIa.getByText("Resumen de Redzy", { exact: true })).toBeVisible();
    // El interruptor ya no está en la ficha: está en el encabezado del chat.
    await expect(bloqueIa.getByRole("switch")).toHaveCount(0);
    await expect(app.getByRole("switch", { name: "Redzy en esta conversación" })).toBeVisible();
    // Las notas tienen su propio bloque, aparte de las etapas.
    const bloqueNotas = ficha.locator("section").filter({ has: app.getByRole("button", { name: "Notas Internas", exact: true }) });
    await expect(bloqueNotas.getByPlaceholder("Escribe una nota interna…")).toBeVisible();
    await expect(fichaDe(app).getByText(/Oportunidad y notas/i)).toHaveCount(0);
  });

  test("el registro de errores sale al final de la ficha", async ({ app }) => {
    await conMensajes(app, [mensaje({ id: "fallo-orden", direction: "OUTBOUND", senderType: "USER", type: "AUDIO", status: "FAILED", error: "Media upload error" })]);
    await abrir(app, "/bandeja?vista=todas");
    await abrirFicha(app);
    const ficha = fichaDe(app);
    const errores = ficha.locator("section").filter({ hasText: /^Registro de errores/i });
    await errores.scrollIntoViewIfNeeded();
    await expect(errores).toBeVisible();
    const yErrores = (await errores.boundingBox())!.y;
    const notas = ficha.locator("section").filter({ has: app.getByRole("button", { name: "Notas Internas", exact: true }) });
    // Bloque propio y debajo del último bloque de la ficha (no metido dentro de él).
    const cajaNotas = (await notas.boundingBox())!;
    expect(yErrores).toBeGreaterThanOrEqual(cajaNotas.y + cajaNotas.height - 1);
  });

  test("con muchos errores la lista tiene altura fija y se baja con scroll; con pocos no hay scroll", async ({ app }) => {
    const fallo = (i: number) => mensaje({ id: `fallo-${i}`, direction: "OUTBOUND", senderType: "USER", type: "AUDIO", status: "FAILED", error: `Error número ${i}: el archivo que has subido es demasiado grande para WhatsApp`, createdAt: new Date(Date.now() - i * 1000).toISOString() });
    await conMensajes(app, Array.from({ length: 6 }, (_, i) => fallo(i + 1)));
    await abrir(app, "/bandeja?vista=todas");
    await abrirFicha(app);
    const lista = fichaDe(app).getByTestId("lista-de-errores");
    await lista.scrollIntoViewIfNeeded();
    await expect(lista).toBeVisible();
    // Altura limitada: hay más errores de los que caben, así que la lista se desplaza por dentro.
    const medidas = await lista.evaluate((el) => ({ visible: el.clientHeight, total: el.scrollHeight }));
    expect(medidas.visible).toBeLessThanOrEqual(300);
    expect(medidas.visible).toBeGreaterThanOrEqual(240);
    expect(medidas.total).toBeGreaterThan(medidas.visible);
    // «De a 3»: entran entre 2 y 5 errores completos a la vez (según cuánto se envuelva el texto), no 2 ni 6.
    const items = lista.getByRole("listitem");
    const completos = async () => {
      const cajaLista = (await lista.boundingBox())!;
      let n = 0;
      for (let i = 0; i < (await items.count()); i++) {
        const c = (await items.nth(i).boundingBox())!;
        if (c.y >= cajaLista.y - 1 && c.y + c.height <= cajaLista.y + cajaLista.height + 1) n++;
      }
      return n;
    };
    const alInicio = await completos();
    expect(alInicio).toBeGreaterThanOrEqual(2);
    expect(alInicio).toBeLessThanOrEqual(5);
    // Se baja con la rueda del mouse (como una persona, no por código): llega al último y los primeros dejan de verse.
    await lista.hover();
    await app.mouse.wheel(0, 3000);
    await expect.poll(() => lista.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
    const cajaLista = (await lista.boundingBox())!;
    const ultimo = (await items.last().boundingBox())!;
    expect(ultimo.y + ultimo.height).toBeLessThanOrEqual(cajaLista.y + cajaLista.height + 1);
    expect(ultimo.y).toBeGreaterThanOrEqual(cajaLista.y - 1);
    const primero = (await items.first().boundingBox())!;
    expect(primero.y + primero.height).toBeLessThanOrEqual(cajaLista.y + 1);
    // Con el teclado también se puede bajar por la lista.
    await expect(lista).toHaveAttribute("tabindex", "0");
  });

  test("con pocos errores la lista no necesita scroll", async ({ app }) => {
    await conMensajes(app, [mensaje({ id: "fallo-solo", direction: "OUTBOUND", senderType: "USER", type: "AUDIO", status: "FAILED", error: "Media upload error" })]);
    await abrir(app, "/bandeja?vista=todas");
    await abrirFicha(app);
    const lista = fichaDe(app).getByTestId("lista-de-errores");
    await lista.scrollIntoViewIfNeeded();
    const medidas = await lista.evaluate((el) => ({ visible: el.clientHeight, total: el.scrollHeight }));
    expect(medidas.total).toBeLessThanOrEqual(medidas.visible);
    // Altura «máxima», no fija: con un solo error la lista mide lo que mide el error, sin hueco vacío debajo.
    expect(medidas.visible).toBeLessThan(240);
  });

  test("un bloque plegado sigue plegado al volver a abrir la ficha", async ({ app }) => {
    await abrir(app, "/bandeja?vista=todas");
    await abrirFicha(app);
    // «Origen» ya no es un bloque: está arriba, con el ID y la fecha de ingreso. Se prueba el pliegue con las notas.
    const notas = () => fichaDe(app).locator("section").filter({ hasText: /^Notas Internas/i });
    const botonNotas = () => notas().getByRole("button", { name: /^Notas Internas/i });
    const campo = () => notas().getByPlaceholder("Escribe una nota interna…");
    await expect(campo()).toBeVisible();
    await expect(botonNotas()).toHaveAttribute("aria-expanded", "true");
    await botonNotas().click();
    await expect(botonNotas()).toHaveAttribute("aria-expanded", "false");
    await expect(campo()).toHaveCount(0);
    await app.reload();
    await abrirFicha(app);
    await expect(notas()).toBeVisible();
    await expect(campo()).toHaveCount(0);
    // Cada bloque guarda lo suyo: plegar «Notas» no pliega los demás.
    const ia = fichaDe(app).locator("section").filter({ hasText: /^Redzy y resumen/i });
    await expect(ia.getByText("Resumen de Redzy", { exact: true })).toBeVisible();
    await expect(fichaDe(app).locator("section").filter({ hasText: /^Medios y archivos/i }).getByRole("button", { name: /^Medios y archivos/i })).toHaveAttribute("aria-expanded", "true");
    // Y se vuelve a abrir con otro toque (deja el navegador como estaba).
    await botonNotas().click();
    await expect(campo()).toBeVisible();
  });

  test("el registro de errores se pliega y recuerda cómo se dejó; el resumen de Redzy va siempre a la vista", async ({ app }) => {
    await conMensajes(app, [mensaje({ id: "fallo-urgente", direction: "OUTBOUND", senderType: "USER", type: "AUDIO", status: "FAILED", error: "Media upload error" })]);
    await abrir(app, "/bandeja?vista=todas");
    await abrirFicha(app);
    const errores = () => fichaDe(app).locator("section").filter({ hasText: /^Registro de errores/i });
    const ia = () => fichaDe(app).locator("section").filter({ hasText: /^Redzy y resumen/i });
    await errores().getByRole("button", { name: /^Registro de errores/i }).click();
    await expect(errores().getByText("Media upload error")).toHaveCount(0);
    await expect(ia().getByRole("button")).not.toHaveAttribute("aria-expanded", /.*/);
    await app.reload();
    await abrirFicha(app);
    await expect(errores().getByText("Media upload error")).toHaveCount(0);
    await expect(ia().getByText("Resumen de Redzy", { exact: true })).toBeVisible();
  });

  test("de fábrica Medios, Notas Internas, Historial y Registro de errores entran plegados", async ({ app }) => {
    await app.addInitScript(() => window.localStorage.setItem("e2e.ficha-de-fabrica", "1"));
    await abrir(app, "/bandeja?vista=todas");
    await abrirFicha(app);
    for (const titulo of ["Medios y archivos", "Notas Internas", "Historial de cambios", "Registro de errores"]) {
      await expect(fichaDe(app).getByRole("button", { name: titulo, exact: true })).toHaveAttribute("aria-expanded", "false");
    }
    await expect(fichaDe(app).getByRole("button", { name: "Etiquetas", exact: true })).toHaveAttribute("aria-expanded", "true");
  });

  test("Identidad siempre está a la vista: tiene avatar, nombre y canal, y no se pliega", async ({ app }) => {
    await abrir(app, "/bandeja?vista=todas");
    await abrirFicha(app);
    const identidad = fichaDe(app).locator("section[aria-label='Identidad']");
    await expect(identidad.locator("[aria-expanded]:not([aria-label='Cambiar de etapa'])")).toHaveCount(0);
    await expect(identidad.locator(".font-display").first()).not.toBeEmpty();
    await expect(identidad.locator("span.rounded-full").first()).toBeVisible();
    await expect(identidad.getByRole("link", { name: /Más Información/ })).toBeVisible();
    // El resumen tiene cuerpo (texto del agente o el aviso de que aún no lo hay).
    await expect(fichaDe(app).locator("section").filter({ hasText: /^Redzy y resumen/i }).locator("p")).toHaveCount(1);
  });

  test("si los mensajes no cargan, la ficha lo dice en «Errores» y en «Medios y archivos»", async ({ app }) => {
    await app.route(/\/api\/conversations\/[^/]+\/messages(\?.*)?$/, (route) => (route.request().method() === "GET" ? route.fulfill({ status: 500, json: { message: "caído" } }) : route.fallback()));
    await abrir(app, "/bandeja?vista=todas");
    await abrirFicha(app);
    const ficha = fichaDe(app);
    await expect(ficha.locator("section").filter({ hasText: /^Registro de errores/i }).getByText("No se pudieron cargar los mensajes")).toBeVisible();
    await expect(ficha.locator("section").filter({ hasText: /^Medios y archivos/i }).getByText("No se pudieron cargar los mensajes")).toBeVisible();
  });

  test("«Medios y archivos» cuenta lo compartido y no cuenta stickers, subidas en curso ni lo que falló", async ({ app }) => {
    await conMensajes(app, [
      mensaje({ id: "m-foto-1", type: "IMAGE", attachment: adjunto("IMAGE") }),
      mensaje({ id: "m-foto-2", type: "IMAGE", attachment: adjunto("IMAGE") }),
      mensaje({ id: "m-doc", type: "DOCUMENT", attachment: adjunto("DOCUMENT") }),
      mensaje({ id: "m-audio", type: "AUDIO", attachment: adjunto("AUDIO") }),
      mensaje({ id: "m-video", type: "VIDEO", attachment: adjunto("VIDEO") }),
      mensaje({ id: "m-sticker", type: "IMAGE", attachment: adjunto("IMAGE"), payload: { kind: "sticker" } }),
      mensaje({ id: "m-subiendo", direction: "OUTBOUND", senderType: "USER", type: "IMAGE", status: "PENDING", optimistic: true, attachment: adjunto("IMAGE") }),
      mensaje({ id: "m-fallo", direction: "OUTBOUND", senderType: "USER", type: "VIDEO", status: "FAILED", attachment: adjunto("VIDEO") }),
    ]);
    await abrir(app, "/bandeja?vista=todas");
    await abrirFicha(app);
    const bloque = fichaDe(app).locator("section").filter({ hasText: /^Medios y archivos/i });
    // Ya no hay botoncitos por tipo: un solo botón abre la ventana, y ahí cada filtro trae su cuenta.
    await expect(bloque.getByRole("listitem")).toHaveCount(0);
    await bloque.getByRole("button", { name: /^Archivos, enlaces y documentos/ }).click();
    const ventana = app.getByRole("dialog", { name: "Archivos, enlaces y documentos" });
    for (const [nombre, n] of [["Imágenes", "2"], ["Videos", "1"], ["Audios", "1"], ["Documentos", "1"], ["Enlaces", "0"]] as const) {
      await expect(ventana.getByRole("tab", { name: new RegExp(`^${nombre}\\s*${n}$`) })).toBeVisible();
    }
    await ventana.getByRole("button", { name: "Cerrar" }).click();
    await expect(bloque.getByText(/sticker/i)).toHaveCount(0);
    // Dice de dónde salen los números: el chat carga por páginas.
    await expect(bloque.getByText("En los últimos mensajes del chat")).toBeVisible();
  });

  test("«Medios y archivos» muestra como mucho las 6 últimas fotos en miniatura", async ({ app }) => {
    const base = Date.now() - 60_000;
    await conMensajes(app, Array.from({ length: 8 }, (_, i) => mensaje({ id: `m-foto-${i}`, type: "IMAGE", createdAt: new Date(base + i * 1000).toISOString(), attachment: adjunto("IMAGE") })));
    await abrir(app, "/bandeja?vista=todas");
    await abrirFicha(app);
    const bloque = fichaDe(app).locator("section").filter({ hasText: /^Medios y archivos/i });
    await expect(bloque.getByTestId("miniaturas").locator("> *")).toHaveCount(6);
  });

  test("«Medios y archivos» abre una ventana como la de WhatsApp, con un filtro por imágenes, videos, audios, documentos y enlaces", async ({ app }) => {
    await conMensajes(app, [
      mensaje({ id: "m-foto-1", type: "IMAGE", attachment: adjunto("IMAGE") }),
      mensaje({ id: "m-foto-2", type: "IMAGE", attachment: adjunto("IMAGE") }),
      mensaje({ id: "m-doc", type: "DOCUMENT", attachment: adjunto("DOCUMENT") }),
      mensaje({ id: "m-audio", type: "AUDIO", attachment: adjunto("AUDIO") }),
      mensaje({ id: "m-video", type: "VIDEO", attachment: adjunto("VIDEO") }),
      mensaje({ id: "m-link-1", type: "TEXT", body: "Mira los precios en https://redzilla.com/precios." }),
      mensaje({ id: "m-link-2", type: "TEXT", body: "y también www.ejemplo.co/a?b=1, gracias" }),
      mensaje({ id: "m-nota", type: "NOTE", senderType: "USER", direction: "OUTBOUND", body: "interno https://secreto.com/nota" }),
    ]);
    await abrir(app, "/bandeja?vista=todas");
    await abrirFicha(app);
    const bloque = fichaDe(app).locator("section").filter({ hasText: /^Medios y archivos/i });
    await bloque.getByRole("button", { name: /^Archivos, enlaces y documentos/ }).click();
    const ventana = app.getByRole("dialog", { name: "Archivos, enlaces y documentos" });
    await expect(ventana.getByRole("tab", { name: /^Imágenes/ })).toHaveAttribute("aria-selected", "true");
    await ventana.getByRole("tab", { name: /^Documentos/ }).click();
    await expect(ventana.getByRole("tabpanel").getByRole("listitem")).toHaveCount(1);
    // Cinco filtros, cada uno con su cuenta.
    for (const [nombre, n] of [["Imágenes", "2"], ["Videos", "1"], ["Audios", "1"], ["Documentos", "1"], ["Enlaces", "2"]] as const) {
      await expect(ventana.getByRole("tab", { name: new RegExp(`^${nombre}\\s*${n}$`) })).toBeVisible();
    }
    await ventana.getByRole("tab", { name: /^Enlaces/ }).click();
    // El punto final de la frase no es parte del enlace, y las notas internas no cuentan.
    await expect(ventana.getByRole("link", { name: /redzilla.com/ })).toHaveAttribute("href", "https://redzilla.com/precios");
    await expect(ventana.getByRole("link", { name: /ejemplo.co/ })).toHaveAttribute("href", "https://www.ejemplo.co/a?b=1");
    await expect(ventana.getByRole("link", { name: /secreto/ })).toHaveCount(0);
    await ventana.getByRole("tab", { name: /^Videos/ }).click();
    await expect(ventana.getByRole("tabpanel").getByRole("listitem")).toHaveCount(1);
    await app.keyboard.press("Escape");
    await expect(ventana).toBeHidden();
  });
});
