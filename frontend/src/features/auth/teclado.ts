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
    const revisar = () => {
      // Con la escala, acercar con los dedos no cuenta como teclado.
      const abierto = window.innerWidth < 640 && vista.height * (vista.scale || 1) < 500;
      document.body.toggleAttribute("data-teclado", abierto);
      // Sin este hueco, una página que cabe entera no tiene a dónde subir.
      document.body.style.paddingBottom = abierto ? `${Math.max(0, window.innerHeight - vista.height)}px` : "";
      cancelAnimationFrame(cuadro);
      if (!abierto) return;
      cuadro = requestAnimationFrame(() => {
        const caja = formulario.current;
        const boton = caja?.querySelector('button[type="submit"]');
        if (!boton || !caja?.contains(document.activeElement)) return;
        const sobra = boton.getBoundingClientRect().bottom + 8 - (vista.offsetTop + vista.height);
        if (sobra > 0) window.scrollBy(0, sobra);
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
