import { expect, type Page } from "@playwright/test";

/** Elige una plantilla del paso 1: la busca por categoría y tipo, como lo haría una persona. */
export async function elegirPlantilla(page: Page, plantilla: string) {
  const nombre = new RegExp(plantilla.replaceAll("_", "[ _]"), "i");
  const tarjeta = page.getByRole("button", { name: nombre }).first();
  const categorias = page.getByRole("group", { name: "Categoría" });
  const tipos = page.getByRole("group", { name: "Tipo" });
  await expect(page.getByRole("button", { name: /Crear plantilla nueva/ }).or(tarjeta).first()).toBeVisible();
  for (const categoria of [/^Marketing/, /^Utilidad/]) {
    if (await tarjeta.isVisible()) break;
    await categorias.getByRole("button", { name: categoria }).click();
    for (const tipo of await tipos.getByRole("button").all()) {
      if (await tarjeta.isVisible()) break;
      await tipo.click();
    }
  }
  await tarjeta.click();
}

/** En el último paso hay que elegir «Programar» para que aparezcan la fecha y la hora. */
export async function elegirProgramar(page: Page) {
  await page.getByRole("group", { name: "Cuándo sale" }).getByRole("button", { name: /^Programar/ }).click();
}
