/**
 * Pone una lista de etiquetas en el orden que la persona les dio (una lista de ids guardada en este navegador). Las que no están
 * en esa lista —nuevas, o nunca movidas— van después, en el orden en que llegaron.
 */
export function ordenarEtiquetas<T extends { id: string }>(lista: readonly T[], orden: readonly string[]): T[] {
  const lugar = new Map(orden.map((id, i) => [id, i]));
  return lista
    .map((t, i) => ({ t, i }))
    .sort((a, b) => (lugar.get(a.t.id) ?? orden.length + a.i) - (lugar.get(b.t.id) ?? orden.length + b.i))
    .map(({ t }) => t);
}

/** El orden nuevo después de mover una etiqueta dentro de `visibles`: lo que no se veía en esa lista conserva su sitio al final. */
export function ordenTrasMover(visibles: readonly string[], de: number, a: number, antes: readonly string[]): string[] {
  const movidos = [...visibles];
  const [uno] = movidos.splice(de, 1);
  if (uno === undefined) return [...antes];
  movidos.splice(a, 0, uno);
  return [...movidos, ...antes.filter((id) => !movidos.includes(id))];
}
