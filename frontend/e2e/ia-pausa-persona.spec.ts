import { abrir, desplazamientoHorizontal, expect, test } from "./fixtures";

test.describe("Cuando responde una persona", () => {
  test.use({ rol: "propietario" });

  test("viene encendido, se apaga, se guarda y dice qué pasará", async ({ app }, info) => {
    await abrir(app, "/agente-ia");
    await app.getByTestId("agente-fila").first().click();
    const tarjeta = app.getByTestId("cuando-responde-una-persona");
    const interruptor = tarjeta.getByRole("switch", { name: "Pausarse cuando responde una persona" });
    const guardar = app.getByRole("button", { name: "Guardar cambios" });
    await expect(guardar).toBeVisible();
    // Una corrida cortada pudo dejarlo apagado.
    if (!(await interruptor.isChecked())) {
      await interruptor.click();
      await guardar.click();
      await expect(guardar).toBeDisabled();
    }
    await expect(tarjeta).toContainText("deja de responder en ese chat");

    await interruptor.click();
    await expect(tarjeta).toContainText("sigue respondiendo");
    await guardar.click();
    await expect(guardar).toBeDisabled();
    await app.reload();
    await expect(interruptor).not.toBeChecked();
    expect(await desplazamientoHorizontal(app)).toBe(0);
    await app.screenshot({ path: `e2e/capturas/ia-pausa-persona/${info.project.name}.png`, fullPage: true });
    // Se deja como estaba.
    await interruptor.click();
    await guardar.click();
    await expect(guardar).toBeDisabled();
  });
});
