import type { APIResponse, Page } from "@playwright/test";
import { test } from "./fixtures";

/**
 * El servidor admite 20 preguntas escritas por minuto (`/api/redzy/pedir`) y todas las pruebas preguntan desde el mismo equipo:
 * con 429 se espera lo que él pide y se reintenta una vez. Lo esperado se le suma al tiempo de la prueba.
 */
export async function sinElLimite<R extends APIResponse>(pedir: () => Promise<R>): Promise<R> {
  const res = await pedir();
  if (res.status() !== 429) return res;
  const ms = (Number(res.headers()["retry-after"] ?? 60) + 1) * 1000;
  test.info().setTimeout(test.info().timeout + ms);
  await new Promise((ok) => setTimeout(ok, ms));
  return pedir();
}

/** Lo mismo para las preguntas que salen de la pantalla. */
export async function aguantarElLimite(page: Page) {
  await page.route("**/api/redzy/pedir", async (route) => route.fulfill({ response: await sinElLimite(() => route.fetch()) }));
}

/** La respuesta a lo próximo que se pregunte, aunque haya tenido que esperar el límite. */
export const llegada = (page: Page, camino: "pedir" | "consultar" = "pedir") =>
  page.waitForResponse((r) => r.url().endsWith(`/api/redzy/${camino}`), { timeout: 150_000 });
