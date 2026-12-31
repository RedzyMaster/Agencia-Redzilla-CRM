import { abrir, expect, test } from "./fixtures";
import { abrirFiltros, abrirSeccion, columnaDeFiltros, enColumna, filaDeFavoritos, panelDeFiltros, seccionDeFiltros } from "./ayudas-filtros";

/**
 * Pulido de la columna de filtros: el filtro activo va en sólido de la marca, una línea separa «Vencidas» de Favoritos, hay una barra
 * fija «Eliminar filtros», los asesores llevan un círculo «+» y Etiquetas, Etapas y las del sistema terminan con un acceso para añadir o editar.
 */
const eliminar = (page: import("@playwright/test").Page) => page.getByRole("button", { name: "Eliminar filtros" });

test.describe("Columna de filtros: acabados", () => {
  test("el filtro activo es de color sólido de la marca", async ({ app }) => {
    await abrir(app, "/bandeja");
    await abrirFiltros(app);
    const marca = await app.evaluate(() => {
      const sonda = document.createElement("span");
      sonda.className = "bg-brand";
      document.body.appendChild(sonda);
      const color = getComputedStyle(sonda).backgroundColor;
      sonda.remove();
      return color;
    });
    const todas = panelDeFiltros(app).getByRole("button", { name: /^Todas/ });
    await expect(todas).toHaveAttribute("aria-pressed", "true");
    // El relleno lo pone la franja de la marca que se desliza, colocada justo detrás de la fila activa.
    const franja = panelDeFiltros(app).locator("[data-marca-activa]");
    await expect.poll(() => franja.evaluate((e) => getComputedStyle(e).backgroundColor)).toBe(marca);
    await expect.poll(async () => {
      const [f, r] = [await franja.boundingBox(), await todas.boundingBox()];
      return !!f && !!r && Math.abs(f.y - r.y) < 2 && Math.abs(f.height - r.height) < 2;
    }).toBe(true);
    // Las que no están activas no llevan relleno.
    const otra = panelDeFiltros(app).getByRole("button", { name: /^Sin responder/ });
    expect(await otra.evaluate((e) => getComputedStyle(e).backgroundColor)).toBe("rgba(0, 0, 0, 0)");
  });

  test("una línea separa «Vencidas» de Favoritos, Archivadas y Bloqueados", async ({ app }) => {
    await abrir(app, "/bandeja");
    await abrirFiltros(app);
    const y = async (l: import("@playwright/test").Locator) => (await l.boundingBox())!.y;
    const linea = panelDeFiltros(app).getByRole("separator");
    await expect(linea).toHaveCount(1);
    const yVencidas = await y(panelDeFiltros(app).getByRole("button", { name: /^Vencidas/ }));
    const yLinea = await y(linea);
    const yFavoritos = await y(filaDeFavoritos(app));
    expect(yVencidas).toBeLessThan(yLinea);
    expect(yLinea).toBeLessThan(yFavoritos);
  });

  test("«Eliminar filtros»: apagada sin filtros, y con alguno lo quita todo", async ({ app }) => {
    await abrir(app, "/bandeja");
    await abrirFiltros(app);
    await expect(eliminar(app)).toBeVisible();
    await expect(eliminar(app)).toBeDisabled();
    await panelDeFiltros(app).getByRole("button", { name: /^Sin responder/ }).click();
    await abrirFiltros(app);
    await expect(eliminar(app)).toBeEnabled();
    await eliminar(app).click();
    await expect(app).not.toHaveURL(/vista=/);
    await abrirFiltros(app);
    await expect(eliminar(app)).toBeDisabled();
    await expect(panelDeFiltros(app).getByRole("button", { name: /^Todas/ })).toHaveAttribute("aria-pressed", "true");
  });

  test("«Eliminar filtros» queda fija abajo de la columna aunque se desplace", async ({ app }) => {
    test.skip(!enColumna(app), "La barra fija es de la columna (desde 1280 px)");
    await abrir(app, "/bandeja");
    await abrirSeccion(app, "Etiquetas");
    await abrirSeccion(app, "Etapas");
    const columna = (await columnaDeFiltros(app).boundingBox())!;
    const barra = (await eliminar(app).boundingBox())!;
    expect(barra.y + barra.height).toBeGreaterThan(columna.y + columna.height - 20);
    await columnaDeFiltros(app).evaluate((e) => e.scrollTo(0, e.scrollHeight));
    const despues = (await eliminar(app).boundingBox())!;
    expect(despues.y + despues.height).toBeGreaterThan(columna.y + columna.height - 20);
  });

  test("Etiquetas y las del sistema terminan con un acceso que abre su configuración", async ({ app }) => {
    await abrir(app, "/bandeja");
    await abrirSeccion(app, "Etiquetas");
    await seccionDeFiltros(app, "Etiquetas").getByRole("button", { name: "Añadir o Editar" }).click();
    await expect(app.getByRole("dialog", { name: "Administrar etiquetas" })).toBeVisible();
    await expect(app.getByRole("list", { name: "Del sistema" })).toHaveCount(0);
    await app.keyboard.press("Escape");
    await expect(app.getByRole("dialog", { name: "Administrar etiquetas" })).toHaveCount(0);
    await abrirSeccion(app, "Etiquetas del sistema");
    await seccionDeFiltros(app, "Etiquetas del sistema").getByRole("button", { name: "Añadir o Editar" }).click();
    await expect(app.getByRole("dialog", { name: "Administrar etiquetas del sistema" })).toBeVisible();
  });

  test("Administrar Etiquetas: solo la viñeta de color, agarradera de 6 puntos para ordenar (se recuerda) y cierre fino", async ({ app }) => {
    await abrir(app, "/bandeja");
    await abrirSeccion(app, "Etiquetas");
    await seccionDeFiltros(app, "Etiquetas").getByRole("button", { name: "Añadir o Editar" }).click();
    const dialogo = app.getByRole("dialog", { name: "Administrar Etiquetas" });
    await expect(dialogo.getByRole("heading", { name: "Administrar Etiquetas", exact: true })).toBeVisible();
    // El cierre es un botón redondo de línea fina.
    const cerrar = dialogo.getByRole("button", { name: "Cerrar" });
    if ((app.viewportSize()?.width ?? 1280) >= 768) expect(await cerrar.evaluate((e) => getComputedStyle(e).borderTopWidth)).toBe("1px");
    const lista = dialogo.getByRole("list", { name: "Etiquetas" });
    const nombres = () => lista.getByRole("listitem").evaluateAll((els) => els.map((e) => (e.querySelector('button[aria-label^="Mover "]')?.getAttribute("aria-label") ?? "").replace("Mover ", "")));
    const antes = await nombres();
    test.skip(antes.length < 2, "Hacen falta dos etiquetas para ordenar");
    await expect(lista.getByRole("button", { name: /^Mover / })).toHaveCount(antes.length);
    // Con el teclado: se toma la agarradera de la primera, se baja una y se suelta.
    const primera = lista.getByRole("button", { name: `Mover ${antes[0]}` });
    try {
      await primera.focus();
      await app.keyboard.press("Space");
      await app.keyboard.press("ArrowDown");
      await app.keyboard.press("Space");
      await expect.poll(nombres).toEqual([antes[1], antes[0], ...antes.slice(2)]);
      // El orden se recuerda al recargar.
      await app.reload();
      await abrirSeccion(app, "Etiquetas");
      await seccionDeFiltros(app, "Etiquetas").getByRole("button", { name: "Añadir o Editar" }).click();
      await expect.poll(nombres).toEqual([antes[1], antes[0], ...antes.slice(2)]);
    } finally {
      // Se deja como estaba.
      await app.evaluate(() => {
        const k = "redzy.vista";
        const v = localStorage.getItem(k);
        if (!v) return;
        const o = JSON.parse(v);
        if (o.state) o.state.ordenEtiquetas = [];
        localStorage.setItem(k, JSON.stringify(o));
      });
    }
  });

  test("el gerente no ve «Añadir o editar etapas» ni el círculo de añadir asesor (eso es del dueño y el administrador)", async ({ app }) => {
    await abrir(app, "/bandeja");
    await abrirSeccion(app, "Etapas");
    await expect(seccionDeFiltros(app, "Etapas").getByRole("link", { name: "Añadir o editar etapas" })).toHaveCount(0);
    await expect(app.getByRole("link", { name: "Añadir asesor" })).toHaveCount(0);
  });
});

test.describe("Columna de filtros: animaciones", () => {
  test("la franja de la marca se desliza hasta la vista que se elige", async ({ app }) => {
    await abrir(app, "/bandeja");
    await abrirFiltros(app);
    const franja = panelDeFiltros(app).locator("[data-marca-activa]");
    const sobre = async (nombre: RegExp) => {
      const fila = panelDeFiltros(app).getByRole("button", { name: nombre });
      await expect.poll(async () => {
        const [f, r] = [await franja.boundingBox(), await fila.boundingBox()];
        return !!f && !!r && Math.abs(f.y - r.y) < 2;
      }).toBe(true);
    };
    await sobre(/^Todas/);
    await panelDeFiltros(app).getByRole("button", { name: /^Vencidas/ }).click();
    await abrirFiltros(app);
    await sobre(/^Vencidas/);
  });

  test("una sección se pliega con suavidad y termina de cerrarse: sus filas salen de la página", async ({ app }) => {
    await abrir(app, "/bandeja");
    await abrirSeccion(app, "Asignación");
    const filas = seccionDeFiltros(app, "Asignación").getByRole("button", { name: /^Sin asignar/ });
    await expect(filas).toBeVisible();
    await seccionDeFiltros(app, "Asignación").getByRole("button", { name: "Asignación" }).first().click();
    await expect(filas).toHaveCount(0);
    await seccionDeFiltros(app, "Asignación").getByRole("button", { name: "Asignación" }).first().click();
    await expect(filas).toBeVisible();
  });

  test("con «reducir movimiento» todo funciona igual, sin animar", async ({ app }) => {
    await app.emulateMedia({ reducedMotion: "reduce" });
    await abrir(app, "/bandeja");
    await abrirFiltros(app);
    const animada = await panelDeFiltros(app).getByRole("button", { name: /^Todas/ }).evaluate((e) => getComputedStyle(e.closest(".redzy-entra")!.firstElementChild!).animationName);
    expect(animada).toBe("none");
    await panelDeFiltros(app).getByRole("button", { name: /^Sin responder/ }).click();
    await abrirFiltros(app);
    await expect(panelDeFiltros(app).getByRole("button", { name: /^Sin responder/ })).toHaveAttribute("aria-pressed", "true");
  });
});

test.describe("Columna de filtros: asesores en línea", () => {

  test("un asesor conectado lleva su punto de color, y el que no, no", async ({ app }) => {
    await abrir(app, "/bandeja");
    await abrirSeccion(app, "Asesores");
    const circulos = seccionDeFiltros(app, "Asesores").locator("button[aria-pressed]");
    await expect(circulos.first()).toBeVisible();
    const n = await circulos.count();
    for (let i = 0; i < n; i++) {
      const c = circulos.nth(i);
      const conectado = /en línea|ocupado/.test((await c.getAttribute("title")) ?? "");
      await expect(c.locator("span.rounded-full.ring-2")).toHaveCount(conectado ? 1 : 0);
    }
  });
});

test.describe("Columna de filtros: el propietario", () => {
  test.use({ rol: "propietario" });

  test("ve el círculo punteado «+» en el sexto lugar y «Añadir o editar etapas», que llevan a Ajustes", async ({ app }) => {
    await abrir(app, "/bandeja");
    await abrirFiltros(app);
    const mas = app.getByRole("link", { name: "Añadir asesor" });
    await expect(mas).toBeVisible();
    await expect(mas).toHaveAttribute("href", "/ajustes?tab=equipo");
    // Va a la par de los círculos de los asesores, en la misma fila si caben.
    const circulos = seccionDeFiltros(app, "Asesores").locator("button[aria-pressed]");
    const n = await circulos.count();
    if (n > 0 && n < 6) {
      const ultimo = (await circulos.nth(n - 1).boundingBox())!;
      const caja = (await mas.boundingBox())!;
      expect(Math.abs(caja.y - ultimo.y)).toBeLessThan(8);
      expect(caja.x).toBeGreaterThan(ultimo.x);
    }
    await abrirSeccion(app, "Etapas");
    const etapas = seccionDeFiltros(app, "Etapas").getByRole("link", { name: "Añadir o editar etapas" });
    await expect(etapas).toHaveAttribute("href", "/ajustes?tab=embudo");
  });
});
