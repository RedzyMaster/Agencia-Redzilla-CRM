/** Los correos que la API de pruebas deja en `backend/data/mail` (o en `E2E_MAIL_DIR`). */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { expect } from "@playwright/test";

const CARPETA = process.env.E2E_MAIL_DIR ?? join(__dirname, "../../backend/data/mail");

/** Texto de un `.eml` con sus partes ya decodificadas. */
export function leerCorreo(ruta: string): string {
  const crudo = readFileSync(ruta, "utf8");
  const enBase64 = [...crudo.matchAll(/Content-Transfer-Encoding: base64\r?\n(?:[^\r\n]+\r?\n)*\r?\n([A-Za-z0-9+/=\r\n]+)/gi)].map((m) => Buffer.from(m[1]!, "base64").toString("utf8"));
  const enQp = Buffer.from(crudo.replace(/=\r?\n/g, "").replace(/=([0-9A-F]{2})/g, (_, h: string) => String.fromCharCode(parseInt(h, 16))), "latin1").toString("utf8");
  return [crudo, enQp, ...enBase64].join("\n");
}

/** El código del correo más reciente para esa dirección, enviado a partir de `desde`. */
export async function codigoDelCorreo(destino: string, desde: number): Promise<string> {
  let hallado = "";
  await expect
    .poll(
      () => {
        let archivos: string[] = [];
        try {
          archivos = readdirSync(CARPETA).map((n) => join(CARPETA, n));
        } catch {
          return "";
        }
        for (const archivo of archivos.filter((a) => statSync(a).mtimeMs >= desde - 1000).sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)) {
          const texto = leerCorreo(archivo);
          const codigo = texto.includes(destino) ? /Tu código: (\d{6})/.exec(texto) : null;
          if (codigo) return (hallado = codigo[1]!);
        }
        return "";
      },
      { timeout: 15_000, message: "No llegó el correo con el código" },
    )
    .not.toBe("");
  return hallado;
}
