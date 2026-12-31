import { abrir, desplazamientoHorizontal, expect, test } from "./fixtures";

/** La pantalla nueva del agente con Redzy, y subir y quitar un archivo que se sabe. Contra el servidor real, con un texto (no usa IA). */
test.describe("Archivos del agente", () => {
  test.use({ rol: "propietario" });

  test("dice por qué no se pudo leer, qué no cabe, y un archivo leído cuenta como «qué debe saber»", async ({ app }) => {
    const agente = { id: "a1", name: "Ventas", state: "OFF", channelIds: [], testPhones: [], instructions: "Vende", tone: null, knowledgeBase: "", qualificationCriteria: [], replyDelaySeconds: 8, readFiles: 1 };
    const archivo = (id: string, extra: Record<string, unknown>) => ({ id, name: `${id}.pdf`, kind: "DOCUMENT", sizeBytes: 10, status: "READY", readError: null, left: null, ...extra });
    await app.route(/\/api\/ai\/agents$/, (r) => r.fulfill({ json: [agente] }));
    await app.route(/\/api\/ai\/agents\/a1\/files$/, (r) => r.fulfill({ json: [archivo("roto", { status: "FAILED", readError: "Redzy agotó su tope de hoy" }), archivo("sobra", { left: "OUT" })] }));
    await abrir(app, "/agente-ia?agente=a1");
    await expect(app.getByTestId("cabecera-agente").getByText("Falta: dónde responde")).toBeVisible();
    await expect(app.getByRole("progressbar", { name: "Avance del agente" })).toHaveAttribute("aria-valuenow", "2");
    const zona = app.getByTestId("archivos-del-agente");
    if (!(await zona.isVisible())) await app.getByTestId("paso-2").locator("summary").click();
    await expect(zona.getByText("Redzy agotó su tope de hoy")).toBeVisible();
    await expect(zona.getByRole("button", { name: "Volver a leer roto.pdf" })).toBeVisible();
    await expect(zona.getByText("Leído, pero no cabe: la IA no lo usa. Quita otro archivo")).toBeVisible();
  });

  test("subir un texto, verlo leído y quitarlo", async ({ app }, info) => {
    await abrir(app, "/agente-ia");
    await app.getByTestId("agente-fila").first().click();
    const cabecera = app.getByTestId("cabecera-agente");
    await expect(cabecera.getByRole("img", { name: "Redzy, la mascota de Redzilla" })).toBeVisible();
    await expect(app.getByRole("progressbar", { name: "Avance del agente" })).toBeVisible();

    const paso = app.getByTestId("paso-2");
    const zona = paso.getByTestId("archivos-del-agente");
    if (!(await zona.isVisible())) await paso.locator("summary").click();
    const nombre = `horarios-${info.project.name}.txt`;
    await zona.getByLabel("Subir archivos").setInputFiles({ name: nombre, mimeType: "text/plain", buffer: Buffer.from("Abrimos de lunes a sábado") });
    const fila = zona.getByTestId("archivo").filter({ hasText: nombre });
    await expect(fila.getByText("Leído", { exact: true })).toBeVisible();
    expect(await desplazamientoHorizontal(app)).toBe(0);
    await app.screenshot({ path: `e2e/capturas/ia-archivos/${info.project.name}-pantalla.png`, fullPage: true });

    await fila.getByRole("button", { name: `Quitar ${nombre}` }).click();
    await app.getByRole("dialog").getByRole("button", { name: "Quitar", exact: true }).click();
    await expect(fila).toHaveCount(0);
  });
});

/** Un Word mínimo (zip sin comprimir): lo justo para que el servidor saque su texto. */
function word(texto: string) {
  const nombre = Buffer.from("word/document.xml");
  const datos = Buffer.from(`<w:document><w:body><w:p><w:r><w:t>${texto}</w:t></w:r></w:p></w:body></w:document>`);
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(nombre.length, 26);
  const central = Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50, 0);
  central.writeUInt32LE(datos.length, 20);
  central.writeUInt16LE(nombre.length, 28);
  const fin = Buffer.alloc(22);
  fin.writeUInt32LE(0x06054b50, 0);
  fin.writeUInt16LE(1, 10);
  fin.writeUInt32LE(30 + nombre.length + datos.length, 16);
  return Buffer.concat([local, nombre, datos, central, nombre, fin]);
}

test.describe("Archivos de Office", () => {
  test.use({ rol: "propietario" });

  test("subir un Word, verlo leído y quitarlo", async ({ app }, info) => {
    await abrir(app, "/agente-ia");
    await app.getByTestId("agente-fila").first().click();
    const paso = app.getByTestId("paso-2");
    const zona = paso.getByTestId("archivos-del-agente");
    if (!(await zona.isVisible())) await paso.locator("summary").click();
    const nombre = `precios-${info.project.name}.docx`;
    // Sin tipo, como en un equipo sin Office: la pantalla lo pone por el nombre.
    await zona.getByLabel("Subir archivos").setInputFiles({ name: nombre, mimeType: "application/octet-stream", buffer: word("Corte 25000") });
    const fila = zona.getByTestId("archivo").filter({ hasText: nombre });
    await expect(fila.getByText("Leído", { exact: true })).toBeVisible();
    await fila.getByRole("button", { name: `Quitar ${nombre}` }).click();
    await app.getByRole("dialog").getByRole("button", { name: "Quitar", exact: true }).click();
    await expect(fila).toHaveCount(0);
  });
});

/** Lo que el agente puede enviar, contra el servidor real: una foto, una ubicación y su «cuándo». */
test.describe("Qué puede enviar", () => {
  test.use({ rol: "propietario" });
  const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);

  test("subir una foto, decir cuándo, agregar una ubicación y quitarlas", async ({ app }, info) => {
    await abrir(app, "/agente-ia");
    await app.getByTestId("agente-fila").first().click();
    const paso = app.getByTestId("paso-3");
    await expect(paso.getByRole("heading", { name: "3. Qué puede enviar" })).toBeVisible();
    const zona = paso.getByTestId("para-enviar");
    if (!(await zona.isVisible())) await paso.locator("summary").click();

    const foto = `catalogo-${info.project.name}-${Date.now()}.png`;
    await zona.getByLabel("Subir cosas para enviar").setInputFiles({ name: `original-${foto}`, mimeType: "image/png", buffer: PNG });
    // Antes de subir pide el nombre, con el original ya escrito; sin nombre no deja.
    const nombre = app.getByRole("dialog").getByRole("textbox", { name: `Nombre para original-${foto}` });
    await expect(nombre).toHaveValue(`original-${foto}`);
    await nombre.fill("");
    await expect(app.getByRole("dialog").getByRole("button", { name: "Subir" })).toBeDisabled();
    await nombre.fill("con/barra");
    await expect(app.getByRole("dialog")).toContainText("Sin estos signos");
    await nombre.fill(foto);
    await app.getByRole("dialog").getByRole("button", { name: "Subir" }).click();
    // Se puede cambiar después; con el mismo nombre de otro no deja.
    await zona.getByRole("button", { name: `Cambiar el nombre de ${foto}` }).click();
    await app.getByRole("dialog").getByRole("textbox", { name: "Nombre nuevo" }).fill(`renombrada-${foto}`);
    await app.getByRole("dialog").getByRole("button", { name: "Guardar nombre" }).click();
    await zona.getByRole("button", { name: `Cambiar el nombre de renombrada-${foto}` }).click();
    await app.getByRole("dialog").getByRole("textbox", { name: "Nombre nuevo" }).fill(foto);
    await app.getByRole("dialog").getByRole("button", { name: "Guardar nombre" }).click();
    await zona.getByLabel("Subir cosas para enviar").setInputFiles({ name: foto, mimeType: "image/png", buffer: PNG });
    await expect(app.getByRole("dialog")).toContainText("Ya hay algo con ese nombre");
    await app.keyboard.press("Escape");
    const fila = zona.getByTestId("para-enviar-fila").filter({ hasText: foto });
    await expect(fila.getByText("Sin esta frase, no lo envía.")).toBeVisible();
    const cuando = fila.getByLabel(`Cuándo enviar ${foto}`);
    await cuando.fill("cuando pidan el catálogo");
    await cuando.press("Enter");
    await expect(fila.getByText("Sin esta frase, no lo envía.")).toHaveCount(0);

    const lugar = `Local ${info.project.name} ${Date.now()}`;
    await zona.getByRole("button", { name: "Agregar ubicación" }).click();
    const dialogo = app.getByRole("dialog");
    await dialogo.getByLabel("Nombre del lugar").fill(lugar);
    await dialogo.getByLabel("Coordenadas del lugar").fill("4.65, -74.05");
    await dialogo.getByLabel("Cuándo enviar la ubicación").fill("cuando pregunten dónde quedan");
    await dialogo.getByRole("button", { name: "Agregar", exact: true }).click();
    const punto = zona.getByTestId("para-enviar-fila").filter({ hasText: lugar });
    await expect(punto).toBeVisible();
    // Lo que se envía no cuenta como lo que sabe.
    await expect(app.getByTestId("archivos-del-agente").getByText(foto)).toHaveCount(0);
    expect(await desplazamientoHorizontal(app)).toBe(0);
    await app.screenshot({ path: `e2e/capturas/ia-archivos/${info.project.name}-para-enviar.png`, fullPage: true });

    for (const [f, nombre] of [[fila, foto], [punto, lugar]] as const) {
      await f.getByRole("button", { name: `Quitar ${nombre}` }).click();
      await app.getByRole("dialog").getByRole("button", { name: "Quitar", exact: true }).click();
      await expect(f).toHaveCount(0);
    }
  });

  test("el chat de prueba muestra lo que enviaría", async ({ app }) => {
    const agente = { id: "a1", name: "Ventas", state: "OFF", channelIds: [], testPhones: [], instructions: "Vende", tone: null, knowledgeBase: "x", qualificationCriteria: [], replyDelaySeconds: 8, readFiles: 0 };
    await app.route(/\/api\/ai\/agents$/, (r) => r.fulfill({ json: [agente] }));
    await app.route(/\/api\/ai\/agents\/a1\/files$/, (r) => r.fulfill({ json: [] }));
    await app.route(/\/api\/ai\/agents\/a1\/preview$/, (r) => r.fulfill({ json: { reply: "Aquí va", sent: "el catálogo", handoff: false, handoffReason: null, files: [{ name: "catalogo.pdf", kind: "DOCUMENT" }] } }));
    await abrir(app, "/agente-ia?agente=a1");
    const chat = app.getByTestId("chat-de-prueba");
    await chat.getByLabel("Mensaje de prueba").fill("el catálogo");
    await chat.getByRole("button", { name: "Enviar", exact: true }).click();
    await expect(chat.getByTestId("enviaria")).toHaveText("Enviaría: catalogo.pdf");
  });
});
