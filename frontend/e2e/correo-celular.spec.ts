/**
 * S4 · Los correos de Redzy (recuperar contraseña y recibo del pago) se leen bien en el celular y en el computador.
 *
 * Pide a la API una recuperación de contraseña real, toma el correo que ella escribe (sin credenciales de correo los deja
 * en `backend/data/mail`, o en `E2E_MAIL_DIR`) y abre su HTML a cada ancho del proyecto (375 px y 1366 px entre ellos).
 * El recibo usa la misma plantilla; su contenido y su envío al confirmar el pago los cubren las pruebas del servidor.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { USUARIOS } from "./usuarios";

const CARPETA = process.env.E2E_MAIL_DIR ?? join(__dirname, "../../backend/data/mail");
const API = (process.env.E2E_API_URL ?? "http://localhost:4000/api").replace(/\/$/, "");

/** La parte HTML de un `.eml` (quoted-printable) ya decodificada. */
function htmlDe(ruta: string): string {
  const crudo = readFileSync(ruta, "utf8");
  const parte = crudo.split(/Content-Type: text\/html[^\r\n]*\r?\n/i)[1] ?? "";
  const cuerpo = parte.split(/\r?\n\r?\n/).slice(1).join("\n\n").split(/\r?\n--=_/)[0] ?? "";
  const bytes = Buffer.from(cuerpo.replace(/=\r?\n/g, "").replace(/=([0-9A-F]{2})/g, (_, h: string) => String.fromCharCode(parseInt(h, 16))), "latin1");
  return bytes.toString("utf8");
}

/** El correo más reciente para `destino` que se escribió después de `desde`. */
function correoNuevo(destino: string, desde: number): string | null {
  let nombres: string[] = [];
  try {
    nombres = readdirSync(CARPETA);
  } catch {
    return null;
  }
  const rutas = nombres.map((n) => join(CARPETA, n)).filter((r) => statSync(r).mtimeMs >= desde).sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs);
  return rutas.find((r) => readFileSync(r, "utf8").includes(`To: ${destino}`)) ?? null;
}

test("el correo se lee en una sola columna, sin desplazarse de lado, con el botón táctil de 44 px", async ({ page, request }) => {
  const desde = Date.now() - 2_000;
  const respuesta = await request.post(`${API}/auth/password/forgot`, { data: { email: USUARIOS.propietario } });
  expect(respuesta.ok()).toBe(true);

  let ruta: string | null = null;
  await expect.poll(() => (ruta = correoNuevo(USUARIOS.propietario, desde)), { timeout: 15_000, message: "No llegó el correo" }).not.toBeNull();

  await page.setContent(htmlDe(ruta!));
  const boton = page.getByRole("link", { name: "Crear contraseña nueva" });
  await expect(boton).toBeVisible();

  const ancho = page.viewportSize()!.width;
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  const caja = (await boton.boundingBox())!;
  expect(caja.height).toBeGreaterThanOrEqual(44);
  expect(caja.x).toBeGreaterThanOrEqual(0);
  expect(caja.x + caja.width).toBeLessThanOrEqual(ancho);
  // Nada tapa ni corta el texto: cada párrafo cabe en el ancho de la pantalla.
  const desbordados = await page.$$eval("p, span, strong", (els) => els.filter((e) => e.getBoundingClientRect().right > window.innerWidth + 0.5).length);
  expect(desbordados).toBe(0);
});
