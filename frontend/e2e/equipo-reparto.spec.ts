/** Ajustes → Equipo → Reparto: elegir la forma, los límites y guardar. No guarda en la demo: el guardado se intercepta. */
import { expect, test } from "./fixtures";

test.use({ rol: "propietario" });

test("se elige la forma, un horario y se guarda", async ({ app }) => {
  const guardadas: Record<string, unknown>[] = [];
  await app.route(/\/api\/routing\/rules$/, (ruta) => {
    if (ruta.request().method() !== "PUT") return ruta.fallback();
    const cuerpo = ruta.request().postDataJSON() as Record<string, unknown>;
    guardadas.push(cuerpo);
    return ruta.fulfill({ json: cuerpo });
  });
  await app.goto("/ajustes?tab=equipo");
  const main = app.getByRole("main");
  await main.getByRole("button", { name: "Reparto", exact: true }).click();
  const formas = main.getByRole("group", { name: "Formas de reparto" });
  await expect(formas.getByRole("button", { name: /Al que menos tiene/ })).toHaveAttribute("aria-pressed", "true");
  await expect(main.getByRole("button", { name: "Guardar reparto" })).toBeDisabled();

  await formas.getByRole("button", { name: /A mano/ }).click();
  await expect(main.getByText("Sin asignar · alguien lo toma desde la Bandeja")).toBeVisible();
  await formas.getByRole("button", { name: /Por turnos/ }).click();
  await main.getByLabel("Horario del equipo").selectOption("elegir");
  for (const dia of ["Lun", "Mar", "Mié", "Jue", "Vie"]) await main.getByRole("button", { name: dia, exact: true }).click();
  await expect(main.getByRole("alert")).toContainText("Elige al menos un día");
  await expect(main.getByRole("button", { name: "Guardar reparto" })).toBeDisabled();
  await main.getByRole("button", { name: "Lun", exact: true }).click();
  await main.getByLabel("Máximo de chats por persona").selectOption("20");
  const recibe = main.getByRole("switch", { name: "Camilo Rojas recibe chats" });
  await recibe.click();
  await expect(recibe).not.toBeChecked();
  await main.getByRole("switch", { name: "Solo a quien esté conectado" }).click();
  await main.getByRole("switch", { name: "Repartir los chats nuevos que Redzy no contesta" }).click();
  await main.getByLabel("Se desconecta o está ocupado").selectOption("pasa");
  await main.getByLabel("El cliente vuelve a escribir").selectOption("repartir");
  await main.getByRole("button", { name: "Guardar reparto" }).click();
  await expect.poll(() => guardadas.at(-1)).toMatchObject({ modo: "turnos", tope: 20, horario: { dias: [1], desde: "08:00", hasta: "18:00" }, soloConectados: false, repartirNuevos: true, alDesconectarse: "pasa", alVolver: "repartir" });
  expect((guardadas.at(-1)!.noReciben as string[]).length).toBe(1);
  await expect(app.getByText("Reparto guardado")).toBeVisible();
  expect(await app.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);

  await main.getByRole("button", { name: "Ver historial de asignaciones" }).click();
  await expect(app.getByRole("dialog", { name: "Historial de asignaciones" })).toBeVisible();
});
