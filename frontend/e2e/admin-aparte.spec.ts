/**
 * X4 · Entorno visual aparte del administrador. Las seis pantallas viven en su propio marco, con su propio menú
 * (también en celular) y su propio aspecto, sin nada de la app de clientes. Quien no es operador es sacado, y el menú
 * del cliente ya no muestra nada del administrador. Se revisa en celular (375 px) y en computador (1366 px).
 */
import type { Locator, Page } from "@playwright/test";
import { abrir, desplazamientoHorizontal, expect, sesionDe, test } from "./fixtures";

const PANTALLAS = [
  { ruta: "/admin/empresas", menu: "Empresas", titulo: "Empresas", archivo: "empresas" },
  { ruta: "/admin/consumo-ia", menu: "Consumo IA", titulo: "Consumo de IA", archivo: "consumo-ia" },
  { ruta: "/admin/ia-plataforma", menu: "IA de la plataforma", titulo: "IA de la plataforma", archivo: "ia-plataforma" },
  { ruta: "/admin/soporte", menu: "Soporte", titulo: "Soporte", archivo: "soporte" },
  { ruta: "/admin/auditoria", menu: "Auditoría", titulo: "Auditoría", archivo: "auditoria" },
  { ruta: "/admin/operadores", menu: "Operadores", titulo: "Operadores", archivo: "operadores" },
] as const;

const esCelular = (page: Page) => (page.viewportSize()?.width ?? 0) < 768;
const alto = async (l: Locator) => (await l.boundingBox())?.height ?? 0;

/** En desarrollo cada pantalla se compila la primera vez que se abre: se le da tiempo a la navegación. */
const LLEGAR = { timeout: 20_000 };

/** Lo que solo existe en la app de clientes: barra de abajo, Bandeja, Redzy, menú «Más», menú de perfil y buscador. */
async function sinNadaDeClientes(page: Page) {
  await expect(page.getByRole("navigation", { name: "Navegación principal" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Bandeja" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Contactos" })).toHaveCount(0);
  await expect(page.getByTestId("redzy-en-barra")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Más secciones y perfil" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Menú de mi perfil" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Redzy, tu asistente" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Buscar o ir a/ })).toHaveCount(0);
}

test.describe("Entorno del administrador", () => {
  test.describe("operador", () => {
    test.use({ rol: "operador" });

    for (const p of PANTALLAS) {
      test(`«${p.menu}» se abre en el marco del administrador, sin nada de la app de clientes`, async ({ app }, info) => {
        await abrir(app, p.ruta);
        await expect(app.getByRole("heading", { name: p.titulo, level: 1 })).toBeVisible();
        const marco = app.getByTestId("admin-shell");
        await expect(marco).toBeVisible();
        await expect(marco.getByText("Administración de la plataforma")).toBeVisible();
        await sinNadaDeClientes(app);
        // Aspecto propio: tema oscuro fijo, aunque la persona tenga el claro en la app de clientes.
        await expect(app.locator("html")).toHaveClass(/dark/);
        await expect(app.locator("html")).toHaveAttribute("data-entorno", "admin");
        if (esCelular(app)) {
          await expect(app.getByRole("navigation", { name: "Secciones del administrador" })).toBeHidden();
          expect(await alto(app.getByRole("button", { name: "Menú del administrador" }))).toBeGreaterThanOrEqual(44);
        } else {
          const actual = app.getByRole("navigation", { name: "Secciones del administrador" }).getByRole("link", { name: p.menu, exact: true });
          await expect(actual).toHaveAttribute("aria-current", "page");
        }
        expect(await desplazamientoHorizontal(app)).toBe(0);
        await app.screenshot({ path: `e2e/capturas/admin-aparte/${info.project.name}-${p.archivo}.png`, fullPage: true });
      });
    }

    test("en computador el menú propio trae las seis secciones y lleva a cada una", async ({ app }) => {
      test.skip(esCelular(app), "Solo computador.");
      test.setTimeout(90_000);
      await abrir(app, "/admin/empresas");
      const menu = app.getByRole("navigation", { name: "Secciones del administrador" });
      await expect(menu.getByRole("link")).toHaveCount(PANTALLAS.length);
      for (const p of PANTALLAS) {
        await menu.getByRole("link", { name: p.menu, exact: true }).click();
        await expect(app).toHaveURL(new RegExp(`${p.ruta}$`), LLEGAR);
        await expect(app.getByRole("heading", { name: p.titulo, level: 1 })).toBeVisible();
      }
    });

    test("en celular el menú propio sube desde abajo, con filas de 44 px, y lleva a cada sección", async ({ app }, info) => {
      test.skip(!esCelular(app), "Solo celular.");
      test.setTimeout(90_000);
      await abrir(app, "/admin/empresas");
      for (const p of PANTALLAS) {
        await app.getByRole("button", { name: "Menú del administrador" }).click();
        const ventana = app.getByRole("dialog", { name: "Administración de la plataforma" });
        await expect(ventana).toBeVisible();
        // Sube desde abajo: queda pegada al borde inferior.
        const altoVista = app.viewportSize()?.height ?? 0;
        await expect
          .poll(async () => {
            const caja = await ventana.boundingBox();
            return Math.abs((caja?.y ?? 0) + (caja?.height ?? 0) - altoVista);
          })
          .toBeLessThanOrEqual(2);
        await expect(ventana.getByRole("link")).toHaveCount(PANTALLAS.length);
        for (const q of PANTALLAS) expect(await alto(ventana.getByRole("link", { name: q.menu, exact: true }))).toBeGreaterThanOrEqual(44);
        for (const boton of [ventana.getByRole("button", { name: "Cerrar sesión" }), ventana.getByRole("button", { name: "Cerrar", exact: true })]) expect(await alto(boton)).toBeGreaterThanOrEqual(44);
        expect(await desplazamientoHorizontal(app)).toBe(0);
        if (p === PANTALLAS[0]) await app.screenshot({ path: `e2e/capturas/admin-aparte/${info.project.name}-menu.png` });
        await ventana.getByRole("link", { name: p.menu, exact: true }).click();
        await expect(ventana).toBeHidden();
        await expect(app).toHaveURL(new RegExp(`${p.ruta}$`), LLEGAR);
        await expect(app.getByRole("heading", { name: p.titulo, level: 1 })).toBeVisible();
      }
    });

    test("el menú del celular se cierra con su botón", async ({ app }) => {
      test.skip(!esCelular(app), "Solo celular.");
      await abrir(app, "/admin/soporte");
      await app.getByRole("button", { name: "Menú del administrador" }).click();
      const ventana = app.getByRole("dialog", { name: "Administración de la plataforma" });
      await ventana.getByRole("button", { name: "Cerrar", exact: true }).click();
      await expect(ventana).toBeHidden();
      // El foco vuelve al botón que abrió el menú.
      await expect(app.getByRole("button", { name: "Menú del administrador" })).toBeFocused();
      await expect(app).toHaveURL(/\/admin\/soporte$/);
    });

    test("dentro de la cuenta de un cliente no hay menú del administrador, y se vuelve con «Volver al administrador»", async ({ app }) => {
      await abrir(app, "/admin/empresas");
      const fila = esCelular(app) ? app.getByTestId("tarjeta-empresa").filter({ hasText: "Clínica Sonrisa" }) : app.getByRole("row").filter({ hasText: "Clínica Sonrisa" });
      await fila.getByRole("button", { name: "Entrar" }).click();
      const ventana = app.getByRole("dialog", { name: "Entrar a ver la empresa" });
      await ventana.getByLabel("Motivo").fill("Revisar el menú de la cuenta (X4)");
      await ventana.getByRole("button", { name: "Entrar" }).click();
      await expect(app).toHaveURL(/\/bandeja/, LLEGAR);
      await expect(app.getByTestId("admin-shell")).toHaveCount(0);
      // Al salir del administrador no queda nada de su aspecto pegado a la app de clientes.
      await expect(app.locator("html")).not.toHaveAttribute("data-entorno", "admin");
      await expect(app.locator("html")).not.toHaveClass(/dark/);
      for (const p of PANTALLAS.filter((x) => x.menu !== "Soporte")) await expect(app.getByRole("link", { name: p.menu, exact: true })).toHaveCount(0);
      await app.getByRole("button", { name: esCelular(app) ? "Más secciones y perfil" : "Menú de mi perfil" }).click();
      for (const p of PANTALLAS.filter((x) => x.menu !== "Soporte")) await expect(app.getByRole("menuitem", { name: p.menu, exact: true })).toHaveCount(0);
      const volver = app.getByRole("menuitem", { name: "Volver al administrador" });
      expect(await alto(volver)).toBeGreaterThanOrEqual(44);
      await volver.click();
      await expect(app).toHaveURL(/\/admin\/empresas$/);
      await expect(app.getByTestId("admin-shell")).toBeVisible();
    });
  });

  for (const rol of ["gerente", "propietario", "otraEmpresa"] as const) {
    test.describe(`cliente (${rol})`, () => {
      test.use({ rol });

      test("quien escribe una dirección del administrador es sacado a su Bandeja sin ver la pantalla ni pedirle nada al servidor", async ({ app }) => {
        // Cinco direcciones, cada una con su carga completa y su salida.
        test.setTimeout(120_000);
        const pedidas: string[] = [];
        app.on("request", (r) => {
          if (new URL(r.url()).pathname.startsWith("/api/admin")) pedidas.push(r.url());
        });
        for (const p of PANTALLAS) {
          await app.goto(p.ruta);
          await expect(app).toHaveURL(/\/bandeja/, LLEGAR);
          await expect(app.getByTestId("admin-shell")).toHaveCount(0);
          await expect(app.getByRole("heading", { name: p.titulo, level: 1 })).toHaveCount(0);
        }
        expect(pedidas).toEqual([]);
      });
    });
  }

  test.describe("menú del cliente", () => {
    test.use({ rol: "propietario" });
    const DEL_ADMIN = ["Empresas", "Consumo IA", "IA de la plataforma", "Auditoría", "Operadores", "Volver al administrador"];

    test("ni la barra lateral, ni «Más», ni el menú de perfil muestran nada del administrador", async ({ app }) => {
      await abrir(app, "/inicio");
      for (const nombre of DEL_ADMIN) await expect(app.getByRole("link", { name: nombre, exact: true })).toHaveCount(0);
      await app.getByRole("button", { name: esCelular(app) ? "Más secciones y perfil" : "Menú de mi perfil" }).click();
      await expect(app.getByRole("menuitem", { name: "Cerrar sesión" })).toBeVisible();
      for (const nombre of DEL_ADMIN) await expect(app.getByRole("menuitem", { name: nombre, exact: true })).toHaveCount(0);
    });

    test("el buscador (Ctrl+K) no ofrece secciones del administrador", async ({ app }) => {
      test.skip(esCelular(app), "El buscador con teclado es del computador.");
      await abrir(app, "/inicio");
      await app.keyboard.press("Control+k");
      const buscador = app.getByRole("dialog", { name: "Buscar" });
      await expect(buscador).toBeVisible();
      await expect(buscador.getByRole("option", { name: "Bandeja" })).toBeVisible();
      for (const nombre of DEL_ADMIN) await expect(buscador.getByRole("option", { name: nombre, exact: true })).toHaveCount(0);
    });
  });

  test.describe("sin sesión", () => {
    test.use({ storageState: { cookies: [], origins: [] } });

    test("una dirección del administrador lleva al ingreso y guarda a dónde volver", async ({ page }) => {
      await page.goto("/admin/auditoria");
      await expect(page).toHaveURL(/\/login\?next=%2Fadmin%2Fauditoria$/, LLEGAR);
      await expect(page.getByTestId("admin-shell")).toHaveCount(0);
    });
  });
});

/**
 * El operador que entra por la dirección de clientes y tiene además una cuenta propia (como un cliente más) no se queda
 * encerrado en el administrador: su menú le deja ir a su cuenta. El sembrado no trae ese caso: se le suma una cuenta propia
 * a la sesión que recibe la web.
 */
test.describe("«Ir a mi cuenta» en el menú del administrador", () => {
  test.use({ rol: "operador" });

  const abrirMenu = async (app: Page) => app.getByRole("button", { name: esCelular(app) ? "Menú del administrador" : "Mi sesión de operador" }).click();
  // En computador es una fila del menú desplegable; en celular, un botón de la ventana que sube desde abajo.
  const fila = (app: Page, nombre: string) => app.getByRole(esCelular(app) ? "button" : "menuitem", { name: nombre, exact: true });

  test("no se ofrece a quien no tiene cuenta propia", async ({ app }) => {
    await abrir(app, "/admin/soporte");
    await abrirMenu(app);
    await expect(fila(app, "Cerrar sesión")).toBeVisible();
    await expect(fila(app, "Ir a mi cuenta")).toHaveCount(0);
  });

  test("se ofrece a quien tiene una cuenta propia y lo lleva a su Bandeja", async ({ app }) => {
    const sesion = JSON.parse(sesionDe("operador")) as { user: { accounts: { id: string; porOperador?: boolean }[] } };
    const [primera, ...resto] = sesion.user.accounts;
    expect(primera, "el sembrado deja al operador ver al menos una cuenta").toBeTruthy();
    // Como «propia» se le presta la cuenta del gerente. Las peticiones de la app de clientes van con la sesión del gerente:
    // con la del operador el servidor respondería «falta el motivo» y la web lo devolvería al administrador.
    const gerente = JSON.parse(sesionDe("gerente")) as { accessToken: string; user: { accounts: { id: string }[] } };
    const propia = { ...gerente.user.accounts[0]! };
    sesion.user.accounts = [propia, ...[primera!, ...resto].filter((a) => (a as { id: string }).id !== propia.id)];
    await app.route(
      (url) => url.pathname.startsWith("/api/") && !/^\/api\/(admin|admin-auth|auth)\//.test(url.pathname),
      async (route) => route.continue({ headers: { ...(await route.request().allHeaders()), authorization: `Bearer ${gerente.accessToken}` } }),
    );
    await app.route("**/api/auth/refresh", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(sesion) }));
    await abrir(app, "/admin/soporte");
    await abrirMenu(app);
    const ir = fila(app, "Ir a mi cuenta");
    await expect(ir).toBeVisible();
    expect(await alto(ir)).toBeGreaterThanOrEqual(44);
    await ir.click();
    await expect(app).toHaveURL(/\/bandeja/, LLEGAR);
    await expect(app.getByTestId("admin-shell")).toHaveCount(0);
  });
});
