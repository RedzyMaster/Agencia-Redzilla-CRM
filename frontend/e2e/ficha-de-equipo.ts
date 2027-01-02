import type { Page } from "@playwright/test";
import { abrir } from "./fixtures";

/** Ajustes → Equipo, en la lista de miembros. */
export async function abrirEquipo(page: Page) {
  await abrir(page, "/ajustes");
  await page.getByRole("main").getByRole("button", { name: "Equipo", exact: true }).click();
}

/** La ficha de una persona: ahí están su rol y sus permisos. */
export async function abrirFicha(page: Page, nombre: RegExp) {
  await page.getByRole("main").getByRole("button", { name: new RegExp(`Ver la ficha de ${nombre.source}`) }).click();
  await page.getByRole("heading", { name: "Acceso", exact: true }).waitFor();
}
