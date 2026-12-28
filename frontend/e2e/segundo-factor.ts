/**
 * X7 · Ayudas de las pruebas para el segundo factor. Antes de cada ingreso se reinicia con el comando de rescate
 * (contra la base que diga `backend/.env`), así ninguna prueba depende de otra ni espera a que cambie el código.
 */
import { execFileSync } from "node:child_process";
import { createHmac } from "node:crypto";
import { resolve } from "node:path";
import { expect, request, type APIRequestContext } from "@playwright/test";
import { USUARIOS } from "./usuarios";

const CLAVE = process.env.E2E_PASSWORD ?? "Redzy2026!";

export function reiniciarSegundoFactor(correo: string = USUARIOS.operador) {
  const backend = resolve(process.cwd(), "../backend");
  execFileSync(process.execPath, [resolve(backend, "node_modules/tsx/dist/cli.mjs"), "prisma/reiniciar-segundo-factor.ts", correo, "--confirmar"], { cwd: backend, stdio: "pipe" });
}

/** El código de 6 cifras que mostraría la aplicación (RFC 6238). */
export function codigoDeLaAplicacion(secreto: string, ahora = Date.now()): string {
  const letras = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const bits = [...secreto.replace(/\s/g, "")].map((c) => letras.indexOf(c).toString(2).padStart(5, "0")).join("");
  const llave = Buffer.from((bits.match(/.{8}/g) ?? []).map((b) => parseInt(b, 2)));
  const contador = Buffer.alloc(8);
  contador.writeBigUInt64BE(BigInt(Math.floor(ahora / 30_000)));
  const mac = createHmac("sha1", llave).update(contador).digest();
  const desde = mac[mac.length - 1] & 0x0f;
  return String((mac.readUInt32BE(desde) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}

/**
 * X6 · Peticiones que llegan por la dirección del administrador (admin.localhost). Van a la web con ese nombre, como las manda el
 * navegador; así valen igual con el interruptor apagado o encendido (encendido, su ingreso solo existe ahí).
 */
export function porLaDireccionDelAdmin(): Promise<APIRequestContext> {
  const base = process.env.E2E_BASE_URL ?? "http://localhost:3000";
  return request.newContext({ baseURL: base, extraHTTPHeaders: { host: `admin.localhost:${new URL(base).port}` } });
}

/** Ingreso completo del operador por la API: deja la cookie en `api` y devuelve la sesión. `api` llega por la dirección del administrador. */
export async function ingresarOperador(api: APIRequestContext, correo: string = USUARIOS.operador) {
  reiniciarSegundoFactor(correo);
  const inicio = await api.post("/api/admin-auth/login", { data: { email: correo, password: CLAVE } });
  expect(inicio.status()).toBe(200);
  const { desafio, secreto } = (await inicio.json()) as { desafio: string; secreto: string };
  const res = await api.post("/api/admin-auth/activar", { data: { desafio, codigo: codigoDeLaAplicacion(secreto) } });
  expect(res.status()).toBe(200);
  return (await res.json()) as { accessToken: string; codigosDeRecuperacion: string[] };
}
