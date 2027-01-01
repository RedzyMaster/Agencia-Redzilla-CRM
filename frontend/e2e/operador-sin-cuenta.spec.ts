/**
 * X1 · Operador sin cuenta propia. El equipo de la plataforma que no es miembro de ninguna cuenta entra directo al
 * administrador: no queda con la cuenta de un cliente como activa, no pasa por la Bandeja y no recibe errores ni rebotes.
 * Quien sí tiene cuenta propia sigue entrando a su Bandeja. Se prueba en celular (375 px) y en computador (1366 px).
 */
import { expect, test } from "@playwright/test";
import { desplazamientoHorizontal } from "./fixtures";
import { destinoDeEntrada } from "../src/features/auth/google";
import { useSession } from "../src/features/auth/store/session.store";
import type { SessionAccount, SessionUser } from "../src/features/auth/types";

const CLAVE = process.env.E2E_PASSWORD ?? "Redzy2026!";

const cuenta = (id: string, porOperador = false): SessionAccount => ({
  id,
  name: `Cuenta ${id}`,
  slug: id,
  role: "OWNER",
  status: "ACTIVE",
  saleLabel: "Venta",
  plan: "BASICO",
  planVenceEl: null,
  planPeriodo: "MENSUAL",
  phone: null,
  currency: "COP",
  branding: null,
  agency: { id: "ag", name: "Agencia", branding: null },
  ...(porOperador ? { porOperador: true } : {}),
});

const usuario = (extra: Partial<SessionUser>): SessionUser => ({
  id: "u1",
  email: "op@redzy.app",
  name: "Operador",
  avatarUrl: null,
  isPlatformAdmin: true,
  bienvenidaVista: true,
  tienePassword: true,
  conGoogle: false,
  accounts: [],
  agencies: [],
  ...extra,
});

test.describe("reglas de entrada del operador (sin navegador)", () => {
  test("sin cuenta propia va al administrador aunque vea cuentas ajenas", () => {
    const u = usuario({ accounts: [cuenta("ajena1", true), cuenta("ajena2", true)] });
    expect(destinoDeEntrada(u)).toBe("/admin/empresas");
  });

  test("con cuenta propia va a la Bandeja", () => {
    const u = usuario({ accounts: [cuenta("ajena1", true), cuenta("propia")] });
    expect(destinoDeEntrada(u)).toBe("/bandeja");
  });

  test("un cliente normal sigue a la Bandeja y quien no tiene nada no tiene destino", () => {
    expect(destinoDeEntrada(usuario({ isPlatformAdmin: false, accounts: [cuenta("a")] }))).toBe("/bandeja");
    expect(destinoDeEntrada(usuario({ isPlatformAdmin: false }))).toBeNull();
  });

  test("la cuenta activa nunca es una ajena por defecto", () => {
    useSession.setState({ activeAccountId: null, user: null });
    useSession.getState().setSession("t", usuario({ accounts: [cuenta("ajena1", true), cuenta("ajena2", true)] }));
    expect(useSession.getState().activeAccountId).toBeNull();

    useSession.setState({ activeAccountId: null, user: null });
    useSession.getState().setSession("t", usuario({ accounts: [cuenta("ajena1", true), cuenta("propia")] }));
    expect(useSession.getState().activeAccountId).toBe("propia");
  });

  test("una cuenta ajena elegida con «Entrar» se conserva al renovar la sesión", () => {
    useSession.setState({ activeAccountId: "ajena1", user: null });
    useSession.getState().setSession("t", usuario({ accounts: [cuenta("ajena1", true), cuenta("propia")] }));
    expect(useSession.getState().activeAccountId).toBe("ajena1");
  });

  test("una cuenta guardada de otra visita solo se respeta si es propia", () => {
    const g = globalThis as unknown as { window?: unknown };
    const antes = g.window;
    try {
      g.window = { localStorage: { getItem: () => "ajena1" } };
      useSession.setState({ activeAccountId: null, user: null });
      useSession.getState().setSession("t", usuario({ accounts: [cuenta("ajena1", true), cuenta("ajena2", true)] }));
      expect(useSession.getState().activeAccountId).toBeNull();

      g.window = { localStorage: { getItem: () => "propia2" } };
      useSession.setState({ activeAccountId: null, user: null });
      useSession.getState().setSession("t", usuario({ accounts: [cuenta("propia1"), cuenta("propia2")] }));
      expect(useSession.getState().activeAccountId).toBe("propia2");
    } finally {
      g.window = antes;
    }
  });

  test("al cerrar sesión no queda cuenta activa para la siguiente persona", () => {
    useSession.setState({ activeAccountId: null, user: null });
    useSession.setState({ activeAccountId: "ajena1" });
    useSession.getState().clear();
    expect(useSession.getState().activeAccountId).toBeNull();
    useSession.getState().setSession("t", usuario({ id: "u2", accounts: [cuenta("ajena1", true), cuenta("ajena2", true)] }));
    expect(useSession.getState().activeAccountId).toBeNull();
  });
});

async function ingresar(page: import("@playwright/test").Page, correo: string) {
  await page.goto("/login");
  await page.getByRole("button", { name: "Entrar con contraseña" }).click();
  await page.locator("input[name=email]").fill(correo);
  await page.getByPlaceholder("Tu contraseña").first().fill(CLAVE);
  await page.getByRole("button", { name: "Ingresar" }).click();
}

test.describe("ingreso real por la pantalla", () => {
  test("el operador sin cuenta propia aterriza en el administrador, sin errores ni rebotes", async ({ page }, info) => {
    const prohibidos: string[] = [];
    page.on("response", (r) => {
      if (r.status() === 403 && r.url().includes("/api/")) prohibidos.push(r.url());
    });
    const rutas: string[] = [];
    page.on("framenavigated", (f) => {
      if (f === page.mainFrame()) rutas.push(new URL(f.url()).pathname);
    });
    await ingresar(page, "operador@redzy.app");
    await expect(page).toHaveURL(/\/admin\/empresas$/, { timeout: 15_000 });
    await expect(page.getByRole("heading", { name: "Empresas", level: 1 })).toBeVisible();
    await page.waitForLoadState("networkidle").catch(() => undefined);
    await page.waitForTimeout(1500);
    expect(prohibidos).toEqual([]);
    expect(rutas.some((r) => r.startsWith("/bandeja"))).toBe(false);
    await expect(page).toHaveURL(/\/admin\/empresas$/);
    expect(await desplazamientoHorizontal(page)).toBe(0);
    await page.screenshot({ path: `e2e/capturas/x1/${info.project.name}-operador.png` });
  });

  test("quien tiene cuenta propia sigue entrando a su Bandeja", async ({ page }) => {
    await ingresar(page, "gerente@redzilla.co");
    await expect(page).toHaveURL(/\/(bandeja|inicio)/, { timeout: 15_000 });
  });
});
