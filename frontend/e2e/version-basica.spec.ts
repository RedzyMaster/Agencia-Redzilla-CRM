/**
 * R1 · El plan Básico (y la prueba) no muestra Seguimientos, Flujos, Secuencias, «Cuenta y marca», «API y webhooks», canales que no
 * sean WhatsApp, el botón «Llamar» ni lo técnico y en dólares de Redzy. La cuenta de demostración es «Profesional» y lo ve todo:
 * aquí la sesión llega marcada como básica, igual que la manda el servidor. Los frenos del servidor se prueban en el backend.
 */
import type { Page } from "@playwright/test";
import { abrirFiltros } from "./ayudas-filtros";
import { abrir, desplazamientoHorizontal, expect, sesionDe, test, type Rol } from "./fixtures";

const OCULTAS = /^(Embudo|Seguimientos|Flujos|Secuencias)/;

async function comoBasico(page: Page, rol: Rol = "propietario") {
  const sesion = JSON.parse(sesionDe(rol)) as { user: { accounts: object[] } };
  sesion.user.accounts = sesion.user.accounts.map((c) => ({ ...c, plan: "Básico", basico: true }));
  await page.route("**/api/auth/refresh", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(sesion) }));
}

const enCelular = (page: Page) => (page.viewportSize()?.width ?? 1280) < 768;

test.use({ rol: "propietario" });

test.beforeEach(async ({ app }) => comoBasico(app));

test("el menú y el buscador no ofrecen lo que el plan no incluye", async ({ app }) => {
  await abrir(app, "/inicio");
  if (enCelular(app)) await app.getByRole("button", { name: "Más secciones y perfil" }).click();
  await expect(app.getByRole(enCelular(app) ? "menuitem" : "link", { name: "Difusiones" }).first()).toBeVisible();
  await expect(app.getByRole("link", { name: OCULTAS })).toHaveCount(0);
  await expect(app.getByRole("menuitem", { name: OCULTAS })).toHaveCount(0);
  if (enCelular(app)) await app.keyboard.press("Escape");
  await app.keyboard.press("Control+k");
  await expect(app.getByRole("option", { name: "Difusiones" })).toBeVisible();
  await expect(app.getByRole("option", { name: OCULTAS })).toHaveCount(0);
});

test("escribiendo la dirección de algo oculto se llega a Resumen", async ({ app }) => {
  for (const ruta of ["/pipeline", "/seguimientos", "/automatizaciones", "/automatizaciones/nueva", "/secuencias"]) {
    await app.goto(ruta);
    await expect(app).toHaveURL(/\/inicio$/);
  }
});

test("Configuración abre en una pestaña visible, también con la dirección de una oculta", async ({ app }) => {
  for (const ruta of ["/ajustes", "/ajustes?tab=api", "/ajustes?tab=cuenta", "/ajustes?tab=embudo"]) {
    await abrir(app, ruta);
    await expect(app.getByRole("button", { name: "Equipo", exact: true }).or(app.getByRole("tab", { name: "Equipo" })).first()).toBeVisible();
    await expect(app.getByText("Invitar al equipo")).toBeVisible();
  }
  await expect(app.getByText("Cuenta y marca")).toHaveCount(0);
  await expect(app.getByText("API y webhooks")).toHaveCount(0);
  expect(await desplazamientoHorizontal(app)).toBeLessThanOrEqual(0);
});

test("Canales habla solo de WhatsApp", async ({ app }) => {
  await abrir(app, "/ajustes?tab=canales");
  await expect(app.getByText("Canales conectados")).toBeVisible();
  await app.getByText("Avanzado", { exact: true }).click();
  await app.getByRole("button", { name: "Conectar con ID y token" }).click();
  await expect(app.getByRole("dialog").getByLabel("Tipo de canal")).toHaveCount(0);
  await expect(app.getByText(/chat web|chat de tu página/i)).toHaveCount(0);
});

test("el Resumen no habla de seguimientos, ventas ni embudo, y sí de chats, contactos y la IA", async ({ app }) => {
  await abrir(app, "/inicio");
  await expect(app.getByText("Conversaciones nuevas")).toBeVisible();
  await expect(app.getByText("Contactos nuevos")).toBeVisible();
  await expect(app.getByText("Resueltas sin humano").first()).toBeVisible();
  await expect(app.getByTestId("senales-ia").getByText("Quiere comprar")).toBeVisible();
  for (const texto of ["Ventas (30 días)", "Conversión", "Meta del mes"]) await expect(app.getByText(texto, { exact: true })).toHaveCount(0);
  await expect(app.getByRole("heading", { name: "Embudo" })).toHaveCount(0);
  await expect(app.getByRole("link", { name: /Programar seguimiento|Nueva oportunidad/ })).toHaveCount(0);
  expect(await desplazamientoHorizontal(app)).toBeLessThanOrEqual(0);
});

test("Informes sigue ahí, sin ventas ni embudo", async ({ app }) => {
  await abrir(app, "/informes");
  await expect(app.getByText("Chats atendidos")).toBeVisible();
  await expect(app.getByTestId("bloque-ia-redzy")).toBeVisible();
  await expect(app.getByTestId("senales-ia").getByRole("listitem").filter({ hasText: "Pide precio" })).toHaveText(/Pide precio\s*\d+/);
  await expect(app.getByTestId("tarjeta-asesor").first()).toBeVisible();
  await expect(app.getByText("¿Dónde se pierde la venta?")).toHaveCount(0);
  for (const texto of ["Ventas", "Valor vendido"]) await expect(app.getByText(texto, { exact: true })).toHaveCount(0);
  expect(await desplazamientoHorizontal(app)).toBeLessThanOrEqual(0);
});

test("Etiquetas muestra las del sistema aparte, y no está la pestaña Embudo", async ({ app }) => {
  await abrir(app, "/ajustes?tab=etiquetas");
  await expect(app.getByRole("region", { name: "Etiquetas del sistema" }).getByText("Quiere comprar")).toBeVisible();
  await expect(app.getByRole("region", { name: "Tus etiquetas" }).getByText("Quiere comprar")).toHaveCount(0);
  await expect(app.getByRole("button", { name: "Embudo", exact: true }).or(app.getByRole("tab", { name: "Embudo" }))).toHaveCount(0);
  expect(await desplazamientoHorizontal(app)).toBeLessThanOrEqual(0);
});

test("Contactos y la ficha no muestran el embudo", async ({ app }) => {
  await abrir(app, "/contactos");
  await expect(app.locator("tbody tr").first()).toBeVisible();
  await expect(app.getByText("Embudo", { exact: true }).filter({ visible: true })).toHaveCount(0);
  await app.locator("tbody tr", { hasText: "Laura Gómez" }).first().locator("td").nth(1).click();
  const hoja = app.getByRole("dialog", { name: "Hoja de vida del contacto" });
  await expect(hoja.getByText("Resumen del cliente")).toBeVisible();
  await expect(hoja.getByRole("list", { name: /^Etapas? / })).toHaveCount(0);
  await hoja.getByRole("tab", { name: /Actividad/ }).click();
  await expect(hoja.getByText("Línea de tiempo")).toBeVisible();
  await expect(hoja.getByRole("option", { name: "Etapas" })).toHaveCount(0);
});

test("una difusión no ofrece elegir por etapa del embudo", async ({ app }) => {
  // Sin los botones flotantes de ayuda (vienen apagados en la app): aquí taparían «Siguiente».
  await app.addInitScript(() => window.localStorage.setItem("redzy.barra", JSON.stringify({ state: { activas: { notificaciones: true, compacto: true, ayuda: false } }, version: 3 })));
  await abrir(app, "/difusiones/nueva");
  await app.getByLabel("Nombre de la difusión").fill("Prueba del Básico");
  await app.getByLabel("Número de WhatsApp").selectOption({ label: "WhatsApp Ventas" });
  await app.getByRole("button", { name: /reactivacion/i }).first().click();
  await app.getByRole("button", { name: "Siguiente", exact: true }).click();
  await app.getByLabel("Dato 1: de dónde sale").selectOption({ label: "Dato del contacto: nombre de pila" });
  await app.getByLabel("Dato 1: texto de reserva").fill("cliente");
  await app.getByRole("button", { name: "Siguiente", exact: true }).click();
  await expect(app.getByRole("group", { name: "Etiquetas" })).toBeVisible();
  await expect(app.getByText("Etapa del embudo")).toHaveCount(0);
});

test("el chat no muestra etapas de venta", async ({ app }) => {
  await abrir(app, "/bandeja");
  // El filtro de la lista no ofrece etapas (las demás secciones sí están, para que la ausencia signifique algo).
  await abrirFiltros(app);
  await expect(app.getByRole("heading", { name: "Etiquetas del sistema", exact: true })).toBeVisible();
  await expect(app.getByRole("heading", { name: "Etapas", exact: true })).toHaveCount(0);
  await abrir(app, "/bandeja");
  await app.locator('a[href^="/bandeja/"]').first().click();
  // La ficha del chat entra cerrada: hay que abrirla para que su ausencia signifique algo.
  await app.getByRole("button", { name: "Ver ficha" }).click();
  await expect(app.getByRole("complementary", { name: "Ficha del contacto" })).toBeVisible();
  await expect(app.getByText("Etapa del pipeline")).toHaveCount(0);
});

test("el nombre del negocio se cambia en Perfil", async ({ app }) => {
  await abrir(app, "/perfil");
  const campo = app.getByLabel("Nombre del negocio");
  await expect(campo).toHaveValue("Redzilla Demo");
  await expect(app.getByRole("link", { name: "Ajustes", exact: true })).toHaveCount(0);
  // Se guarda el mismo nombre: la base de pruebas la comparten otras pruebas.
  const guardado = app.waitForRequest((r) => r.method() === "PATCH" && r.url().endsWith("/api/account"));
  const boton = app.getByRole("button", { name: "Guardar nombre" });
  expect((await boton.boundingBox())!.height).toBeGreaterThanOrEqual(enCelular(app) ? 44 : 28);
  await boton.click();
  expect((await guardado).postDataJSON()).toEqual({ name: "Redzilla Demo" });
});

test("la ficha del contacto no tiene «Llamar» ni seguimientos, y conserva la estrella", async ({ app }) => {
  await abrir(app, "/contactos");
  await app.getByRole("link", { name: /Carlos/ }).or(app.getByText(/Carlos/)).first().click();
  const ficha = app.getByRole("tab", { name: /Actividad/ });
  await expect(ficha).toBeVisible();
  await expect(app.getByRole("button", { name: "Seguimiento", exact: true })).toBeVisible();
  await expect(app.getByRole("link", { name: "Llamar" })).toHaveCount(0);
  await ficha.click();
  await expect(app.getByText("Línea de tiempo")).toBeVisible();
  await expect(app.getByRole("button", { name: /Agendar/ })).toHaveCount(0);
  await expect(app.getByRole("option", { name: "Seguimientos" })).toHaveCount(0);
});

test("Redzy no muestra proveedores, modelos ni dólares", async ({ app }) => {
  await abrir(app, "/agente-ia?pestana=consumo");
  await expect(app.getByRole("tabpanel")).toBeVisible();
  await expect(app.getByTestId("avanzado-consumo")).toHaveCount(0);
  await abrir(app, "/agente-ia?pestana=proveedores");
  await expect(app.getByRole("tabpanel")).toBeVisible();
  await expect(app.getByTestId("avanzado-proveedores")).toHaveCount(0);
});

const SIN_AYUDA = () => window.localStorage.setItem("redzy.barra", JSON.stringify({ state: { activas: { notificaciones: true, compacto: true, ayuda: false } }, version: 3 }));

test("la tarjeta rápida de un contacto no muestra estado de venta ni pendientes", async ({ app }) => {
  test.skip(enCelular(app), "La tarjeta rápida sale al pasar el ratón: solo en computador");
  await abrir(app, "/contactos");
  await app.locator("tbody tr", { hasText: "Laura Gómez" }).getByText("Laura Gómez").hover();
  const tarjeta = app.locator("[data-radix-popper-content-wrapper]");
  await expect(tarjeta.getByText("Último mensaje")).toBeVisible();
  await expect(tarjeta.getByText("Pendiente")).toHaveCount(0);
  await expect(tarjeta.getByText(/^(Nuevo|Interesado|Cliente|Perdido)$/)).toHaveCount(0);
});

test("elegir contactos y exportar no ofrecen el embudo", async ({ app }) => {
  await app.addInitScript(SIN_AYUDA);
  await abrir(app, "/contactos");
  await app.locator("tbody tr").first().getByRole("checkbox").check();
  await expect(app.getByRole("button", { name: "Exportar", exact: true }).first()).toBeVisible();
  await expect(app.getByRole("button", { name: /Embudo/ })).toHaveCount(0);
  await app.getByRole("button", { name: "Exportar", exact: true }).first().click();
  const ventana = app.getByRole("dialog");
  await expect(ventana.getByLabel("Origen")).toBeVisible();
  await expect(ventana.getByLabel("Embudo")).toHaveCount(0);
});

const cambio = (id: string, action: string, diff: object) => ({ id, action, diff, actorId: null, at: new Date().toISOString() });
const DE_VENTA = [cambio("1", "opportunity.moved", { from: "Nuevo", to: "Calificado" }), cambio("2", "person.updated", { status: "CUSTOMER" })];

async function historialCon(page: Page, cambios: object[]) {
  await page.route("**/api/contacts/*/changes", (route) => route.fulfill({ json: cambios }));
  await abrir(page, "/contactos");
  await page.locator("tbody tr", { hasText: "Laura Gómez" }).first().locator("td").nth(1).click();
  const hoja = page.getByRole("dialog", { name: "Hoja de vida del contacto" });
  await hoja.getByRole("tab", { name: /Cambios/ }).click();
  return hoja;
}

test("el historial de cambios no cuenta movimientos de venta", async ({ app }) => {
  const hoja = await historialCon(app, [...DE_VENTA, cambio("3", "person.updated", { status: "LOST", city: "Cali" })]);
  await expect(hoja.getByText(/cambió la ciudad a «Cali»/)).toBeVisible();
  await expect(hoja.getByText(/embudo|cambió el estado|editó datos del contacto/i)).toHaveCount(0);
});

test("un historial hecho solo de ventas dice que no hay cambios", async ({ app }) => {
  const hoja = await historialCon(app, DE_VENTA);
  await expect(hoja.getByText("Todavía no hay cambios anotados en esta ficha.")).toBeVisible();
});

test("en los demás planes el historial sigue contando las ventas", async ({ app }) => {
  await app.unroute("**/api/auth/refresh");
  await app.route("**/api/auth/refresh", (route) => route.fulfill({ status: 200, contentType: "application/json", body: sesionDe("propietario") }));
  const hoja = await historialCon(app, DE_VENTA);
  await expect(hoja.getByText(/movió en el embudo/i)).toBeVisible();
  await expect(hoja.getByText(/cambió el estado/i)).toBeVisible();
});

test("con «Ayuda» encendida los botones flotantes no tapan la barra de una difusión", async ({ app }) => {
  test.skip(enCelular(app), "Los botones flotantes no salen en celular");
  await abrir(app, "/difusiones/nueva");
  const ayuda = app.getByTestId("ayuda-flotante");
  await expect(ayuda).toBeVisible();
  const siguiente = app.getByRole("button", { name: "Siguiente", exact: true });
  const [boton, columna] = [(await siguiente.boundingBox())!, (await ayuda.boundingBox())!];
  expect(boton.x + boton.width).toBeLessThanOrEqual(columna.x);
});

test("las plantillas tienen su propia pestaña, fuera de Canales", async ({ app }) => {
  await abrir(app, "/ajustes?tab=canales");
  await expect(app.getByText("Canales conectados")).toBeVisible();
  await expect(app.getByRole("heading", { name: "Plantillas de WhatsApp" })).toHaveCount(0);
  await app.getByRole("main").getByRole("button", { name: "Plantillas", exact: true }).click();
  await expect(app).toHaveURL(/\/ajustes\?tab=plantillas$/);
  await expect(app.getByRole("heading", { name: "Plantillas de WhatsApp" })).toBeVisible();
  expect(await desplazamientoHorizontal(app)).toBeLessThanOrEqual(0);
});

test("las etiquetas del sistema llevan chispas y las propias un punto", async ({ app }) => {
  await abrir(app, "/ajustes?tab=etiquetas");
  const sistema = app.getByRole("region", { name: "Etiquetas del sistema" }).getByRole("listitem");
  await expect(sistema.first()).toBeVisible();
  await expect(sistema.first().locator("svg.lucide-sparkles")).toHaveCount(1);
  await expect(app.getByRole("region", { name: "Tus etiquetas" }).locator("svg.lucide-sparkles")).toHaveCount(0);
});

test("el menú va por módulos sin rayas, con Difusiones junto a Bandeja y Contactos, y dice el plan", async ({ app }, info) => {
  test.skip(info.project.name.startsWith("movil"), "El menú lateral es del computador");
  await abrir(app, "/inicio");
  const menu = app.getByRole("complementary");
  const trabajo = menu.locator('[data-modulo="trabajo"]');
  for (const nombre of ["Bandeja", "Contactos", "Difusiones"]) await expect(trabajo.getByRole("link", { name: nombre })).toBeVisible();
  await expect(menu.getByRole("separator")).toHaveCount(0);
  await expect(menu.getByRole("link", { name: /Suscripción/ })).toContainText("Plan Básico Activo");
});

test("en el celular el menú «Más» también dice el plan", async ({ app }, info) => {
  test.skip(!info.project.name.startsWith("movil"), "El menú «Más» es del celular");
  await abrir(app, "/inicio");
  await app.getByRole("button", { name: "Más" }).click();
  await expect(app.getByRole("menuitem", { name: "Plan Básico Activo" })).toBeVisible();
});
