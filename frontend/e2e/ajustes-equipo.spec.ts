/**
 * Ajustes como la maqueta: invitar con rol y permisos, cancelar una invitación, filtrar el equipo y descargar la auditoría.
 * La lista del equipo y la invitación se simulan: la cuenta de la demo ya está llena y no se quiere dejar invitaciones sueltas.
 */
import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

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

  await main.getByRole("button", { name: "Invitar persona" }).click();
  const ventana = app.getByRole("dialog", { name: "Invitar personas" });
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
  await main.getByRole("button", { name: /^Invitadas/ }).click();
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
  await main.getByLabel("Buscar persona").fill("gomez");
  await expect(main.getByText("Daniel Gómez")).toBeVisible();
  await expect(main.getByText("Laura Martínez")).toHaveCount(0);
  await main.getByLabel("Buscar persona").fill("");
  await main.getByRole("button", { name: "Desactivadas 1" }).click();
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
  await expect(main.getByText("Correo y contraseña")).toBeVisible();
  await expect(main.getByTestId("cifra-sin responder")).toBeVisible();
  await main.getByRole("button", { name: "30 días" }).click();
  await expect.poll(() => pedidas.length).toBeGreaterThanOrEqual(2);
  const ultima = pedidas.at(-1)!.searchParams;
  expect(Date.parse(ultima.get("to")!) - Date.parse(ultima.get("from")!)).toBeGreaterThan(28 * 86_400_000);
  await main.getByRole("button", { name: "Elegir…" }).click();
  await main.getByLabel("Desde").fill("2026-01-02T08:00");
  await main.getByLabel("Hasta").fill("2026-01-01T08:00");
  await expect(main.getByText("La fecha inicial debe ser anterior a la final.")).toBeVisible();
  expect(await app.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
  await main.getByRole("button", { name: "Todas las personas" }).click();
  await main.getByRole("button", { name: "Permisos", exact: true }).click();
  await main.getByRole("button", { name: /^Observador/ }).click();
  await expect(main.getByText("Puede 0 de 6 cosas")).toBeVisible();
  expect(await app.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
});

test("desde la ficha se manda el enlace, se cambia nombre, rol y acceso, y el historial respeta las fechas", async ({ app }) => {
  const enviadas: string[] = [];
  const historial: URL[] = [];
  // Nada se cambia en la cuenta de la demo: se anota lo que la pantalla pide.
  await app.route(/\/api\/members\/[^/]+(\/name|\/password-reset)?$/, (ruta) => {
    const p = ruta.request();
    if (p.method() === "GET") return ruta.fallback();
    enviadas.push(`${p.method()} ${new URL(p.url()).pathname.replace(/members\/[^/]+/, "members/X")} ${p.postData() ?? ""}`);
    return p.url().endsWith("/password-reset") ? ruta.fulfill({ status: 204 }) : ruta.fulfill({ json: { name: "Otro Nombre" } });
  });
  app.on("request", (r) => /\/api\/audit\?/.test(r.url()) && historial.push(new URL(r.url())));
  await app.goto("/ajustes?tab=equipo");
  const main = app.getByRole("main");
  await main.getByRole("button", { name: "Ver la ficha de Camilo Rojas" }).click();
  await expect.poll(() => historial.length).toBeGreaterThan(0);
  expect(historial[0]!.searchParams.has("actorId") && historial[0]!.searchParams.has("from") && historial[0]!.searchParams.has("to")).toBe(true);
  await main.getByRole("button", { name: "Enviar cambio" }).click();
  await main.getByRole("button", { name: "Editar nombre" }).click();
  const ventana = app.getByRole("dialog", { name: "Editar nombre" });
  await ventana.getByLabel("Nombre").fill("Otro Nombre");
  await ventana.getByRole("button", { name: "Guardar" }).click();
  await expect(ventana).toHaveCount(0);
  await main.getByLabel("Rol de Camilo Rojas").selectOption("MANAGER");
  await main.getByRole("button", { name: "Desactivar" }).click();
  await app.getByRole("dialog").getByRole("button", { name: "Desactivar" }).click();
  await expect.poll(() => enviadas).toEqual([
    expect.stringContaining("POST /api/members/X/password-reset"),
    'PATCH /api/members/X/name {"name":"Otro Nombre"}',
    expect.stringContaining('"role":"MANAGER"'),
    expect.stringContaining('"isActive":false'),
  ]);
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
