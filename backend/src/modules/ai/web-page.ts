/**
 * Saca de una página web su texto, su título y sus enlaces. El HTML es de cualquiera: se recorre una sola vez y nada
 * busca un cierre desde cada apertura (una página rota tardaría horas en leerse).
 */
export interface Pagina {
  titulo: string;
  lineas: string[];
  /** Las de esas que están en un menú o en un pie: se repiten en todas las páginas. */
  marco: Set<string>;
  enlaces: string[];
}

const MAX_LINEAS = 3000;
const MAX_ENLACES = 2000;
/** Una etiqueta más larga que esto no se mira por dentro. */
const MAX_ETIQUETA = 4000;

/** Lo de dentro no es texto de la página. */
const SIN_TEXTO = new Set(['script', 'style', 'noscript', 'svg', 'template', 'iframe', 'select', 'title']);
/** Cierran la línea: lo que sigue es otra cosa. */
const BLOQUE = new Set(['p', 'div', 'br', 'li', 'ul', 'ol', 'tr', 'table', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'section', 'article', 'header', 'footer', 'nav', 'main', 'aside', 'dt', 'dd', 'blockquote', 'form', 'hr']);

const CON_NOMBRE: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', aacute: 'á', eacute: 'é', iacute: 'í', oacute: 'ó', uacute: 'ú', ntilde: 'ñ', uuml: 'ü', iquest: '¿', iexcl: '¡', euro: '€', Aacute: 'Á', Eacute: 'É', Iacute: 'Í', Oacute: 'Ó', Uacute: 'Ú', Ntilde: 'Ñ' };

export const sinEntidadesHtml = (texto: string) =>
  texto.replace(/&(#[0-9]{1,7}|#[xX][0-9a-fA-F]{1,6}|[a-zA-Z]{2,8});/g, (todo, e: string) => {
    if (e[0] !== '#') return CON_NOMBRE[e] ?? todo;
    const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1));
    return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : todo;
  });

/** Dónde termina la etiqueta: un `>` entre comillas (`class="[&>*]"`) no la cierra. */
function finDeEtiqueta(html: string, desde: number): number {
  let igual = false;
  for (let j = desde; j < html.length; j++) {
    const c = html[j];
    if (c === '>') return j;
    if (igual && (c === '"' || c === "'")) {
      const cierra = html.indexOf(c, j + 1);
      if (cierra < 0) return html.indexOf('>', j);
      j = cierra;
      igual = false;
    } else if (c === '=') igual = true;
    else if (c !== ' ' && c !== '\n' && c !== '\r' && c !== '\t') igual = false;
  }
  return -1;
}

export function leerPagina(html: string): Pagina {
  // Solo las letras sin tilde: así las posiciones siguen siendo las mismas que en el original.
  const bajo = html.replace(/[A-Z]+/g, (s) => s.toLowerCase());
  const lineas: string[] = [];
  const enlaces: string[] = [];
  let titulo = '';
  let linea: string[] = [];
  const marco = new Set<string>();
  let enMarco = 0;
  // Un `<footer>` dentro de una ficha (`<article>`) es de la ficha, no de la página: ahí van precios.
  let enFicha = 0;
  const cerrar = () => {
    const limpia = sinEntidadesHtml(linea.join('')).replace(/\s+/g, ' ').trim();
    linea = [];
    if (!limpia || lineas.length >= MAX_LINEAS) return;
    lineas.push(limpia);
    if (enMarco && !enFicha) marco.add(limpia);
  };

  let i = 0;
  while (i < html.length) {
    const abre = html.indexOf('<', i);
    if (abre < 0) {
      linea.push(html.slice(i));
      break;
    }
    linea.push(html.slice(i, abre));
    // «Niños < 5 años»: un `<` suelto es texto.
    if (!/[a-zA-Z/!?]/.test(html[abre + 1] ?? '')) {
      linea.push('<');
      i = abre + 1;
      continue;
    }
    if (html.startsWith('<!--', abre)) {
      const fin = html.indexOf('-->', abre + 4);
      if (fin < 0) break;
      i = fin + 3;
      continue;
    }
    const fin = finDeEtiqueta(html, abre + 1);
    if (fin < 0) break;
    i = fin + 1;
    const cabeza = /^<(\/?)([a-z][a-z0-9]{0,15})?/.exec(bajo.slice(abre, abre + 20))!;
    const [, cierre, nombre = ''] = cabeza;
    if (BLOQUE.has(nombre)) cerrar();
    else if (nombre === 'td' || nombre === 'th') linea.push(' ');
    if (nombre === 'nav' || nombre === 'footer') enMarco = Math.max(0, enMarco + (cierre ? -1 : 1));
    if (nombre === 'article') enFicha = Math.max(0, enFicha + (cierre ? -1 : 1));
    if (cierre) continue;
    if (nombre === 'a' && enlaces.length < MAX_ENLACES) {
      const href = /\shref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/i.exec(html.slice(abre, Math.min(fin, abre + MAX_ETIQUETA)));
      const valor = href?.[1] ?? href?.[2] ?? href?.[3];
      if (valor) enlaces.push(sinEntidadesHtml(valor.trim()));
    }
    if (SIN_TEXTO.has(nombre) && html[fin - 1] !== '/') {
      const hasta = bajo.indexOf(`</${nombre}`, i);
      if (hasta < 0) break;
      if (nombre === 'title' && !titulo) titulo = sinEntidadesHtml(html.slice(i, Math.min(hasta, i + 300))).replace(/\s+/g, ' ').trim();
      const sale = html.indexOf('>', hasta);
      if (sale < 0) break;
      i = sale + 1;
    }
  }
  cerrar();
  return { titulo: titulo.slice(0, 120), lineas, marco, enlaces };
}
