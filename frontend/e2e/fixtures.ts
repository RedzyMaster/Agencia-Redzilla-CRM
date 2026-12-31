import { readFileSync } from "node:fs";
import { expect, test as base, type APIResponse, type Locator, type Page } from "@playwright/test";
import iniciarSesiones, { ARCHIVO_SESIONES } from "./global-setup";
import type { Rol } from "./usuarios";

export { USUARIOS, type Rol } from "./usuarios";

/** El token de acceso dura 15 minutos: antes de que caduque se vuelve a iniciar sesión, con margen para la prueba en curso. */
const VIDA_DE_LA_SESION_MS = 10 * 60 * 1000;

/** Sesión de un rol, la que dejó `global-setup.ts` (al comienzo de la corrida o en la última renovación). */
export function sesionDe(rol: Rol): string {
  let guardadas: { sesiones: Partial<Record<Rol, string>> };
  try {
    guardadas = JSON.parse(readFileSync(ARCHIVO_SESIONES, "utf8"));
  } catch {
    throw new Error("Falta la sesión de la corrida: ¿se ejecutó con «pnpm test:e2e»? (global-setup.ts la crea)");
  }
  const sesion = guardadas.sesiones[rol];
  if (!sesion) throw new Error(`global-setup.ts no inició sesión para el rol «${rol}»: agrégalo a ROLES.`);
  return sesion;
}

/**
 * El borrador de la respuesta se guarda en el servidor: lo que una prueba dejó escrito aparecía en la caja de la siguiente,
 * y con texto en la caja el micrófono ya es «Enviar». Antes de cada prueba se borran los de la persona con la que entra.
 */
async function borrarBorradores(page: Page, sesion: string) {
  const { accessToken, user } = JSON.parse(sesion) as { accessToken: string; user: { accounts: { id: string; porOperador?: boolean }[] } };
  // Solo las cuentas propias: a las `porOperador` el equipo de la plataforma entra dando un motivo (G3) y sin él el servidor responde 403.
  const cuenta = user.accounts.find((a) => !a.porOperador);
  if (!cuenta) return;
  const headers = { authorization: `Bearer ${accessToken}`, "x-account-id": cuenta.id };
  let cursor: string | null = null;
  do {
    const res: APIResponse = await page.request.get("/api/conversations", { headers, params: cursor ? { cursor } : {} });
    expect(res.ok(), `listar conversaciones para borrar borradores (HTTP ${res.status()})`).toBe(true);
    const { items, nextCursor }: { items: { id: string; draft: string | null }[]; nextCursor: string | null } = await res.json();
    for (const { id } of items.filter((c) => c.draft)) {
      const borrado = await page.request.put(`/api/conversations/${id}/draft`, { headers, data: { text: "" } });
      expect(borrado.ok(), `borrar el borrador de ${id} (HTTP ${borrado.status()})`).toBe(true);
    }
    cursor = nextCursor;
  } while (cursor);
}

interface Opciones {
  /** Rol con el que se abre la aplicación. Por defecto, gerente. */
  rol: Rol;
}

export const test = base.extend<Opciones & { app: Page; sesionVigente: void }>({
  rol: ["gerente", { option: true }],
  /** Sin esto, toda corrida de más de 15 minutos falla desde ahí: la sesión del comienzo ya no sirve. */
  sesionVigente: [
    async ({}, usar, info) => {
      const { creadas } = JSON.parse(readFileSync(ARCHIVO_SESIONES, "utf8")) as { creadas: number };
      if (Date.now() - creadas > VIDA_DE_LA_SESION_MS) await iniciarSesiones(info.config);
      await usar();
    },
    { auto: true, timeout: 120_000 },
  ],
  /**
   * Página ya autenticada. La web arranca por su flujo normal (pide renovar la sesión al abrir) y aquí se le
   * contesta esa petición con la sesión real del rol. No se rota ninguna cookie ni se toca el código de la aplicación.
   * Arranca sin borradores guardados (ver `borrarBorradores`).
   */
  app: async ({ page, rol }, usar) => {
    const sesion = sesionDe(rol);
    await borrarBorradores(page, sesion);
    await page.addInitScript(() => {
      // Avisos de instalación y de notificaciones ya vistos: no son parte de lo que se prueba.
      try {
        window.localStorage.setItem("redzy.pwa.install-guide-seen", "1");
        window.localStorage.setItem("redzy.pwa.push-prompt-seen", "1");
        // De fábrica solo Asesores y Asignación entran abiertas (Etiquetas, Etapas y las del sistema siempre empiezan compactas); las pruebas parten con las secciones que se recuerdan abiertas, salvo la que
        // pone «e2e.filtros-de-fabrica» (ver `secciones-de-filtros.spec.ts`).
        const original = Storage.prototype.getItem;
        Storage.prototype.getItem = function (clave: string) {
          const valor = original.call(this, clave);
          if (valor === null && clave.startsWith("redzy:filtros-abiertos:") && original.call(this, "e2e.filtros-de-fabrica") === null) {
            return JSON.stringify(["asesores", "canales", "etapas", "etiquetas", "otros", "sistema", "atencion", "reparto", "asignacion"]);
          }
          // De fábrica en la ficha Medios, Etapa, Notas Internas y Registro de errores entran plegados; las pruebas parten con ellos abiertos, salvo la que pone «e2e.ficha-de-fabrica».
          if (valor === null && /^redzy\.ficha\.abierto\.(medios|etapas|notas|errores)$/.test(clave) && original.call(this, "e2e.ficha-de-fabrica") === null) return "1";
          // De fábrica «Compactar» y «Ayuda» entran apagadas; las pruebas parten con las dos encendidas (como antes), salvo la que
          // pone «e2e.barra-de-fabrica» (ver `barras-por-defecto.spec.ts`).
          if (valor === null && clave === "redzy.barra" && original.call(this, "e2e.barra-de-fabrica") === null) {
            return JSON.stringify({ state: { activas: { notificaciones: true, compacto: true, ayuda: true } }, version: 3 });
          }
          return valor;
        };
      } catch {
        /* sin almacenamiento */
      }
    });
    await page.route("**/api/auth/refresh", (route) => route.fulfill({ status: 200, contentType: "application/json", body: sesion }));
    await usar(page);
  },
});

export { expect };

/**
 * Abre una ruta de la aplicación y espera a que pase la pantalla de carga de la sesión. El contenedor `main` solo
 * existe cuando la sesión está activa y se ve en todos los anchos (la barra lateral, en cambio, se oculta en móvil).
 */
export async function abrir(page: Page, ruta: string) {
  await page.goto(ruta);
  await expect(page.locator("main").first()).toBeVisible();
}

/**
 * Píxeles de desplazamiento horizontal de la página. En móvil y escritorio deberían ser 0.
 * La app reserva el hueco de la barra vertical (`scrollbar-gutter: stable`) y con él la resta daba -15: además de fallar,
 * escondía un desborde de hasta 15 px. Se quita la reserva antes de medir.
 */
export async function desplazamientoHorizontal(page: Page) {
  return page.evaluate(() => {
    const raiz = document.documentElement;
    raiz.style.scrollbarGutter = "auto";
    return raiz.scrollWidth - raiz.clientWidth;
  });
}

/** Pone la caja en «Nota interna». En el celular se elige desde el «+» de la caja; en el escritorio, una pestaña. */
export async function modoNota(page: Page) {
  const nota = page.getByRole("button", { name: /^(Nota interna|Notas Internas)$/ });
  if (await nota.count()) {
    if ((await nota.getAttribute("aria-pressed")) !== "true") await nota.click();
    return;
  }
  await page.getByRole("button", { name: "Más para responder" }).click();
  await page.getByRole("menuitem", { name: /Nota interna/ }).click();
}

/** Abre la ventana «Programar»: en el celular está en el menú ⋮ del chat; en el escritorio, en la franja de arriba. */
export async function irAProgramar(page: Page) {
  if ((page.viewportSize()?.width ?? 1280) < 640) {
    await page.getByRole("button", { name: "Más opciones del chat" }).click();
    await page.getByRole("menuitem", { name: "Programar", exact: true }).click();
  } else {
    await page.getByRole("button", { name: "Programar", exact: true }).first().click();
  }
}

/** Vuelve la caja a «Mensaje»: en el celular apaga el botón de nota; en el escritorio toca la pestaña «Mensaje». */
/** Las notas arrancan ocultas en cada chat: se ven quitando las dos casillas de «Ocultar Notas» (en el celular están en el menú ⋮ del chat). */
export async function mostrarNotas(page: Page) {
  const boton = page.getByRole("button", { name: "Ocultar Notas", exact: true });
  if (await boton.count()) {
    await boton.click();
    for (const n of ["Ocultar Notas de asesores", "Ocultar Notas del sistema"]) {
      const casilla = page.getByRole("checkbox", { name: n });
      if ((await casilla.getAttribute("aria-checked")) === "true") await casilla.click();
    }
  } else {
    // Celular: «Notas» está en el menú ⋮ del chat y se despliega con sus dos opciones.
    await page.getByRole("button", { name: "Más opciones del chat" }).click();
    await page.getByRole("menuitem", { name: /^Notas/ }).click();
    for (const n of [/^Mostrar notas de asesores$/, /^Mostrar notas del sistema$/]) {
      const opcion = page.getByRole("menuitem", { name: n });
      if (await opcion.count()) await opcion.click();
    }
  }
  await page.keyboard.press("Escape");
}

export async function modoMensaje(page: Page) {
  const nota = page.getByRole("button", { name: /^(Nota interna|Notas Internas)$/ });
  const mensaje = page.getByRole("button", { name: "Mensaje", exact: true });
  if (await mensaje.count()) await mensaje.click();
  else if ((await nota.getAttribute("aria-pressed")) === "true") await nota.click();
}

/** Toca un botón flotante cuando ya terminó de entrar: antes se mueve entre pulsar y soltar, y el toque se pierde. */
export async function tocarAsentado(boton: Locator) {
  await boton.waitFor();
  await boton.evaluate((el) => Promise.all((el.closest(".ayuda-item")?.getAnimations() ?? []).map((a) => a.finished.catch(() => undefined))));
  await boton.click();
}

/** Abre las respuestas rápidas: en el celular están en el «+» de la caja; en el escritorio tienen su botón. */
export async function abrirRapidas(page: Page) {
  const boton = page.getByRole("button", { name: "Respuestas rápidas" });
  if (await boton.count()) return void (await boton.click());
  await page.getByRole("button", { name: "Más para responder" }).click();
  await page.getByRole("menuitem", { name: /Respuestas rápidas/ }).click();
}

/** Abre la biblioteca de archivos: en el celular está dentro del clip; en el escritorio tiene su botón. */
export async function abrirBiblioteca(page: Page) {
  const boton = page.getByRole("button", { name: "Biblioteca de archivos", exact: true });
  if (await boton.count()) return void (await boton.click());
  await page.getByRole("button", { name: "Adjuntar un archivo" }).click();
  await page.getByRole("menuitem", { name: /Biblioteca de archivos/ }).click();
}

/** Abre el selector de plantillas: con la ventana abierta, en el celular está en el «+» de la caja; en el escritorio tiene su botón. */
export async function abrirSelectorDePlantillas(page: Page) {
  const boton = page.getByRole("button", { name: "Plantillas", exact: true });
  const mas = page.getByRole("button", { name: "Más para responder" });
  await expect(boton.or(mas).first()).toBeVisible();
  if (await boton.count()) return void (await boton.click());
  await mas.click();
  await page.getByRole("menuitem", { name: /Enviar una plantilla/ }).click();
}

/** Pide la sugerencia de la IA: en el celular está en el «+» de la caja; en el escritorio tiene su botón. */
export async function pedirSugerencia(page: Page) {
  const boton = page.getByRole("button", { name: "Sugerir", exact: true });
  const mas = page.getByRole("button", { name: "Más para responder" });
  await expect(boton.or(mas).first()).toBeVisible();
  if (await boton.count()) return void (await boton.click());
  await mas.click();
  await page.getByRole("menuitem", { name: /Sugerir respuesta con Redzy/ }).click();
}

/**
 * Deja la ventana de 24 h del chat abierta o cerrada, sin depender de la edad de los datos de demostración.
 * «Cerrada» es la de quien ya escribió (con fecha pasada); quien nunca escribió no tiene fecha.
 */
export async function simularVentana(page: Page, abierta: boolean) {
  await page.route(/\/api\/conversations\/(?!counts)[^/]+$/, async (route) => {
    if (route.request().method() !== "GET") return route.fallback();
    try {
      const res = await route.fetch();
      const json = await res.json();
      if (json?.send) {
        json.send = { canSend: true, reason: null };
        json.window = { applies: true, isOpen: abierta, expiresAt: new Date(Date.now() + (abierta ? 20 : -3) * 3_600_000).toISOString() };
      }
      await route.fulfill({ response: res, json });
    } catch {
      // La página se cerró con una petición en vuelo (fin de la prueba).
    }
  });
}

/** Abre la sección «Ayuda»: en celular, con el botón de la barra de abajo; en computador, desde «Centro de ayuda» en el menú de la persona. */
/** El tour, la bienvenida y el grupo de soporte viven en su pestaña del Centro de ayuda. */
export const verTourYGrupo = (page: Page) => page.getByRole("tab", { name: "Tour y grupo" }).click();

export async function irAAyuda(page: Page) {
  if ((page.viewportSize()?.width ?? 1280) < 768) {
    await page.getByRole("link", { name: "Ayuda", exact: true }).first().click();
  } else {
    await page.getByRole("button", { name: "Menú de mi perfil" }).click();
    await page.getByRole("menuitem", { name: "Centro de ayuda" }).click();
  }
}
