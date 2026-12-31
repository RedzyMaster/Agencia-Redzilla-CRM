/** Elegir la foto: se reduce en el equipo y lo que se envía es un JPEG pequeño. No cambia la foto de la demo. */
import { expect, test } from "./fixtures";

test.use({ rol: "propietario" });

// Un PNG de 1×1.
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==", "base64");

test("en Perfil se elige una foto y se envía reducida", async ({ app }) => {
  const enviadas: { photo: string | null }[] = [];
  await app.route(/\/api\/perfil\/foto$/, (ruta) => {
    const cuerpo = ruta.request().postDataJSON() as { photo: string | null };
    enviadas.push(cuerpo);
    return ruta.fulfill({ json: { avatarUrl: cuerpo.photo } });
  });
  await app.goto("/perfil");
  await app.getByLabel("Tu foto").setInputFiles({ name: "yo.png", mimeType: "image/png", buffer: PNG });
  await expect(app.getByRole("button", { name: "Quitar" })).toBeVisible();
  expect(enviadas[0]!.photo).toMatch(/^data:image\/jpeg;base64,\/9j\//);
  expect(enviadas[0]!.photo!.length).toBeLessThan(60_000);
  await app.getByRole("button", { name: "Quitar" }).click();
  await expect.poll(() => enviadas.at(-1)).toEqual({ photo: null });
});

test("al aceptar la invitación se puede poner foto y viaja con los datos", async ({ app }) => {
  let enviado: Record<string, unknown> = {};
  await app.route(/\/api\/auth\/invitations\/preview$/, (ruta) => ruta.fulfill({ json: { pideTerminos: false } }));
  await app.route(/\/api\/auth\/invitations\/accept$/, (ruta) => {
    enviado = ruta.request().postDataJSON() as Record<string, unknown>;
    return ruta.fulfill({ status: 400, json: { message: "Prueba: no se crea nada" } });
  });
  await app.goto("/invitacion/enlace-de-prueba-123");
  await app.getByLabel("Tu foto").setInputFiles({ name: "yo.png", mimeType: "image/png", buffer: PNG });
  await app.getByLabel("Tu nombre").fill("Persona Nueva");
  await app.getByLabel("Contraseña").fill("Redzy2026!nueva");
  await app.getByRole("button", { name: "Crear mi cuenta" }).click();
  await expect(app.getByText("Prueba: no se crea nada")).toBeVisible();
  expect(enviado.photo).toMatch(/^data:image\/jpeg;base64,/);
  expect(await app.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
});
