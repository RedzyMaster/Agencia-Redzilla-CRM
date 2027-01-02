/** Ajustes en orden (spec ajustes-en-orden): lo nuevo de cada pantalla. No cambia la demo: lo que guarda se intercepta. */
import { abrir, expect, test } from "./fixtures";

test.use({ rol: "propietario" });

test("AC3: el reparto se prueba con un chat y se descarta sin guardar", async ({ app }) => {
  await abrir(app, "/ajustes?tab=equipo");
  const main = app.getByRole("main");
  await main.getByRole("button", { name: "Reparto", exact: true }).click();
  const formas = main.getByRole("group", { name: "Formas de reparto" });
  await formas.getByRole("button", { name: /Por turnos/ }).click();
  await main.getByRole("switch", { name: "Solo a quien esté conectado" }).click();
  const siguiente = main.getByText("Si llega un chat ahora, le cae a").locator("..").getByRole("status");
  const primero = await siguiente.innerText();
  await main.getByRole("button", { name: "Probar: llega un chat" }).click();
  await expect(siguiente).not.toHaveText(primero, { useInnerText: true });
  const camilo = main.getByRole("switch", { name: "Camilo Rojas recibe chats" });
  await camilo.click();
  await expect(main.getByText(/^No entra/).first()).toBeVisible();
  await main.getByRole("button", { name: "Descartar" }).click();
  await expect(camilo).toBeChecked();
  await expect(formas.getByRole("button", { name: /Al que menos tiene/ })).toHaveAttribute("aria-pressed", "true");
  await expect(main.getByRole("button", { name: "Guardar reparto" })).toBeDisabled();
});

test("AC4: comparar todos pone cada permiso en la columna de su rol", async ({ app }) => {
  await abrir(app, "/ajustes?tab=equipo");
  const main = app.getByRole("main");
  await main.getByRole("button", { name: "Permisos", exact: true }).click();
  await main.getByRole("button", { name: "Comparar todos" }).click();
  const tabla = main.getByRole("region", { name: "Comparación de roles" });
  await expect(tabla.getByRole("columnheader")).toContainText(["Puede…", "Administrador", "Gerente", "Asesor", "Observador"]);
  const celdas = (que: string) => tabla.getByRole("row", { name: new RegExp(`^${que}`) }).getByRole("cell");
  await expect(celdas("Conectar canales y pagar el plan")).toHaveText(["Sí", "No", "No", "No"]);
  await expect(celdas("Responder clientes")).toHaveText(["Sí", "Sí", "Sí", "No"]);
  expect(await app.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
});

test("AC6: desde Ajustes se crea una etiqueta del sistema y se edita en su ventana", async ({ app }) => {
  const creadas: Record<string, unknown>[] = [];
  const cambios: Record<string, unknown>[] = [];
  await app.route(/\/api\/tags(\/[^/?]+)?$/, (ruta) => {
    const metodo = ruta.request().method();
    if (metodo === "GET") return ruta.fallback();
    const cuerpo = ruta.request().postDataJSON() as Record<string, unknown>;
    (metodo === "POST" ? creadas : cambios).push(cuerpo);
    return ruta.fulfill({ status: metodo === "POST" ? 201 : 200, json: { id: "e2e", color: "#000000", ...cuerpo } });
  });
  await abrir(app, "/ajustes?tab=etiquetas");
  const main = app.getByRole("main");
  await main.getByLabel("Nombre de la etiqueta nueva").fill("Vecino");
  await main.getByRole("button", { name: "Agregar" }).click();
  await expect.poll(() => creadas.at(-1)).toMatchObject({ name: "Vecino", system: false });
  await expect(main.getByLabel("Nombre de la etiqueta nueva")).toHaveValue("");
  await main.getByRole("group", { name: "Tipo de etiqueta" }).getByRole("button", { name: "Del sistema" }).click();
  await expect(main.getByLabel("Grupo")).toBeDisabled();
  await main.getByLabel("Nombre de la etiqueta nueva").fill("Pide factura");
  await main.getByRole("button", { name: "Agregar" }).click();
  await expect.poll(() => creadas.at(-1)).toMatchObject({ name: "Pide factura", system: true });

  await main.getByRole("button", { name: "Editar Urgente" }).click();
  const ventana = app.getByRole("dialog", { name: "Editar etiqueta" });
  await ventana.getByLabel("Nombre de la etiqueta").fill("Muy urgente");
  await ventana.getByRole("button", { name: "Guardar" }).click();
  await expect.poll(() => cambios.at(-1)).toMatchObject({ name: "Muy urgente" });
});

test("AC7: cada número muestra «Editar», «Llamadas» y su equipo", async ({ app }) => {
  const canal = (id: string, name: string) => ({ id, type: "WHATSAPP", name, externalId: id, displayIdentifier: "+57 300 000 0000", status: "CONNECTED", settings: { simulated: true }, lastMessageAt: null, hasCredentials: false, hasServiceWindow: true, wabaId: null });
  await app.route("**/api/channels", (ruta) => (ruta.request().method() === "GET" ? ruta.fulfill({ json: [canal("e2e_a", "Línea A"), canal("e2e_b", "Línea B")] }) : ruta.fallback()));
  await app.route("**/api/teams", (ruta) => ruta.fulfill({ json: [{ id: "t", name: "Cobranza", description: null, color: "#2563eb", image: null, userIds: [], channelIds: ["e2e_a"], routingRules: null, openChats: 0, unanswered: 0, contacts: 0 }] }));
  await abrir(app, "/ajustes?tab=canales");
  const fila = (nombre: string) => app.getByRole("main").getByRole("listitem").filter({ hasText: nombre });
  await expect(fila("Línea A")).toContainText("· Cobranza");
  await expect(fila("Línea B")).toContainText("· Sin equipo");
  await expect(fila("Línea A").getByRole("button", { name: "Editar Línea A" })).toHaveText("Editar");
  await expect(fila("Línea A").getByRole("button", { name: "Llamadas de Línea A" })).toHaveText("Llamadas");
});
