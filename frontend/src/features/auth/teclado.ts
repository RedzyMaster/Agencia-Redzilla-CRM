import { useEffect, type RefObject } from "react";

/**
 * J1 · En el celular el teclado tapa la página sin encogerla, así que mirar el alto de la ventana no sirve.
 * Cuando queda poca vista se marca `data-teclado` en el cuerpo (para guardar lo accesorio) y se sube lo justo
 * para que el botón principal del formulario quede a la vista.
 */
export function useBotonALaVista(formulario: RefObject<HTMLFormElement | null>) {
  useEffect(() => {
    const vista = window.visualViewport;
    if (!vista) return;
    let cuadro = 0;
    let escala = vista.scale;
    let estabaAbierto = false;
    const revisar = () => {
      // Con la escala, acercar con los dedos no cuenta como teclado.
      const abierto = window.innerWidth < 640 && vista.height * (vista.scale || 1) < 500;
      document.body.toggleAttribute("data-teclado", abierto);
      // Sin este hueco, una página que cabe entera no tiene a dónde subir.
      document.body.style.paddingBottom = abierto ? `${Math.max(0, window.innerHeight - vista.height)}px` : "";
      cancelAnimationFrame(cuadro);
      // Al acercar con los dedos con el teclado ya abierto no se mueve nada. El iPhone, al tocar un campo,
      // acerca y abre el teclado a la vez: ese primer aviso sí cuenta.
      const acercando = estabaAbierto && vista.scale !== escala;
      estabaAbierto = abierto;
      escala = vista.scale;
      if (!abierto || acercando) return;
      cuadro = requestAnimationFrame(() => {
        const caja = formulario.current;
        const boton = caja?.querySelector('button[type="submit"]');
        if (!boton || !caja?.contains(document.activeElement)) return;
        const sobra = boton.getBoundingClientRect().bottom + 8 - (vista.offsetTop + vista.height);
        // Nunca tanto que se pierda de vista el campo que se está escribiendo.
        const tope = document.activeElement!.getBoundingClientRect().top - vista.offsetTop - 8;
        const subir = Math.min(sobra, tope);
        if (subir > 0) window.scrollBy(0, subir);
      });
    };
    vista.addEventListener("resize", revisar);
    revisar();
    return () => {
      vista.removeEventListener("resize", revisar);
      cancelAnimationFrame(cuadro);
      document.body.removeAttribute("data-teclado");
      document.body.style.paddingBottom = "";
    };
  }, [formulario]);
}
