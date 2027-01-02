/** Ajustes → Equipo → Equipos, sus filtros en bandeja y contactos y sus reglas de reparto. El equipo que crea, lo borra. */
import { expect, test } from "./fixtures";

test.use({ rol: "propietario" });

const sinDesborde = () => document.documentElement.scrollWidth - document.documentElement.clientWidth;

test("se crea un equipo, se filtra por él, tiene su reparto y se borra", async ({ app }, info) => {
  test.setTimeout(60_000);
  const nombre = `Cobros ${info.project.name} ${Date.now() % 100000}`;
  await app.goto("/ajustes?tab=equipo");
  const main = app.getByRole("main");
  await main.getByRole("button", { name: "Equipos", exact: true }).click();
  await main.getByRole("button", { name: "Crear equipo" }).click();
  const dialogo = app.getByRole("dialog", { name: "Crear equipo" });
  await expect(dialogo.getByRole("button", { name: "Siguiente" })).toBeDisabled();
  await dialogo.getByLabel("Nombre del equipo").fill(nombre);
  await dialogo.getByLabel("Para qué es el equipo").fill("Pagos y facturas");
  await dialogo.getByRole("button", { name: "Azul" }).click();
  await dialogo.getByLabel("Imagen del equipo").setInputFiles({ name: "logo.png", mimeType: "image/png", buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64") });
  await expect(dialogo.getByRole("button", { name: "Quitar" })).toBeVisible();
  await dialogo.getByRole("button", { name: "Siguiente" }).click();
  await dialogo.getByRole("group", { name: "Usuarios del equipo" }).getByRole("button", { name: /Camilo Rojas/ }).click();
  await dialogo.getByRole("button", { name: "Siguiente" }).click();
  await dialogo.getByRole("button", { name: "Guardar" }).click();

  try {
    await expect(main.getByRole("heading", { name: nombre })).toBeVisible();
    await expect(main.getByRole("list", { name: `Usuarios de ${nombre}` })).toContainText("Camilo Rojas");
    await expect(main.getByText("sin responder")).toBeVisible();
    expect(await app.evaluate(sinDesborde)).toBeLessThanOrEqual(1);
    await app.screenshot({ path: info.outputPath("equipos.png"), fullPage: true });

    // La imagen se ve en la lista y en la ficha, y editar sin tocarla la conserva.
    const conImagen = main.locator('span[style*="data:image/jpeg"]');
    await expect(conImagen).toHaveCount(2);
    await main.getByRole("button", { name: "Editar" }).click();
    const guardado = app.waitForResponse((r) => /\/api\/teams\/[^/]+$/.test(r.url()) && r.request().method() === "PATCH");
    await app.getByRole("dialog").getByRole("button", { name: "Guardar" }).click();
    expect((await guardado).ok()).toBe(true);
    await app.reload();
    await main.getByRole("button", { name: "Equipos", exact: true }).click();
    await main.getByRole("list", { name: "Equipos" }).getByRole("button", { name: nombre }).click();
    await expect(conImagen).toHaveCount(2);

    await main.getByRole("button", { name: "Cambiar", exact: true }).click();
    await expect(main.getByRole("group", { name: "De quién es el reparto" }).getByRole("button", { name: nombre })).toHaveAttribute("aria-pressed", "true");
    const propias = main.getByRole("switch", { name: `Reglas propias de ${nombre}` });
    await expect(propias).not.toBeChecked();
    await propias.click();
    await main.getByRole("button", { name: "Descartar" }).click();
    await expect(propias).not.toBeChecked();
    await propias.click();
    await main.getByRole("group", { name: "Formas de reparto" }).getByRole("button", { name: /Por turnos/ }).click();
    await main.getByRole("button", { name: "Guardar reparto" }).click();
    await expect(app.getByText("Reparto guardado")).toBeVisible();
    await expect(main.getByRole("button", { name: "Guardar reparto" })).toBeDisabled();
    expect(await app.evaluate(sinDesborde)).toBeLessThanOrEqual(1);
    await app.screenshot({ path: info.outputPath("reparto-equipo.png"), fullPage: true });
    // Con reglas ya guardadas, descartar solo deshace el cambio: no apaga las reglas propias.
    await main.getByRole("group", { name: "Formas de reparto" }).getByRole("button", { name: /A mano/ }).click();
    await main.getByRole("button", { name: "Descartar" }).click();
    await expect(propias).toBeChecked();
    await expect(main.getByRole("button", { name: "Guardar reparto" })).toBeDisabled();

    await main.getByRole("button", { name: "Equipos", exact: true }).click();
    await main.getByRole("list", { name: "Equipos" }).getByRole("button", { name: nombre }).click();
    await expect(main.getByText("Por turnos", { exact: true })).toBeVisible();
    // Que la dirección lleve el equipo no basta: la lista tiene que pedirse filtrada.
    const clientesFiltrados = app.waitForRequest((r) => /\/api\/contacts\?.*teamIds=/.test(r.url()));
    await main.getByRole("link", { name: "Ver sus clientes" }).click();
    await clientesFiltrados;
    await expect(app).toHaveURL(/\/contactos\?equipo=/);
    await expect(app.getByRole("main").getByRole("button", { name: /^Equipo/ })).toContainText("1");
    // Exportar con el filtro puesto manda el equipo: sin él saldrían todos los contactos.
    await app.getByRole("button", { name: "Exportar", exact: true }).first().click();
    const exportacion = app.waitForRequest((r) => r.url().includes("/contacts/export") && r.method() === "POST");
    await app.getByRole("dialog", { name: /Exportar Contactos/ }).getByRole("button", { name: "Descargar" }).click();
    expect((await exportacion).postDataJSON().teamIds).toHaveLength(1);
    await app.keyboard.press("Escape");
    await app.goBack();

    await app.getByRole("main").getByRole("button", { name: "Equipos", exact: true }).click();
    await app.getByRole("main").getByRole("list", { name: "Equipos" }).getByRole("button", { name: nombre }).click();
    const chatsFiltrados = app.waitForRequest((r) => /\/api\/conversations\?.*teamId=/.test(r.url()));
    await app.getByRole("main").getByRole("link", { name: "Ver sus chats" }).click();
    await chatsFiltrados;
    await expect(app).toHaveURL(/\/bandeja\?.*equipo=/);
    await app.screenshot({ path: info.outputPath("bandeja-equipo.png") });

    // Desde un chat del filtro se puede pasar a un equipo. No se mueve el chat de la demo: se intercepta.
    const pasados: unknown[] = [];
    await app.route(/\/api\/conversations\/[^/]+\/team$/, (ruta) => (pasados.push(ruta.request().postDataJSON()), ruta.fulfill({ json: { teamId: "x", assigneeId: null } })));
    await app.getByRole("main").getByRole("link", { name: /Jorge Ramírez/ }).first().click();
    await app.getByRole("button", { name: /^(Asignada a |Asignar$)/ }).first().click();
    await app.getByRole("menuitem", { name: nombre }).click();
    await expect.poll(() => pasados.length).toBe(1);
    await expect(app.getByText("Chat pasado al equipo")).toBeVisible();
    await app.screenshot({ path: info.outputPath("chat-equipo.png") });
  } finally {
    await app.goto("/ajustes?tab=equipo");
    const otraVez = app.getByRole("main");
    await otraVez.getByRole("button", { name: "Equipos", exact: true }).click();
    await otraVez.getByRole("list", { name: "Equipos" }).getByRole("button", { name: nombre }).click();
    await otraVez.getByRole("button", { name: "Editar" }).click();
    await app.getByRole("dialog").getByRole("button", { name: "Borrar", exact: true }).click();
    await app.getByRole("dialog").getByRole("button", { name: "Borrar equipo" }).click();
    await expect(otraVez.getByRole("button", { name: nombre })).toHaveCount(0);
  }
});
