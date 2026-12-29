import type { Page } from "@playwright/test";
import { abrir, desplazamientoHorizontal, expect, sesionDe, test, tocarAsentado, type Rol } from "./fixtures";
import { aguantarElLimite, llegada, sinElLimite } from "./redzy-limite";

/**
 * D1 · Asistente Redzy. Desde cualquier pantalla se le pide una tarea en una frase; muestra lo que hará y la ejecuta tras el «sí».
 * Se corre en los seis anchos: en celular Redzy está en la barra de abajo (puesto de Resumen) y su panel sube a pantalla completa.
 */
const ancho = (page: Page) => page.viewportSize()?.width ?? 1280;
const enCelular = (page: Page) => ancho(page) < 768;
const panel = (page: Page) => page.getByRole("dialog", { name: "Redzy" });
const botonDeRedzy = (page: Page) => (enCelular(page) ? page.getByTestId("redzy-en-barra") : page.getByRole("button", { name: "Redzy, tu asistente" }));

/** Los turnos del hilo, según quién habló. */
const turnos = (page: Page, de: "persona" | "redzy") => panel(page).locator(`[data-testid="redzy-turno"][data-de="${de}"]`);

async function abrirRedzy(page: Page, ruta = "/inicio") {
  await abrir(page, ruta);
  await tocarAsentado(botonDeRedzy(page));
  await expect(panel(page)).toBeVisible();
  // El panel es un chat: sin su pestaña «Conversación» nada de lo que sigue tiene sentido.
  await expect(panel(page).getByRole("tab", { name: "Conversación" })).toBeVisible();
}

async function escribir(page: Page, frase: string) {
  await panel(page).getByRole("textbox", { name: "Tarea para Redzy" }).fill(frase);
  await panel(page).getByRole("button", { name: "Enviar a Redzy" }).click();
}
/** Pide algo y espera lo que contesta el servidor. Lo que la pantalla no llega a enviar va con `escribir`. */
async function pedir(page: Page, frase: string) {
  const contesta = llegada(page);
  await escribir(page, frase);
  await contesta;
}

test.beforeEach(async ({ app }) => aguantarElLimite(app));

const cabeceras = (rol: Rol) => {
  const sesion = JSON.parse(sesionDe(rol));
  return { authorization: `Bearer ${sesion.accessToken}`, "x-account-id": sesion.user.accounts[0].id, "content-type": "application/json" };
};

test.describe("Redzy · el botón y el panel", () => {
  test("se abre desde cualquier pantalla y se cierra", async ({ app }) => {
    for (const ruta of ["/inicio", "/contactos", "/pipeline"]) {
      await abrirRedzy(app, ruta);
      // El saludo lleva el primer nombre de quien entró.
      const nombre = (JSON.parse(sesionDe("gerente")) as { user: { name: string } }).user.name.split(" ")[0];
      await expect(panel(app).getByText(`¡Hola, ${nombre}!`)).toBeVisible();
      await expect(panel(app).getByText("Pregúntame por tu cuenta o pídeme una tarea.")).toBeVisible();
      await app.keyboard.press("Escape");
      await expect(panel(app)).toBeHidden();
    }
  });

  test("el panel cabe: sin desplazarse de lado y con todo lo táctil de al menos 44 px", async ({ app }) => {
    await abrirRedzy(app);
    // El panel sube con animación: se mide cuando ya se quedó quieto.
    await panel(app).evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).filter((a) => a.effect?.getComputedTiming().iterations !== Infinity).map((a) => a.finished.catch(() => undefined))));
    expect(await desplazamientoHorizontal(app)).toBe(0);
    const caja = (await panel(app).boundingBox())!;
    if (enCelular(app)) {
      // Pantalla completa, subiendo desde abajo.
      expect(caja.x).toBeLessThanOrEqual(1);
      expect(caja.width).toBeGreaterThanOrEqual(ancho(app) - 2);
      expect(caja.height).toBeGreaterThanOrEqual(app.viewportSize()!.height - 2);
    } else {
      expect(caja.width).toBeLessThanOrEqual(430);
    }
    for (const b of [panel(app).getByRole("button", { name: "Cerrar" }), panel(app).getByRole("button", { name: "Enviar a Redzy" })]) {
      const c = (await b.boundingBox())!;
      expect(c.width).toBeGreaterThanOrEqual(44);
      expect(c.height).toBeGreaterThanOrEqual(44);
    }
    // Lo que se escribe queda a la vista (el botón de enviar visible aunque el teclado estuviera abierto: va en el pie fijo).
    const enviar = (await panel(app).getByRole("button", { name: "Enviar a Redzy" }).boundingBox())!;
    expect(enviar.y + enviar.height).toBeLessThanOrEqual(app.viewportSize()!.height);
    // Lo que se ofrece para empezar: las preguntas sugeridas y el ejemplo de tarea.
    const sugeridas = panel(app).getByTestId("redzy-sugerida");
    const tareaDeEjemplo = panel(app).getByRole("button", { name: /Etiqueta como interesados/ });
    await expect(sugeridas.first()).toBeVisible();
    await expect(tareaDeEjemplo).toBeVisible();
    for (const opcion of [...(await sugeridas.all()), tareaDeEjemplo]) {
      const c = (await opcion.boundingBox())!;
      expect(c.height).toBeGreaterThanOrEqual(44);
      expect(c.x + c.width).toBeLessThanOrEqual(ancho(app));
    }
  });

  test("dictar: el micrófono se ofrece solo si el navegador lo sabe hacer, y no rompe nada si no", async ({ app }) => {
    await abrirRedzy(app);
    const mic = panel(app).getByRole("button", { name: "Dictar por voz" });
    if (await mic.count()) {
      const c = (await mic.boundingBox())!;
      expect(c.width).toBeGreaterThanOrEqual(44);
      expect(c.height).toBeGreaterThanOrEqual(44);
    } else {
      await expect(panel(app).getByText("Para dictar, usa el micrófono de tu teclado.")).toBeVisible();
    }
  });

  test("con voz simulada, lo dictado llega a la caja", async ({ app }) => {
    await app.addInitScript(() => {
      class Falso {
        lang = "";
        interimResults = false;
        continuous = false;
        onresult: ((e: unknown) => void) | null = null;
        onend: (() => void) | null = null;
        onerror: (() => void) | null = null;
        start() {
          setTimeout(() => this.onresult?.({ resultIndex: 0, results: [Object.assign([{ transcript: "Resúmeme el día" }], { isFinal: true })] }), 50);
          setTimeout(() => this.onend?.(), 120);
        }
        stop() {
          this.onend?.();
        }
      }
      (window as unknown as { SpeechRecognition: unknown }).SpeechRecognition = Falso;
    });
    await abrirRedzy(app);
    await panel(app).getByRole("button", { name: "Dictar por voz" }).click();
    await expect(panel(app).getByRole("textbox", { name: "Tarea para Redzy" })).toHaveValue("Resúmeme el día");
  });
});

test.describe("Redzy · pedir y aprobar", () => {
  test("el resumen del día solo informa: no pide «sí»", async ({ app }) => {
    await abrirRedzy(app);
    await pedir(app, "Resúmeme el día");
    // El resumen es una respuesta con sus seis cifras, no una tarjeta por aprobar.
    const respuesta = panel(app).getByTestId("redzy-respuesta");
    await expect(respuesta).toBeVisible();
    const cifras = respuesta.getByTestId("redzy-cifra");
    await expect(cifras).toHaveCount(6);
    await expect(cifras).toContainText(["Te escribieron", "Siguen sin respuesta", "Seguimientos vencidos", "Seguimientos de hoy", "Contactos nuevos", "Ventas"]);
    await expect(panel(app).getByTestId("redzy-item")).toHaveCount(0);
    await expect(panel(app).getByRole("button", { name: "Sí, hazlo" })).toHaveCount(0);
    // No propone nada, así que no hay qué cancelar; la caja queda lista para seguir.
    await expect(panel(app).getByRole("button", { name: "Cancelar" })).toHaveCount(0);
    await expect(panel(app).getByRole("textbox", { name: "Tarea para Redzy" })).toBeEnabled();
  });

  test("etiquetar: muestra a cuántos afecta y ejemplos, y solo ejecuta tras «Sí, hazlo»", async ({ app }) => {
    await abrirRedzy(app);
    await pedir(app, "Etiqueta como interesados a los que preguntaron por precio");
    const tarjeta = panel(app).getByTestId("redzy-item");
    await expect(tarjeta).toContainText("Etiquetar con «Interesado»");
    await expect(tarjeta).not.toContainText("No encontré");
    await expect(tarjeta).toContainText(/Afecta a \d+ contactos?/);
    // La propuesta va dentro del hilo, y mientras espera el «sí» Redzy atiende.
    await expect(panel(app).getByTestId("redzy-hilo").getByTestId("redzy-item")).toHaveCount(1);
    const escenario = panel(app).getByTestId("redzy-escenario");
    await expect(escenario).toHaveAttribute("data-pose", "atiende");
    // Lo que se aprueba y los botones van en la misma tarjeta (boceto).
    await expect(panel(app).getByTestId("redzy-tarea").getByRole("button", { name: "Sí, hazlo" })).toBeVisible();
    await panel(app).getByRole("button", { name: "Sí, hazlo" }).click();
    await expect(turnos(app, "redzy").getByText(/Listo: etiqueté a \d+ contactos/)).toBeVisible();
    // Terminada la tarea, Redzy celebra: cambia la pose, la imagen y el estado.
    await expect(escenario).toHaveAttribute("data-pose", "celebra");
    await expect(escenario.locator("img")).toHaveAttribute("src", /celebra/);
    await expect(escenario).toContainText("¡Listo!");
    // Ya no queda nada por aprobar y la caja está lista para pedir otra cosa.
    await expect(panel(app).getByRole("button", { name: "Sí, hazlo" })).toHaveCount(0);
    await expect(panel(app).getByTestId("redzy-item")).toHaveCount(0);
    await expect(panel(app).getByRole("textbox", { name: "Tarea para Redzy" })).toBeEnabled();
  });

  test("«Sí, hazlo» es el botón principal, con el color de la marca, y «Cancelar» no (boceto aprobado)", async ({ app }) => {
    await abrirRedzy(app);
    await pedir(app, "Etiqueta como interesados a los que preguntaron por precio");
    const si = panel(app).getByRole("button", { name: "Sí, hazlo" });
    // El color de la marca tal como lo resuelve el navegador en ese mismo sitio (cada empresa puede tener el suyo).
    const marca = await si.evaluate((el) => {
      const muestra = el.parentElement!.appendChild(document.createElement("i"));
      muestra.style.backgroundColor = "var(--brand)";
      const color = getComputedStyle(muestra).backgroundColor;
      muestra.remove();
      return color;
    });
    await expect(si).toHaveCSS("background-color", marca);
    await expect(panel(app).getByRole("button", { name: "Cancelar" })).not.toHaveCSS("background-color", marca);
  });

  test("«Cancelar» descarta la propuesta y la conversación queda", async ({ app }) => {
    await abrirRedzy(app);
    await pedir(app, "Etiqueta como interesados a los que preguntaron por precio");
    await expect(panel(app).getByTestId("redzy-item")).toBeVisible();
    await panel(app).getByRole("button", { name: "Cancelar" }).click();
    await expect(turnos(app, "persona")).toContainText("Etiqueta como interesados a los que preguntaron por precio");
    await expect(panel(app).getByTestId("redzy-item-cerrado")).toContainText("Etiquetar con «Interesado»");
    await expect(panel(app).getByRole("button", { name: "Sí, hazlo" })).toHaveCount(0);
    await expect(panel(app).getByRole("button", { name: "Cancelar" })).toHaveCount(0);
    await expect(panel(app).getByTestId("redzy-item")).toHaveCount(0);
  });

  test("A39 · una propuesta nueva deja cerrada la anterior: solo se puede aprobar la última", async ({ app }) => {
    const aprobadas: string[] = [];
    app.on("request", (r) => {
      if (r.url().endsWith("/api/redzy/ejecutar")) aprobadas.push((r.postDataJSON() as { action: { type: string } }).action.type);
    });
    await abrirRedzy(app);
    await pedir(app, "Etiqueta como interesados a los que preguntaron por precio");
    await expect(panel(app).getByTestId("redzy-item")).toHaveCount(1);
    // Va como respuesta a Redzy (viaja con la frase anterior) o como pedido aparte: en los dos casos propone el mensaje.
    await pedir(app, "Programa un mensaje para María Fernanda: «Hola, ¿sigues interesada?»");

    await expect(panel(app).getByTestId("redzy-item-cerrado")).toContainText("Etiquetar con «Interesado»");
    await expect(panel(app).getByTestId("redzy-item")).toHaveCount(1);
    await expect(panel(app).getByTestId("redzy-item")).toContainText("Programar un mensaje para María Fernanda");
    await expect(panel(app).getByRole("button", { name: "Sí, hazlo" })).toHaveCount(1);
    expect(aprobadas).toEqual([]);
    await panel(app).getByRole("button", { name: "Sí, hazlo" }).click();
    await expect(turnos(app, "redzy").getByText("Listo: dejé el mensaje programado.")).toBeVisible();
    expect(aprobadas).toEqual(["SCHEDULE_MESSAGE"]);
  });

  test("A33 · una propuesta anterior conserva ejemplos, avisos, motivo y «Abrir y revisar»: solo pierde los botones de decidir", async ({ app }) => {
    const item = (type: string, title: string, mas: object) => ({ type, title, count: null, examples: [], warnings: [], approved: null, href: null, blocked: null, ...mas });
    const vieja = [
      item("TAG_CONTACTS", "Etiquetar con «Prueba»", { count: 3, examples: ["Ejemplo Uno"], warnings: ["Aviso de la primera"], approved: { type: "TAG_CONTACTS" } }),
      item("OPEN_BROADCAST", "Preparar la difusión", { href: "/difusiones" }),
      item("SCHEDULE_MESSAGE", "Programar un mensaje", { blocked: "Falta el contacto." }),
    ];
    const nueva = [item("CREATE_FOLLOWUP", "Crear un seguimiento", { approved: { type: "CREATE_FOLLOWUP" } })];
    await app.route("**/api/redzy/pedir", (r) => {
      const items = (r.request().postDataJSON() as { text: string }).text.includes("otra") ? nueva : vieja;
      return r.fulfill({ json: { kind: "plan", message: "Esto es lo que haría.", needsClarification: false, items } });
    });
    await abrirRedzy(app);
    await pedir(app, "primera propuesta");
    await expect(panel(app).getByTestId("redzy-item")).toHaveCount(3);
    await pedir(app, "otra propuesta");
    await expect(panel(app).getByTestId("redzy-item")).toHaveCount(1);

    const anterior = turnos(app, "redzy").first();
    await expect(anterior.getByTestId("redzy-item-cerrado")).toHaveCount(3);
    await expect(anterior).toContainText("Afecta a 3 contactos");
    await expect(anterior).toContainText("Ejemplo Uno");
    await expect(anterior).toContainText("Aviso de la primera");
    await expect(anterior).toContainText("Falta el contacto.");
    await expect(anterior.getByRole("link", { name: "Abrir y revisar" })).toBeVisible();
    await expect(anterior.getByRole("button")).toHaveCount(0);
    await expect(panel(app).getByRole("button", { name: "Sí, hazlo" })).toHaveCount(1);
    await expect(panel(app).getByRole("button", { name: "Cancelar" })).toHaveCount(1);
  });

  test("si no entiende, pregunta y no propone nada", async ({ app }) => {
    await abrirRedzy(app);
    await pedir(app, "blablá");
    await expect(turnos(app, "redzy").getByText(/No te entendí bien/)).toBeVisible();
    await expect(panel(app).getByTestId("redzy-item")).toHaveCount(0);
    await expect(panel(app).getByRole("button", { name: "Sí, hazlo" })).toHaveCount(0);
  });

  test("si pregunta, se le puede responder y no pierde lo que se pidió antes", async ({ app }) => {
    await abrirRedzy(app);
    await pedir(app, "Programa un mensaje");
    await expect(turnos(app, "redzy").getByText(/¿De qué contacto\?/)).toBeVisible();
    await pedir(app, "para María Fernanda: «Hola, ¿sigues interesada?»");
    await expect(panel(app).getByTestId("redzy-item").first()).toContainText("Programar un mensaje para María Fernanda");
    await expect(panel(app).getByRole("button", { name: "Sí, hazlo" })).toBeVisible();
    await expect(panel(app).getByRole("button", { name: "Cancelar" })).toBeVisible();
    await expect(panel(app).getByRole("textbox", { name: "Tarea para Redzy" })).toHaveValue("");
  });

  test("una respuesta demasiado larga no se recorta: avisa, no envía y deja lo escrito", async ({ app }) => {
    await abrirRedzy(app);
    await pedir(app, "Programa un mensaje");
    await expect(turnos(app, "redzy").getByText(/¿De qué contacto\?/)).toBeVisible();
    const larga = "a".repeat(590);
    await escribir(app, larga);
    await expect(panel(app).getByText(/queda muy largo/)).toBeVisible();
    await expect(panel(app).getByRole("textbox", { name: "Tarea para Redzy" })).toHaveValue(larga);
  });

  test("si se descarta lo anterior, el aviso de «muy largo» se va y lo escrito sigue en la caja", async ({ app }) => {
    await abrirRedzy(app);
    await pedir(app, "Etiqueta como interesados a los que preguntaron por precio");
    await expect(panel(app).getByTestId("redzy-item")).toHaveCount(1);
    const larga = "a".repeat(590);
    await escribir(app, larga);
    await expect(panel(app).getByText(/queda muy largo/)).toBeVisible();
    await panel(app).getByRole("button", { name: "Cancelar" }).click();
    await expect(panel(app).getByText(/queda muy largo/)).toHaveCount(0);
    await expect(panel(app).getByRole("textbox", { name: "Tarea para Redzy" })).toHaveValue(larga);
  });

  test("si la segunda acción falla, al reintentar no se repite la que ya se hizo", async ({ app }) => {
    const item = (titulo: string, marca: string) => ({ type: "CREATE_FOLLOWUP", title: titulo, count: null, examples: [], warnings: [], approved: { type: "CREATE_FOLLOWUP", title: marca }, href: null, blocked: null });
    await app.route("**/api/redzy/pedir", (r) => r.fulfill({ json: { kind: "plan", message: "Haré dos cosas.", needsClarification: false, items: [item("Primera tarea", "una"), item("Segunda tarea", "dos")] } }));
    const enviadas: string[] = [];
    await app.route("**/api/redzy/ejecutar", (r) => {
      const marca = (r.request().postDataJSON() as { action: { title: string } }).action.title;
      enviadas.push(marca);
      if (enviadas.length === 2) return r.fulfill({ status: 500, json: { message: "Falló la segunda." } });
      return r.fulfill({ json: { ok: true, changed: 1, message: `Listo: ${marca}.`, title: marca, actionId: marca, reversible: false, undoUntil: new Date().toISOString() } });
    });
    await abrirRedzy(app);
    await pedir(app, "Haz las dos tareas");
    await panel(app).getByRole("button", { name: "Sí, hazlo" }).click();
    await expect(turnos(app, "redzy").getByText("Falló la segunda.")).toBeVisible();
    // Lo hecho se dice y ya no está entre lo pendiente.
    await expect(turnos(app, "redzy").getByText("Listo: una.")).toBeVisible();
    await expect(panel(app).getByTestId("redzy-item")).toHaveCount(1);
    await expect(panel(app).getByTestId("redzy-item")).toContainText("Segunda tarea");
    await panel(app).getByRole("button", { name: "Sí, hazlo" }).click();
    // Se espera a que termine antes de mirar lo que se envió.
    await expect(turnos(app, "redzy").getByText("Listo: dos.")).toBeVisible();
    await expect(panel(app).getByRole("button", { name: "Sí, hazlo" })).toHaveCount(0);
    await expect(panel(app).getByTestId("redzy-item")).toHaveCount(0);
    expect(enviadas).toEqual(["una", "dos", "dos"]);
    await expect(turnos(app, "redzy").getByText("Listo: una.")).toBeVisible();
  });

  test("preparar una difusión abre el asistente con el nombre ya puesto y no envía nada", async ({ app }) => {
    await abrirRedzy(app);
    await pedir(app, "Prepara una difusión de promo");
    await expect(panel(app).getByText(/tú eliges la plantilla/)).toBeVisible();
    await panel(app).getByRole("link", { name: /Abrir y revisar/ }).click();
    await expect(app).toHaveURL(/\/difusiones\/nueva\?nombre=/);
    await expect(panel(app)).toBeHidden();
  });
});

test.describe("Redzy · programar un mensaje y sugerir plantilla", () => {
  test("programa un mensaje para un chat con la ventana abierta, muestra el texto y la hora, y solo sale tras el «sí»", async ({ app }) => {
    await abrirRedzy(app);
    await pedir(app, "Programa un mensaje para María Fernanda: «Hola, ¿sigues interesada?»");
    const tarjeta = panel(app).getByTestId("redzy-item").first();
    await expect(tarjeta).toContainText("Programar un mensaje para María Fernanda");
    await expect(tarjeta).toContainText("Hola, ¿sigues interesada?");
    await expect(tarjeta).toContainText("Sale:");
    await panel(app).getByRole("button", { name: "Sí, hazlo" }).click();
    await expect(turnos(app, "redzy").getByText("Listo: dejé el mensaje programado.")).toBeVisible();
    expect(await desplazamientoHorizontal(app)).toBeLessThanOrEqual(0);
  });

  test("sin decir para quién, Redzy pregunta y no programa nada", async ({ app }) => {
    await abrirRedzy(app);
    await pedir(app, "Programa un mensaje");
    await expect(turnos(app, "redzy").getByText(/¿De qué contacto\?/)).toBeVisible();
    await expect(panel(app).getByRole("button", { name: "Sí, hazlo" })).toHaveCount(0);
  });

  test("sugerir plantilla muestra su texto y no pide «sí» porque no envía nada", async ({ app }) => {
    await abrirRedzy(app);
    await pedir(app, "¿Qué plantilla uso para María Fernanda?");
    const tarjeta = panel(app).getByTestId("redzy-item").first();
    await expect(tarjeta).toContainText("Plantilla sugerida");
    await expect(tarjeta).toContainText("ya estamos disponibles");
    await expect(panel(app).getByRole("button", { name: "Sí, hazlo" })).toHaveCount(0);
  });

  test("otra cuenta no puede programar en un chat de esta", async ({ app }) => {
    await abrir(app, "/inicio");
    const demo = cabeceras("gerente");
    const lista = (await (await app.request.get("/api/conversations", { headers: demo })).json()) as { items: { id: string }[] };
    const ajena = await app.request.post("/api/redzy/ejecutar", { headers: cabeceras("otraEmpresa"), data: { action: { type: "SCHEDULE_MESSAGE", conversationId: lista.items[0].id, body: "Hola", runAt: new Date(Date.now() + 3_600_000).toISOString() } } });
    expect(ajena.status()).toBe(404);
  });
});

test.describe("Redzy · permisos y aislamiento", () => {
  test("R1 · lo que el plan no incluye tampoco se arrastra: lo siguiente es un pedido nuevo", async ({ app }) => {
    const negado = { type: "CREATE_FOLLOWUP", title: "Crear seguimiento", count: null, examples: [], warnings: [], approved: null, href: null, blocked: "Los seguimientos no están incluidos en tu plan.", final: true };
    await app.route("**/api/redzy/pedir", (r) => r.fulfill({ json: { kind: "plan", message: "Haré esto.", needsClarification: false, items: [negado] } }));
    await abrirRedzy(app);
    await pedir(app, "Crea un seguimiento para Ana mañana");
    await expect(panel(app).getByText(negado.blocked)).toBeVisible();
    await expect(panel(app).getByRole("button", { name: "Cancelar" })).toHaveCount(0);
    const envio = app.waitForRequest("**/api/redzy/pedir");
    await pedir(app, "Resúmeme el día");
    expect((await envio).postDataJSON()).toEqual({ text: "Resúmeme el día" });
  });

  test.describe("asesor", () => {
    test.use({ rol: "asesor" });
    test("lo que el asesor no puede hacer a mano, Redzy tampoco: etiquetar en masa queda bloqueado", async ({ app }) => {
      await abrirRedzy(app);
      await pedir(app, "Etiqueta como interesados a los que preguntaron por precio");
      await expect(panel(app).getByText("Tu rol no puede hacer esto")).toBeVisible();
      await expect(panel(app).getByRole("button", { name: "Sí, hazlo" })).toHaveCount(0);
      // Lo que su rol no permite no se arrastra: lo siguiente es un pedido nuevo.
      const envio = app.waitForRequest("**/api/redzy/pedir");
      await pedir(app, "Resúmeme el día");
      expect((await envio).postDataJSON()).toEqual({ text: "Resúmeme el día" });
    });
  });

  test.describe("observador", () => {
    test.use({ rol: "observador" });
    test("no ve a Redzy (ni el botón de arriba ni el de la barra del celular)", async ({ app }) => {
      await abrir(app, "/inicio");
      await expect(app.getByRole("button", { name: "Redzy, tu asistente" })).toHaveCount(0);
      if (enCelular(app)) await expect(app.getByRole("navigation", { name: "Navegación principal" }).getByRole("link", { name: "Resumen" })).toBeVisible();
    });
  });

  test("otra cuenta no entra: sin sesión no pasa y con la sesión de otra empresa no toca nada de esta", async ({ app }) => {
    await abrir(app, "/inicio");
    // El límite se cuenta antes de mirar la sesión: sin esperarlo contestaría 429 y no diría nada sobre el permiso.
    const sin = await sinElLimite(() => app.request.post("/api/redzy/pedir", { data: { text: "Resúmeme el día" } }));
    expect(sin.status()).toBe(401);
    // Una etapa y una etiqueta de la cuenta Demo, usadas desde la sesión de otra empresa: el servidor las rechaza.
    const demo = cabeceras("gerente");
    const etapas = (await (await app.request.get("/api/pipeline", { headers: demo })).json()) as { stages: { id: string }[] }[];
    const etiquetas = (await (await app.request.get("/api/tags", { headers: demo })).json()) as { id: string }[];
    const ajena = cabeceras("otraEmpresa");
    const mover = await app.request.post("/api/redzy/ejecutar", { headers: ajena, data: { action: { type: "MOVE_STAGE", fromStageId: etapas[0].stages[0].id, toStageId: etapas[0].stages[1].id } } });
    expect(mover.status()).toBe(404);
    const etiquetar = await app.request.post("/api/redzy/ejecutar", { headers: ajena, data: { action: { type: "TAG_CONTACTS", tagId: etiquetas[0].id, filter: {} } } });
    // La etiqueta es de la cuenta Demo: esta otra empresa no tiene contactos con ella ni puede tocar los de Demo.
    expect(etiquetar.status()).toBe(200);
    expect(((await etiquetar.json()) as { changed: number }).changed).toBe(0);
  });
});

test.describe("Redzy · en el celular", () => {
  test("ocupa el puesto de Resumen; Resumen se abre desde «Más» y «Ayuda» sigue donde estaba", async ({ app }) => {
    test.skip(!enCelular(app), "Solo aplica a la barra de abajo del celular");
    await abrir(app, "/inicio");
    const barra = app.getByRole("navigation", { name: "Navegación principal" });
    await expect(barra.getByTestId("redzy-en-barra")).toBeVisible();
    await expect(barra.getByRole("link", { name: "Resumen" })).toHaveCount(0);
    const nombres = (await barra.locator("a, button").allInnerTexts()).map((t) => t.trim()).filter((t) => t && !/^\d+\+?$/.test(t));
    expect(nombres).toEqual(["Más", "Redzy", "Contactos", "Ayuda"]);
    const celda = (await barra.getByTestId("redzy-en-barra").boundingBox())!;
    expect(celda.height).toBeGreaterThanOrEqual(44);
    await barra.getByRole("button", { name: "Más secciones y perfil" }).click();
    await expect(app.getByRole("menu").getByRole("menuitem", { name: /Resumen/ })).toBeVisible();
  });

  test("dentro de un chat (sin barra de abajo) Redzy se abre con su botón redondo de la cabecera", async ({ app }) => {
    test.skip(!enCelular(app), "Solo aplica al celular");
    await abrir(app, "/bandeja");
    await app.locator('a[href^="/bandeja/"]').first().click();
    const boton = app.getByTestId("redzy-en-chat");
    await expect(boton).toBeVisible();
    const c = (await boton.boundingBox())!;
    expect(c.width).toBeGreaterThanOrEqual(44);
    expect(c.height).toBeGreaterThanOrEqual(44);
    expect(c.x + c.width).toBeLessThanOrEqual(ancho(app));
    await boton.click();
    await expect(panel(app)).toBeVisible();
    // El panel cubre todo: nada del chat ni de su barra de escribir queda por encima.
    expect(await desplazamientoHorizontal(app)).toBe(0);
  });
});
