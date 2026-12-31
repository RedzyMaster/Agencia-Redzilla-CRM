import type { Page } from "@playwright/test";
import { abrir, expect, test } from "./fixtures";

/** Debajo de cada archivo del cliente el equipo ve lo que la IA entendió, o por qué no lo pudo leer. API simulada. */
const mensaje = (n: number, extra: Record<string, unknown>) => ({
  id: `v${n}`,
  conversationId: "x",
  direction: "INBOUND",
  senderType: "CONTACT",
  senderUserId: null,
  type: "TEXT",
  body: null,
  mediaUrl: null,
  payload: null,
  templateName: null,
  status: "RECEIVED",
  error: null,
  aiModel: null,
  createdAt: new Date(Date.UTC(2026, 10, 1, 8, n)).toISOString(),
  reactions: [],
  attachment: null,
  ...extra,
});
const adjunto = (id: string, kind: string, extra: Record<string, unknown>) => ({ id, kind, mimeType: kind === "AUDIO" ? "audio/ogg" : "application/pdf", fileName: null, ...extra });

const HISTORIAL = [
  mensaje(1, { body: "Les mando unos archivos" }),
  mensaje(2, { type: "AUDIO", attachment: adjunto("a2", "AUDIO", { readText: "¿Hasta qué hora atienden?" }) }),
  mensaje(3, { type: "DOCUMENT", attachment: adjunto("a3", "DOCUMENT", { readText: "Cotización por 250.000" }) }),
  mensaje(4, { type: "VIDEO", attachment: adjunto("a4", "VIDEO", { readError: "La IA todavía no puede ver un video" }) }),
];

async function abrirChat(page: Page) {
  await abrir(page, "/bandeja?vista=todas");
  await page.route(/\/api\/conversations\/[a-z0-9]+\/messages(\?.*)?$/, async (route) => {
    if (route.request().method() !== "GET") return route.fallback();
    await route.fulfill({ json: HISTORIAL });
  });
  await page.reload();
  if (!/\/bandeja\/[a-z0-9]+/.test(page.url())) await page.locator('a[href^="/bandeja/"]').first().click();
  await expect(page.getByText("Les mando unos archivos")).toBeVisible();
}

test.describe("Lo que la IA entendió de un archivo", () => {
  test("el audio muestra su texto, el PDF se despliega y lo ilegible explica por qué", async ({ app }) => {
    await abrirChat(app);
    await expect(app.getByText("¿Hasta qué hora atienden?")).toBeVisible();
    const pdf = app.getByText("Cotización por 250.000");
    await expect(pdf).toBeHidden();
    await app.getByTestId("leido-por-la-ia").nth(1).getByText("Lo que entendió la IA").click();
    await expect(pdf).toBeVisible();
    await expect(app.getByText("La IA no lo pudo leer: La IA todavía no puede ver un video")).toBeVisible();
  });
});
