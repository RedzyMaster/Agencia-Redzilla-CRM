/** Rol «Personalizado»: se ajusta en Ajustes → Equipo → Permisos y cambia lo que la persona ve. Al final la deja como estaba. */
import { abrir, expect, sesionDe, test } from "./fixtures";

test.use({ rol: "propietario" });

const sinDesborde = () => document.documentElement.scrollWidth - document.documentElement.clientWidth;

test("se personaliza a un asesor, se ve como él y se le devuelve el rol", async ({ app }, info) => {
  test.setTimeout(90_000);
  await app.goto("/ajustes?tab=equipo");
  const main = app.getByRole("main");
  await main.getByRole("button", { name: "Permisos", exact: true }).click();
  await main.getByRole("group", { name: "Roles" }).getByRole("button", { name: /Personalizado/ }).click();
  const persona = main.getByLabel("Persona", { exact: true });
  const id = await persona.locator("option", { hasText: "Camilo Rojas" }).getAttribute("value");
  await persona.selectOption(id!);

  try {
    await main.getByRole("group", { name: "Qué chats y contactos ve" }).getByRole("button", { name: "Los de sus equipos" }).click();
    await main.getByRole("switch", { name: "Ver auditoría" }).click();
    await expect(main.getByText("Puede 5 de 10 cosas")).toBeVisible();
    await main.getByRole("button", { name: "Guardar permisos" }).click();
    await expect(main.getByRole("button", { name: "Guardar permisos" })).toBeDisabled();
    await expect(persona.locator("option:checked")).toHaveText("Camilo Rojas · Personalizado");
    expect(await app.evaluate(sinDesborde)).toBeLessThanOrEqual(1);
    await app.screenshot({ path: info.outputPath("permisos.png"), fullPage: true });

    await main.getByRole("button", { name: "Miembros", exact: true }).click();
    await main.getByRole("button", { name: "Ver la ficha de Camilo Rojas" }).click();
    await expect(main.getByLabel("Rol de Camilo Rojas")).toHaveValue("CUSTOM");
    await app.screenshot({ path: info.outputPath("ficha.png"), fullPage: true });

    // Invitar: la quinta opción abre los mismos interruptores. No se envía nada.
    await main.getByRole("button", { name: "Miembros", exact: true }).click();
    await main.getByRole("button", { name: "Invitar miembro" }).click();
    const dialogo = app.getByRole("dialog", { name: "Invitar miembros" });
    await dialogo.getByText("Personalizado", { exact: true }).click();
    await expect(dialogo.getByRole("switch", { name: "Responder clientes" })).toBeChecked();
    await app.screenshot({ path: info.outputPath("invitar.png") });
    await dialogo.getByRole("button", { name: "Cancelar" }).click();
  } finally {
    await app.goto("/ajustes?tab=equipo");
    await app.getByRole("main").getByRole("button", { name: "Ver la ficha de Camilo Rojas" }).click();
    const rol = app.getByRole("main").getByLabel("Rol de Camilo Rojas");
    await rol.selectOption("ADVISOR");
    await expect(rol).toHaveValue("ADVISOR");
  }
});

test("la persona personalizada ve solo lo que sus permisos le dejan", async ({ app, browser }, info) => {
  test.setTimeout(90_000);
  // La sesión del asesor ya está iniciada: se le añaden los permisos propios a lo que responde el servidor, sin tocar la demostración.
  const sesion = JSON.parse(sesionDe("asesor")) as { user: { accounts: { permisos?: unknown }[] } };
  for (const c of sesion.user.accounts) c.permisos = { acciones: ["auditoria", "etiquetas"], ve: "suyos" };
  const contexto = await browser.newContext({ viewport: app.viewportSize()! });
  try {
    const pagina = await contexto.newPage();
    await pagina.route("**/api/auth/refresh", (r) => r.fulfill({ json: sesion }));
    await abrir(pagina, "/ajustes");
    const pestanas = pagina.getByRole("main").getByRole("group", { name: "Secciones de Ajustes" }).getByRole("button");
    await expect(pestanas).toHaveText(["Etiquetas", "Auditoría"]);
    await abrir(pagina, "/bandeja");
    await pagina.getByRole("main").getByRole("link", { name: /\S/ }).first().click();
    await expect(pagina.getByText("Tu rol no deja responder al cliente")).toBeVisible();
    await pagina.screenshot({ path: info.outputPath("solo-notas.png") });
  } finally {
    await contexto.close();
  }
});
