/** Alto que ocupa, desde abajo, la caja de escribir del chat. Los avisos se apoyan sobre él para no taparla. */
const ALTO_DE_LA_CAJA = "--alto-caja-de-escribir";

/** Separación de los avisos con los bordes: por encima de la caja, si hay chat abierto, y a la izquierda de los botones de ayuda (`globals.css`). */
export const sobreLaCaja = (margen: number) => ({
  bottom: `calc(var(${ALTO_DE_LA_CAJA}, 0px) + ${margen}px)`,
  right: `calc(var(--ancho-de-la-ayuda, 0px) + ${margen}px)`,
});

/** `ref` para la caja de escribir: anota su alto y lo sigue si crece (archivo pendiente, cita, varias líneas). */
export function medirCajaDeEscribir(caja: HTMLElement | null) {
  if (!caja) return;
  const raiz = document.documentElement;
  const medir = () => {
    const { top, height } = caja.getBoundingClientRect();
    raiz.style.setProperty(ALTO_DE_LA_CAJA, `${height > 0 ? Math.round(window.innerHeight - top) : 0}px`);
  };
  const observador = new ResizeObserver(medir);
  observador.observe(caja);
  window.addEventListener("resize", medir);
  return () => {
    observador.disconnect();
    window.removeEventListener("resize", medir);
    raiz.style.removeProperty(ALTO_DE_LA_CAJA);
  };
}
