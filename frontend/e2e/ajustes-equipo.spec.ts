/**
 * Ajustes como la maqueta: invitar con rol y permisos, cancelar una invitación, filtrar el equipo y descargar la auditoría.
 * La lista del equipo y la invitación se simulan: la cuenta de la demo ya está llena y no se quiere dejar invitaciones sueltas.
 */
import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { desplazamientoHorizontal, expect, test } from "./fixtures";

test.use({ rol: "propietario" });

const miembro = (id: string, name: string, role: string, extra: Record<string, unknown> = {}) => ({
  id,
  userId: `u-${id}`,
  name,
  email: `${id}@ejemplo.co`,
  avatarUrl: null,
  role,
  presence: "OFFLINE",
  attentionScore: 80,
  isActive: true,
  canManageTemplates: false,
  canSendBroadcasts: false,
  lastSeenAt: null,
  ...extra,
});

async function equipoSimulado(page: Page) {
  const enviadas: Record<string, unknown>[] = [];
  let invitaciones = [{ id: "inv1", email: "sofia@ejemplo.co", role: "ADVISOR", expiresAt: new Date(Date.now() + 5 * 86_400_000).toISOString(), canManageTemplates: false, canSendBroadcasts: true }];
  await page.route(/\/api\/members(\?.*)?$/, (ruta) =>
    ruta.fulfill({ json: { members: [miembro("daniel", "Daniel Gómez", "OWNER"), miembro("laura", "Laura Martínez", "MANAGER"), miembro("pedro", "Pedro Inactivo", "ADVISOR", { isActive: false })], invitations: invitaciones } }),
  );
  await page.route(/\/api\/members\/invite$/, (ruta) => {
    enviadas.push(ruta.request().postDataJSON() as Record<string, unknown>);
    return ruta.fulfill({ status: 201, json: { inviteUrl: "http://localhost/invitacion/abc", sentTo: null } });
  });
  await page.route(/\/api\/members\/invitations\/[^/]+$/, (ruta) => {
    if (ruta.request().method() !== "DELETE" || !ruta.request().url().endsWith("/inv1")) return ruta.fulfill({ status: 404 });
    invitaciones = [];
    return ruta.fulfill({ status: 204 });
  });
  return enviadas;
}

test("invitar varios correos con rol y permisos, y cancelar una invitación", async ({ app }) => {
  const enviadas = await equipoSimulado(app);
  await app.goto("/ajustes?tab=equipo");
  const main = app.getByRole("main");
  await expect(main.getByRole("heading", { level: 1, name: /Ajustes.*Tu equipo/ })).toBeVisible();

  await main.getByRole("button", { name: "Invitar miembro" }).click();
  const ventana = app.getByRole("dialog", { name: "Invitar miembros" });
  await ventana.getByLabel("Correo").fill("uno@ejemplo.co, dos@ejemplo.co");
  await ventana.getByText("Ve todos los chats y ordena el trabajo").click();
  await expect(ventana.getByRole("radio", { name: /Gerente/ })).toBeChecked();
  // Las dos casillas vienen marcadas; aquí se quita una.
  await ventana.getByRole("switch", { name: "Podrá crear plantillas" }).click();
  await ventana.getByRole("button", { name: "Enviar invitación" }).click();
  await expect(ventana.getByText("Enlace de invitación listo para dos@ejemplo.co")).toBeVisible();
  expect(enviadas).toEqual([
    { email: "uno@ejemplo.co", role: "MANAGER", canManageTemplates: false, canSendBroadcasts: true },
    { email: "dos@ejemplo.co", role: "MANAGER", canManageTemplates: false, canSendBroadcasts: true },
  ]);
  await ventana.getByRole("button", { name: "Listo" }).click();

  // Reenviar conserva el rol y los permisos.
  await main.getByRole("button", { name: /^Invitados/ }).click();
  await main.getByRole("button", { name: /Reenviar/ }).click();
  await expect.poll(() => enviadas.length).toBe(3);
  expect(enviadas[2]).toEqual({ email: "sofia@ejemplo.co", role: "ADVISOR", canManageTemplates: false, canSendBroadcasts: true });
  await app.keyboard.press("Escape");

  await main.getByRole("button", { name: "Cancelar la invitación a sofia@ejemplo.co" }).click();
  await app.getByRole("dialog", { name: "Cancelar invitación" }).getByRole("button", { name: "Cancelar invitación" }).click();
  await expect(main.getByText("sofia@ejemplo.co")).toHaveCount(0);
});

test("el equipo se filtra por nombre y por estado", async ({ app }) => {
  await equipoSimulado(app);
  await app.goto("/ajustes?tab=equipo");
  const main = app.getByRole("main");
  await expect(main.getByText("Laura Martínez")).toBeVisible();
  await expect(main.getByText("Pedro Inactivo")).toHaveCount(0);
  await main.getByLabel("Buscar miembros").fill("gomez");
  await expect(main.getByText("Daniel Gómez")).toBeVisible();
  await expect(main.getByText("Laura Martínez")).toHaveCount(0);
  await main.getByLabel("Buscar miembros").fill("");
  await main.getByRole("button", { name: "Desactivados 1" }).click();
  await expect(main.getByText("Pedro Inactivo")).toBeVisible();
  // En el celular nada se sale de la pantalla.
  expect(await app.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
});

test("la ficha de una persona muestra su cuenta, sus cifras por fechas y lo que puede su rol", async ({ app }) => {
  await app.goto("/ajustes?tab=equipo");
  const main = app.getByRole("main");
  const pedidas: URL[] = [];
  app.on("request", (r) => r.url().includes("/profile?") && pedidas.push(new URL(r.url())));
  await main.getByRole("button", { name: "Ver la ficha de Laura Martínez" }).click();
  await expect(main.getByRole("heading", { level: 2, name: "Laura Martínez" })).toBeVisible();
  await expect(main.getByText("gerente@redzilla.co")).toBeVisible();
  await expect(main.getByText("Contraseña", { exact: true })).toHaveCount(0);
  await expect(main.getByTestId("cifra-esperan respuesta")).toBeVisible();
  await main.getByLabel("Canal").selectOption("t:WHATSAPP");
  await expect.poll(() => pedidas.at(-1)?.searchParams.get("channelType")).toBe("WHATSAPP");
  await main.getByRole("button", { name: "30 días" }).click();
  await expect.poll(() => pedidas.length).toBeGreaterThanOrEqual(2);
  const ultima = pedidas.at(-1)!.searchParams;
  expect(Date.parse(ultima.get("to")!) - Date.parse(ultima.get("from")!)).toBeGreaterThan(28 * 86_400_000);
  await main.getByRole("button", { name: "Elegir…" }).click();
  // Tocar en cualquier parte del campo abre el calendario.
  await app.evaluate(() => {
    const w = window as unknown as { abiertos: number };
    w.abiertos = 0;
    HTMLInputElement.prototype.showPicker = () => void w.abiertos++;
  });
  await main.getByLabel("Desde").click({ position: { x: 20, y: 12 } });
  expect(await app.evaluate(() => (window as unknown as { abiertos: number }).abiertos)).toBe(1);
  await main.getByLabel("Desde").fill("2026-01-02T08:00");
  await main.getByLabel("Hasta").fill("2026-01-01T08:00");
  await expect(main.getByText("La fecha inicial debe ser anterior a la final.")).toBeVisible();
  expect(await app.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
  await main.getByRole("button", { name: "Todos los miembros" }).click();
  await main.getByRole("button", { name: "Permisos", exact: true }).click();
  await main.getByRole("button", { name: /^Observador/ }).click();
  await expect(main.getByText("Puede 0 de 6 cosas")).toBeVisible();
  expect(await app.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
});

test("con correo en el servidor, la invitación también deja el enlace para copiarlo", async ({ app }) => {
  await equipoSimulado(app);
  await app.route(/\/api\/members\/invite$/, (ruta) => ruta.fulfill({ status: 201, json: { inviteUrl: "http://localhost/invitacion/xyz", sentTo: "tres@ejemplo.co" } }));
  await app.goto("/ajustes?tab=equipo");
  await app.getByRole("main").getByRole("button", { name: "Invitar miembro" }).click();
  const ventana = app.getByRole("dialog", { name: "Invitar miembros" });
  await ventana.getByLabel("Correo").fill("tres@ejemplo.co");
  await ventana.getByRole("button", { name: "Enviar invitación" }).click();
  await expect(app.getByText("Le enviamos la invitación a tres@ejemplo.co")).toBeVisible();
  await expect(ventana.getByRole("button", { name: "Copiar el enlace de tres@ejemplo.co" })).toBeVisible();
});

test("en el celular la ficha abre sin el recuadro de invitar, y en la lista sigue", async ({ app }) => {
  await app.goto("/ajustes?tab=equipo");
  const main = app.getByRole("main");
  const invitar = main.getByRole("button", { name: "Invitar miembro" });
  await expect(invitar).toBeVisible();
  await main.getByRole("button", { name: "Ver la ficha de Laura Martínez" }).click();
  await expect(main.getByRole("heading", { level: 2, name: "Laura Martínez" })).toBeVisible();
  await expect(invitar).toBeVisible({ visible: app.viewportSize()!.width >= 640 });
  await main.getByRole("button", { name: "Todos los miembros" }).click();
  await expect(invitar).toBeVisible();
});

test("desde la ficha se elimina a la persona, se cambia nombre, rol y acceso, y el historial respeta las fechas", async ({ app }) => {
  const enviadas: string[] = [];
  const historial: URL[] = [];
  // Nada se cambia en la cuenta de la demo: se anota lo que la pantalla pide.
  await app.route(/\/api\/members\/[^/]+(\/name)?$/, (ruta) => {
    const p = ruta.request();
    if (p.method() === "GET") return ruta.fallback();
    enviadas.push(`${p.method()} ${new URL(p.url()).pathname.replace(/members\/[^/]+/, "members/X")} ${p.postData() ?? ""}`);
    return p.method() === "DELETE" ? ruta.fulfill({ status: 204 }) : ruta.fulfill({ json: { name: "Otro Nombre" } });
  });
  app.on("request", (r) => /\/api\/audit\?/.test(r.url()) && historial.push(new URL(r.url())));
  await app.goto("/ajustes?tab=equipo");
  const main = app.getByRole("main");
  await main.getByRole("button", { name: "Ver la ficha de Camilo Rojas" }).click();
  await expect.poll(() => historial.length).toBeGreaterThan(0);
  expect(historial[0]!.searchParams.has("actorId") && historial[0]!.searchParams.has("from") && historial[0]!.searchParams.has("to")).toBe(true);
  await expect(main.getByRole("button", { name: "Enviar cambio" })).toHaveCount(0);
  await main.getByRole("button", { name: "Editar nombre" }).click();
  const ventana = app.getByRole("dialog", { name: "Editar nombre" });
  await ventana.getByLabel("Nombre").fill("Otro Nombre");
  await ventana.getByRole("button", { name: "Guardar" }).click();
  await expect(ventana).toHaveCount(0);
  await main.getByLabel("Rol de Camilo Rojas").selectOption("MANAGER");
  await main.getByRole("button", { name: "Desactivar" }).click();
  await app.getByRole("dialog").getByRole("button", { name: "Desactivar" }).click();
  await main.getByRole("button", { name: "Eliminar del equipo" }).click();
  await app.getByRole("dialog").getByRole("button", { name: "Eliminar", exact: true }).click();
  await expect(main.getByRole("button", { name: "Ver la ficha de Camilo Rojas" })).toBeVisible();
  await expect.poll(() => enviadas).toEqual([
    'PATCH /api/members/X/name {"name":"Otro Nombre"}',
    expect.stringContaining('"role":"MANAGER"'),
    expect.stringContaining('"isActive":false'),
    "DELETE /api/members/X ",
  ]);
});

test("el historial de la ficha va por páginas de 20 y dice sobre quién fue", async ({ app }) => {
  await app.route(/\/api\/audit\?/, (ruta) => {
    const pagina = Number(new URL(ruta.request().url()).searchParams.get("page"));
    const items = Array.from({ length: pagina === 1 ? 20 : 5 }, (_, i) => ({ id: `${pagina}-${i}`, at: new Date().toISOString(), text: `acción ${pagina}-${i}`, detail: i ? [] : [{ etiqueta: "Contacto", valor: "Ana Gómez" }, { etiqueta: "Repetido", valor: "acción" }] }));
    return ruta.fulfill({ json: { items, total: 25, nextCursor: null } });
  });
  await app.goto("/ajustes?tab=equipo");
  const main = app.getByRole("main");
  await main.getByRole("button", { name: "Ver la ficha de Camilo Rojas" }).click();
  await expect(main.getByText("Página 1 de 2 · 25 acciones")).toBeVisible();
  await expect(main.getByText("Contacto: Ana Gómez", { exact: true })).toBeVisible();
  await expect(main.getByRole("button", { name: "Ver más" })).toHaveCount(0);
  await main.getByRole("button", { name: "Siguiente" }).click();
  await expect(main.getByText("Página 2 de 2 · 25 acciones")).toBeVisible();
  await expect(main.getByText("acción 2-4", { exact: false })).toBeVisible();
  await expect(main.getByRole("button", { name: "Siguiente" })).toBeDisabled();
  expect(await app.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
});

test("las etiquetas muestran sus contactos", async ({ app }) => {
  await app.goto("/ajustes?tab=etiquetas");
  const main = app.getByRole("main");
  await expect(main.getByRole("region", { name: "Etiquetas del sistema" }).getByText(/\d+ contactos?/).first()).toBeVisible();
});

test("la descarga de la auditoría lleva los filtros, no ejecuta fórmulas y avisa si quedó recortada", async ({ app }) => {
  const pedidas: URL[] = [];
  await app.route(/\/api\/audit(\?.*)?$/, (ruta) => {
    pedidas.push(new URL(ruta.request().url()));
    const fila = { id: "a" + pedidas.length, at: new Date().toISOString(), actor: { kind: "USER", name: "=1+1" }, source: null, text: "cambió un rol", object: { type: "contacto", id: null }, detail: [] };
    return ruta.fulfill({ json: { items: [fila], nextCursor: "c" + pedidas.length } });
  });
  await app.goto("/ajustes?tab=auditoria");
  const main = app.getByRole("main");
  await main.getByRole("button", { name: "30 días" }).click();
  await expect(main.getByTestId("lista-auditoria")).toBeVisible();
  const [archivo] = await Promise.all([app.waitForEvent("download"), main.getByRole("button", { name: "Descargar" }).click()]);
  expect(archivo.suggestedFilename()).toMatch(/^auditoria-\d{4}-\d{2}-\d{2}\.csv$/);
  const texto = await readFile(await archivo.path(), "utf8");
  expect(texto).toContain('"Cuándo";"Quién";"Qué hizo"');
  expect(texto).toContain('"\'=1+1";"cambió un rol"');
  await expect(app.getByText(/Acota las fechas/)).toBeVisible();
  const descarga = pedidas.filter((u) => u.searchParams.get("take") === "100");
  expect(descarga).toHaveLength(10);
  expect(descarga.every((u) => u.searchParams.has("from") && u.searchParams.has("to"))).toBe(true);
});

test("Equipo dice «miembros», sus pestañas no sacan flechas y el perfil enseña los avisos del celular", async ({ app }) => {
  await app.goto("/ajustes?tab=equipo");
  const main = app.getByRole("main");
  await expect(main.getByRole("button", { name: "Miembros", exact: true })).toBeVisible();
  await expect(main.getByLabel("Buscar miembros")).toBeVisible();
  const sobra = await main.getByRole("group", { name: "Secciones de Ajustes" }).evaluate((el) => el.scrollHeight - el.clientHeight);
  expect(sobra).toBe(0);
  await app.goto("/perfil");
  await expect(app.getByRole("main").getByText("Avisos en tu celular")).toBeVisible();
});

test("al invitar se eligen los canales que podrá ver", async ({ app }) => {
  const enviadas = await equipoSimulado(app);
  await app.route(/\/api\/channels(\?.*)?$/, (ruta) =>
    ruta.fulfill({ json: [{ id: "ch1", type: "WHATSAPP", name: "Ventas", displayIdentifier: "+57 300 000 0001", status: "CONNECTED", settings: {} }, { id: "ch2", type: "WHATSAPP", name: "Soporte", displayIdentifier: "+57 300 000 0002", status: "CONNECTED", settings: {} }] }),
  );
  await app.goto("/ajustes?tab=equipo");
  await app.getByRole("main").getByRole("button", { name: "Invitar miembro" }).click();
  const ventana = app.getByRole("dialog", { name: "Invitar miembros" });
  await ventana.getByLabel("Correo").fill("uno@ejemplo.co");
  await expect(ventana.getByText("Todos, también los que conectes después.")).toBeVisible();
  await ventana.getByRole("checkbox", { name: /Soporte/ }).uncheck();
  await ventana.getByRole("button", { name: "Enviar invitación" }).click();
  await expect.poll(() => enviadas).toMatchObject([{ email: "uno@ejemplo.co", channelIds: ["ch1"] }]);
  expect(await desplazamientoHorizontal(app)).toBe(0);
});

test("reenviar conserva los canales de la invitación", async ({ app }) => {
  const enviadas = await equipoSimulado(app);
  await app.route(/\/api\/members(\?.*)?$/, (ruta) =>
    ruta.fulfill({ json: { members: [miembro("daniel", "Daniel Gómez", "OWNER")], invitations: [{ id: "inv2", email: "nora@ejemplo.co", role: "ADVISOR", expiresAt: new Date(Date.now() + 5 * 86_400_000).toISOString(), canManageTemplates: false, canSendBroadcasts: false, channelIds: ["ch1"] }] } }),
  );
  await app.goto("/ajustes?tab=equipo");
  await app.getByRole("main").getByRole("button", { name: /^Invitados/ }).click();
  await app.getByRole("main").getByRole("button", { name: /Reenviar/ }).click();
  await expect.poll(() => enviadas).toMatchObject([{ email: "nora@ejemplo.co", channelIds: ["ch1"] }]);
});
