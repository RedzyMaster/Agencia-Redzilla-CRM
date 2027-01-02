import { abrir, desplazamientoHorizontal, expect, sesionDe, test } from "./fixtures";

/** Toda página del CRM empieza igual: un solo bloque oscuro con Redzy y el título con la última parte en rojo. La Bandeja conserva el suyo. */
const PAGINAS: [ruta: string, seccion: string, titulo: RegExp][] = [
  ["/inicio", "Resumen", /Tu negocio, de un vistazo/],
  ["/contactos", "Contactos", /Tus clientes, en un solo lugar/],
  ["/pipeline", "Embudo de ventas", /Tus ventas, paso a paso/],
  ["/seguimientos", "Seguimientos", /Buen[oa]s (días|tardes|noches), /],
  ["/difusiones", "Difusiones", /Un mensaje, muchos clientes/],
  ["/automatizaciones", "Automatizaciones", /Tu negocio, en automático/],
  ["/secuencias", "Secuencias", /Mensajes que salen solos/],
  ["/agente-ia", "Redzy", /Redzy trabaja, tú decides/],
  ["/informes", "Informes", /Tus resultados, listos para mostrar/],
  ["/ajustes?tab=equipo", "Ajustes", /Tu equipo/],
  ["/perfil", "Perfil", /Hola, /],
  ["/suscripcion", "Suscripción", /Tu plan, /],
  ["/ayuda", "Centro de ayuda", /¿En qué te ayudamos\?/],
];
const DE_LA_PLATAFORMA: [ruta: string, seccion: string][] = [
  ["/admin/empresas", "Empresas"],
  ["/admin/consumo-ia", "Consumo de IA"],
  ["/admin/ia-plataforma", "IA de la plataforma"],
  ["/admin/soporte", "Soporte"],
  ["/admin/auditoria", "Auditoría"],
  ["/admin/operadores", "Operadores"],
];
const DE_VUELTA: [ruta: string, nombre: string, a: string][] = [
  ["/difusiones/nueva", "Difusiones", "/difusiones"],
  ["/secuencias/nueva", "Secuencias", "/secuencias"],
  ["/automatizaciones/nueva", "Automatizaciones", "/automatizaciones"],
];

type Pagina = Parameters<typeof abrir>[0];
const encabezado = (app: Pagina) => app.getByTestId("encabezado");
const medidas = (app: Pagina) =>
  encabezado(app)
    .locator("h1")
    .evaluate((h) => {
      const rojo = h.lastElementChild as HTMLElement;
      const e = getComputedStyle(h);
      return { letra: e.fontSize, grosor: e.fontWeight, familia: e.fontFamily, izquierda: Math.round(h.closest("header")!.getBoundingClientRect().left), rojo: getComputedStyle(rojo).color, marca: getComputedStyle(document.documentElement).getPropertyValue("--brand").trim() };
    });

test.describe("propietario", () => {
  test.use({ rol: "propietario" });

  test("todas las páginas empiezan con el mismo encabezado", async ({ app }, info) => {
    test.setTimeout(180_000);
    const vistas = new Set<string>();
    for (const [ruta, seccion, titulo] of PAGINAS) {
      await abrir(app, ruta);
      await expect(encabezado(app), ruta).toHaveCount(1);
      await expect(app.getByRole("heading", { level: 1 }), ruta).toHaveCount(1);
      await expect(encabezado(app).getByRole("heading", { level: 1, name: titulo }), ruta).toBeVisible();
      await expect(encabezado(app).locator("img[data-testid^='redzy-']"), ruta).toHaveCount(1);
      // Un solo bloque oscuro por página: lo que antes iba en otro ahora va dentro del encabezado.
      await expect(app.locator("[class*='from-[#1c1c20]']"), ruta).toHaveCount(1);
      // En computador la barra de arriba dice dónde estás, sin el plan, la cuenta ni el número.
      if (info.project.name.includes("escritorio") && seccion !== "Ajustes") await expect(app.getByTestId("miga"), ruta).not.toContainText(/Básico|\+\d/);
      if (info.project.name.includes("escritorio") && seccion === "Ajustes") await expect(app.getByTestId("miga"), ruta).toHaveText("Configuración›Equipo");
      await app.screenshot({ path: `e2e/capturas/encabezados/${info.project.name}-${ruta.replace(/\W+/g, "-")}.png` });
      const m = await medidas(app);
      expect(m.rojo, ruta).not.toBe("rgb(0, 0, 0)");
      vistas.add(JSON.stringify(m));
      expect(await desplazamientoHorizontal(app), ruta).toBe(0);
    }
    // Una sola medida, un solo color y el mismo borde izquierdo en todas.
    expect([...vistas]).toHaveLength(1);
  });

  test("las páginas de adentro cambian la cuenta por el camino de vuelta", async ({ app }) => {
    for (const [ruta, nombre, a] of DE_VUELTA) {
      await abrir(app, ruta);
      await expect(encabezado(app).getByRole("link", { name: nombre }), ruta).toHaveAttribute("href", a);
      await expect(encabezado(app).getByRole("heading", { level: 1 }), ruta).toBeVisible();
      expect(await desplazamientoHorizontal(app), ruta).toBe(0);
    }
  });

  test("la ficha del contacto vuelve a Contactos y deja su nombre en la tarjeta", async ({ app }, info) => {
    const { accessToken, user } = JSON.parse(sesionDe("propietario")) as { accessToken: string; user: { accounts: { id: string }[] } };
    const res = await app.request.get("/api/contacts", { headers: { authorization: `Bearer ${accessToken}`, "x-account-id": user.accounts[0].id } });
    const { items } = (await res.json()) as { items: { id: string; name: string }[] };
    await abrir(app, `/contactos/${items[0].id}`);
    await expect(encabezado(app).getByRole("link", { name: "Contactos" })).toHaveAttribute("href", "/contactos");
    await expect(app.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expect(app.getByRole("heading", { level: 2, name: items[0].name })).toBeVisible();
    expect(await desplazamientoHorizontal(app)).toBe(0);
    await app.screenshot({ path: `e2e/capturas/encabezados/${info.project.name}-ficha.png` });
  });

  test("la bandeja conserva su propio encabezado", async ({ app }) => {
    await abrir(app, "/bandeja");
    await expect(app.getByText("RedzyChats").first()).toBeVisible();
    await expect(encabezado(app)).toHaveCount(0);
  });
});

test.describe("equipo de la plataforma", () => {
  test.use({ rol: "operador" });

  test("el panel de administración empieza igual", async ({ app }) => {
    test.setTimeout(90_000);
    for (const [ruta, seccion] of DE_LA_PLATAFORMA) {
      await abrir(app, ruta);
      await expect(encabezado(app), seccion).toBeVisible();
      expect(await desplazamientoHorizontal(app), ruta).toBe(0);
    }
  });
});
