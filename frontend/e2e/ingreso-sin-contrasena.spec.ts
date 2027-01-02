/** Como en producción: la app no pide contraseña. La API de pruebas la tiene encendida, así que aquí se simula apagada. */
import type { Page } from "@playwright/test";
import { expect, sesionDe, test } from "./fixtures";

const captura = (page: Page, nombre: string, proyecto: string) => page.screenshot({ path: `test-results/sin-clave-${nombre}-${proyecto}.png`, fullPage: true });

test.describe("en el ingreso", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("no hay contraseña ni forma de pedirla: solo código, Google y Facebook", async ({ page }, info) => {
    let pedidos: Record<string, unknown>[] = [];
    await page.route("**/api/auth/codigo", (r) => {
      if (r.request().method() !== "POST") return r.fulfill({ json: { disponible: true, clave: false } });
      pedidos = [...pedidos, r.request().postDataJSON() as Record<string, unknown>];
      return r.fulfill({ status: 202, json: { ok: true, solicitud: "llave-de-prueba-123" } });
    });
    let entrada: Record<string, unknown> = {};
    await page.route("**/api/auth/codigo/entrar", (r) => {
      entrada = r.request().postDataJSON() as Record<string, unknown>;
      return r.fulfill({ status: 400, json: { message: "Prueba: no entra" } });
    });
    await page.goto("/login");
    await expect(page.getByRole("link", { name: "Continuar con Facebook" })).toBeVisible();
    await expect(page.getByPlaceholder("Tu contraseña")).toHaveCount(0);
    await expect(page.getByRole("button", { name: /contraseña/i })).toHaveCount(0);
    await expect(page.locator("[data-solo-desarrollo]")).toHaveCount(0);
    await captura(page, "ingreso", info.project.name);
    await page.getByPlaceholder("Correo de Acceso").first().fill("alguien@negocio.test");
    await page.getByRole("button", { name: "Enviarme el código" }).click();
    await page.getByRole("button", { name: "Reenviar código" }).click();
    await expect(page.getByText("Te enviamos otro.")).toBeVisible();
    // Con la respuesta del servidor ya aplicada sigue sin haber rastro de contraseña, y se puede cambiar de correo.
    await expect(page.getByRole("button", { name: /contraseña/i })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Usar otro correo" })).toBeVisible();
    // El reenvío lleva la llave del primer pedido: así el código anterior sigue valiendo si ya no se puede enviar otro.
    expect(pedidos[1]).toMatchObject({ solicitud: "llave-de-prueba-123" });
    await page.getByLabel("Código de 6 números").fill("123456");
    await page.getByRole("button", { name: "Ingresar" }).click();
    await expect(page.getByText("Prueba: no entra")).toBeVisible();
    expect(entrada).toMatchObject({ solicitud: "llave-de-prueba-123", codigo: "123456" });
    await captura(page, "codigo", info.project.name);
    // Volver a empezar con el mismo correo lleva la misma llave: el código ya recibido no se pierde.
    await page.getByRole("button", { name: "Usar otro correo" }).click();
    await page.getByRole("button", { name: "Enviarme el código" }).click();
    await expect(page.getByLabel("Código de 6 números")).toBeVisible();
    expect(pedidos.at(-1)).toMatchObject({ solicitud: "llave-de-prueba-123" });
  });
});

test.describe("con sesión", () => {
  test.use({ rol: "propietario" });

  test("el Perfil no ofrece contraseña", async ({ app: page }, info) => {
    // La sesión de la corrida, con la contraseña apagada como en producción.
    const sesion = JSON.parse(sesionDe("propietario")) as { user: { usaClave?: boolean } };
    sesion.user.usaClave = false;
    await page.route("**/api/auth/refresh", (r) => r.fulfill({ json: sesion }));
    await page.route("**/api/auth/me", (r) => r.fulfill({ json: sesion.user }));
    await page.goto("/perfil");
    await expect(page.getByText("No hay contraseña.")).toBeVisible();
    await expect(page.getByRole("button", { name: /contraseña/i })).toHaveCount(0);
    await captura(page, "perfil", info.project.name);
  });
});
