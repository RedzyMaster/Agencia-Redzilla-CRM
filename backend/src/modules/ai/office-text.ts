import { inflateRawSync } from 'node:zlib';

/**
 * El texto de un Word (.docx) o un Excel (.xlsx), sin IA: por dentro son un zip con XML. Lo sube cualquiera,
 * así que todo lo que se abre tiene tope (una bomba de zip no puede frenar ni llenar el servidor).
 */

const MAX_DESCOMPRIMIDO = 20 * 1024 * 1024;
const MAX_ENTRADAS = 1000;
/** Con esto sobra: el agente aprende mucho menos de cada archivo. Unas pocas celdas repetidas no pueden llenar la memoria. */
const MAX_SALIDA = 20_000;
/** Hasta dónde se respeta la posición de una columna de Excel. */
const MAX_COLUMNAS = 100;
const MAX_HOJAS = 100;

export class OfficeIlegible extends Error {}
export class OfficeDemasiado extends OfficeIlegible {}

type Entrada = { metodo: number; comprimido: number; inicio: number };

/** El índice del final del zip: nombre → dónde está. */
function indice(b: Buffer): Map<string, Entrada> {
  const fin = b.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (fin < 0) throw new OfficeIlegible('no es un zip');
  const total = b.readUInt16LE(fin + 10);
  if (total > MAX_ENTRADAS) throw new OfficeIlegible('demasiadas partes');
  let p = b.readUInt32LE(fin + 16);
  const entradas = new Map<string, Entrada>();
  for (let i = 0; i < total; i++) {
    if (b.readUInt32LE(p) !== 0x02014b50) throw new OfficeIlegible('índice dañado');
    const nombre = b.toString('utf8', p + 46, p + 46 + b.readUInt16LE(p + 28));
    const local = b.readUInt32LE(p + 42);
    if (b.readUInt32LE(local) !== 0x04034b50) throw new OfficeIlegible('parte dañada');
    entradas.set(nombre, { metodo: b.readUInt16LE(p + 10), comprimido: b.readUInt32LE(p + 20), inicio: local + 30 + b.readUInt16LE(local + 26) + b.readUInt16LE(local + 28) });
    p += 46 + b.readUInt16LE(p + 28) + b.readUInt16LE(p + 30) + b.readUInt16LE(p + 32);
  }
  return entradas;
}

function abrir(data: Uint8Array) {
  const b = Buffer.from(data.buffer, data.byteOffset, data.byteLength);
  const entradas = indice(b);
  let libre = MAX_DESCOMPRIMIDO;
  // Cada parte se abre una sola vez: el tope de arriba no ve una que ocupa mucho comprimida y nada abierta.
  const abiertas = new Set<string>();
  return {
    nombres: () => [...entradas.keys()],
    leer(nombre: string): string | null {
      const e = entradas.get(nombre);
      if (!e || abiertas.has(nombre)) return null;
      abiertas.add(nombre);
      const crudo = b.subarray(e.inicio, e.inicio + e.comprimido);
      if (e.metodo !== 0 && e.metodo !== 8) throw new OfficeIlegible('compresión desconocida');
      let suelto: Buffer;
      try {
        suelto = e.metodo === 0 ? crudo : inflateRawSync(crudo, { maxOutputLength: Math.max(1, libre) });
      } catch (error) {
        if ((error as { code?: string }).code === 'ERR_BUFFER_TOO_LARGE') throw new OfficeDemasiado('pesa demasiado abierto');
        throw error;
      }
      libre -= suelto.length;
      if (libre < 0) throw new OfficeDemasiado('pesa demasiado abierto');
      return suelto.toString('utf8');
    },
  };
}

const ENTIDADES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const sinEntidades = (t: string) =>
  t.replace(/&(#x[0-9a-fA-F]{1,6}|#\d{1,7}|amp|lt|gt|quot|apos);/g, (todo, c: string) => {
    if (c[0] !== '#') return ENTIDADES[c];
    const n = c[1] === 'x' ? parseInt(c.slice(2), 16) : Number(c.slice(1));
    return n <= 0x10ffff ? String.fromCodePoint(n) : todo;
  });

/**
 * Lo de dentro de cada `<etiqueta …>…</etiqueta>`, en una sola pasada: el XML es de cualquiera, y una expresión
 * que busque el cierre desde cada apertura tarda horas si no lo hay.
 */
function* bloques(xml: string, etiqueta: string): Generator<{ atributos: string; dentro: string }, undefined> {
  const abre = `<${etiqueta}`;
  const cierra = `</${etiqueta}>`;
  for (let i = xml.indexOf(abre); i >= 0; i = xml.indexOf(abre, i)) {
    const sigue = xml[i + abre.length];
    // `<c` no es `<cols`. Se mira antes de buscar el final: un nombre parecido no puede costar otra pasada.
    if (sigue !== '>' && sigue !== '/' && !/\s/.test(sigue ?? '')) {
      i += abre.length;
      continue;
    }
    const fin = xml.indexOf('>', i);
    if (fin < 0) return;
    const sola = xml[fin - 1] === '/';
    const atributos = xml.slice(i + abre.length, sola ? fin - 1 : fin);
    if (sola) {
      yield { atributos, dentro: '' };
      i = fin + 1;
      continue;
    }
    const hasta = xml.indexOf(cierra, fin + 1);
    if (hasta < 0) return;
    yield { atributos, dentro: xml.slice(fin + 1, hasta) };
    i = hasta + cierra.length;
  }
}

/** Quita los `<rPh …>…</rPh>` juntando lo que hay entre ellos, en una sola pasada. */
function sinGuias(xml: string): string {
  const piezas: string[] = [];
  let desde = 0;
  for (let i = xml.indexOf('<rPh'); i >= 0; i = xml.indexOf('<rPh', desde)) {
    const hasta = xml.indexOf('</rPh>', i);
    if (hasta < 0) break;
    piezas.push(xml.slice(desde, i));
    desde = hasta + '</rPh>'.length;
  }
  piezas.push(xml.slice(desde));
  return piezas.join('');
}

/** Algunos programas escriben `<x:row>`: se quita el prefijo de las etiquetas. */
const sinPrefijos = (xml: string | null) => (xml === null ? null : xml.replace(/<(\/?)[A-Za-z][\w.-]{0,20}:/g, '<$1'));

/** El texto de todas las etiquetas `<t>` de un trozo. */
const textos = (xml: string) => [...xml.matchAll(/<(?:\w+:)?t(?:\s[^<>]*)?>([^<]*)<\//g)].map((m) => sinEntidades(m[1])).join('');
const atributo = (etiqueta: string, nombre: string) => new RegExp(`\\s${nombre}="([^"]*)"`).exec(etiqueta)?.[1];

function deWord(zip: ReturnType<typeof abrir>): string {
  const xml = zip.leer('word/document.xml');
  if (xml === null) throw new OfficeIlegible('no es un Word');
  // Se parte por piezas: texto, tabulador, salto, fin de párrafo y fin de celda. En una tabla, las celdas van en la misma línea.
  const piezas = xml.match(/<w:t(?:\s[^<>]*)?>[^<]*<\/w:t>|<w:tab\/>|<w:br\/>|<\/w:p>|<\/w:tc>|<\/w:tr>|<w:tc>/g) ?? [];
  const lineas: string[] = [];
  let linea = '';
  let celdas: string[] = [];
  let enCelda = false;
  let largo = 0;
  const cerrar = () => {
    lineas.push(linea);
    largo += linea.length + 1;
    linea = '';
  };
  for (const p of piezas) {
    if (largo + linea.length > MAX_SALIDA) break;
    if (p === '<w:tc>') enCelda = true;
    else if (p === '</w:tc>') {
      enCelda = false;
      celdas.push(linea.trim());
      linea = '';
    } else if (p === '</w:tr>') {
      linea = celdas.join(' | ');
      celdas = [];
      cerrar();
    } else if (p === '</w:p>') {
      if (enCelda) linea += ' ';
      else cerrar();
    } else if (p === '<w:br/>') {
      if (enCelda) linea += ' ';
      else cerrar();
    } else if (p === '<w:tab/>') linea += '\t';
    else linea += textos(p).slice(0, MAX_SALIDA);
  }
  if (celdas.length) linea = [...celdas, linea].join(' | ');
  lineas.push(linea);
  return lineas.join('\n');
}

type Formato = 'fecha' | 'fechahora' | 'hora' | 'porciento' | null;

function claseDeFormato(id: number, propio: string | undefined): Formato {
  // Un formato de verdad es corto: recortado, limpiarlo no puede frenar nada.
  const bruto = (propio ?? '').slice(0, 100);
  const codigo = bruto.replace(/"[^"]*"|\[[^\]]*\]|\\./g, '');
  if (id === 9 || id === 10 || codigo.includes('%')) return 'porciento';
  if (id === 22) return 'fechahora';
  if ((id >= 14 && id <= 17) || /[yd]/i.test(codigo)) return /h/i.test(codigo) ? 'fechahora' : 'fecha';
  if ((id >= 18 && id <= 21) || (id >= 45 && id <= 47) || /\[h+\]/i.test(bruto) || /h|ss/i.test(codigo)) return 'hora';
  return /m/i.test(codigo) ? 'fecha' : null;
}

/** Los formatos de número de Excel que cambian lo que se lee: fechas, horas y porcentajes. */
function formatos(estilos: string | null): Formato[] {
  if (!estilos) return [];
  const propios = new Map((estilos.match(/<numFmt\s[^<>]*>/g) ?? []).map((t) => [atributo(t, 'numFmtId'), sinEntidades(atributo(t, 'formatCode') ?? '')]));
  const celdas = bloques(estilos, 'cellXfs').next().value?.dentro ?? '';
  const vistos = new Map<number, Formato>();
  return (celdas.match(/<xf\s[^<>]*>/g) ?? []).map((t: string) => {
    const id = Number(atributo(t, 'numFmtId') ?? 0);
    if (!vistos.has(id)) vistos.set(id, claseDeFormato(id, propios.get(String(id))));
    return vistos.get(id)!;
  });
}

function numero(valor: string, formato: Formato | undefined): string {
  const n = Number(valor);
  if (!Number.isFinite(n)) return valor;
  if (formato === 'porciento') return `${Number((n * 100).toFixed(4))}%`;
  if (formato && n >= 0 && n < 2_958_466) {
    const minutos = Math.round(n * 1440);
    const hora = `${Math.floor(minutos / 60) % 24}:${String(minutos % 60).padStart(2, '0')}`;
    // Una duración de más de un día («[h]:mm») conserva todas sus horas.
    if (formato === 'hora') return `${Math.floor(minutos / 60)}:${String(minutos % 60).padStart(2, '0')}`;
    // Excel cuenta los días desde el 30/12/1899.
    const dia = new Date(Date.UTC(1899, 11, 30) + Math.floor(minutos / 1440) * 86_400_000).toISOString().slice(0, 10);
    return formato === 'fechahora' ? `${dia} ${hora}` : dia;
  }
  // Sin la cola de decimales del cálculo interno (0.1+0.2).
  return String(Number(n.toPrecision(15)));
}

/** La columna de «C7», contando desde cero. */
function columna(ref: string | undefined): number | null {
  const letras = /^[A-Z]{1,3}/.exec(ref ?? '')?.[0];
  if (!letras) return null;
  let n = 0;
  for (let i = 0; i < letras.length; i++) n = n * 26 + letras.charCodeAt(i) - 64;
  return n - 1;
}

function deExcel(zip: ReturnType<typeof abrir>): string {
  const libro = sinPrefijos(zip.leer('xl/workbook.xml'));
  if (libro === null) throw new OfficeIlegible('no es un Excel');
  const compartidos: string[] = [];
  for (const si of bloques(sinPrefijos(zip.leer('xl/sharedStrings.xml')) ?? '', 'si')) {
    // Sin las guías de pronunciación del japonés.
    compartidos.push(textos(sinGuias(si.dentro)).slice(0, MAX_SALIDA));
  }
  const estilo = formatos(sinPrefijos(zip.leer('xl/styles.xml')));
  const rutas = new Map((sinPrefijos(zip.leer('xl/_rels/workbook.xml.rels'))?.match(/<Relationship\s[^<>]*>/g) ?? []).map((r) => [atributo(r, 'Id'), atributo(r, 'Target') ?? '']));

  const valor = (atributos: string, dentro: string) => {
    const tipo = atributo(atributos, 't');
    if (tipo === 'inlineStr') return textos(dentro);
    const v = /<v>([^<]*)<\/v>/.exec(dentro)?.[1];
    if (v === undefined) return '';
    if (tipo === 's') return compartidos[Number(v)] ?? '';
    if (tipo === 'b') return v === '1' ? 'sí' : 'no';
    if (tipo === 'str' || tipo === 'e') return sinEntidades(v);
    return numero(v, estilo[Number(atributo(atributos, 's') ?? 0)]);
  };

  let salida = '';
  let i = 0;
  for (const s of libro.match(/<sheet\s[^<>]*>/g) ?? []) {
    i++;
    if (i > MAX_HOJAS || salida.length > MAX_SALIDA) break;
    // Las hojas ocultas suelen ser borradores o costos: no se aprenden.
    if (/\sstate="(?:hidden|veryHidden)"/.test(s)) continue;
    const destino = rutas.get(atributo(s, 'r:id')) ?? `worksheets/sheet${i}.xml`;
    const xml = sinPrefijos(zip.leer(destino.startsWith('/') ? destino.slice(1) : `xl/${destino}`)) ?? '';
    let contenido = '';
    for (const fila of bloques(xml, 'row')) {
      if (salida.length + contenido.length > MAX_SALIDA) break;
      const celdas: string[] = [];
      let largo = 0;
      for (const celda of bloques(fila.dentro, 'c')) {
        const texto = valor(celda.atributos, celda.dentro).trim();
        if (!texto) continue;
        // Las celdas vacías se conservan: sin ellas un precio pasaría a la columna de al lado.
        const donde = columna(atributo(celda.atributos, 'r'));
        while (donde !== null && celdas.length < Math.min(donde, MAX_COLUMNAS)) celdas.push('');
        celdas.push(texto);
        largo += texto.length;
        if (largo > MAX_SALIDA) break;
      }
      if (celdas.length) contenido += `${celdas.join(' | ')}\n`;
    }
    if (contenido) salida += `Hoja «${sinEntidades(atributo(s, 'name') ?? String(i))}»:\n${contenido}\n`;
  }
  return salida;
}

export const WORD = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
export const EXCEL = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export function textoDeOffice(mimeType: string, data: Uint8Array): string {
  const zip = abrir(data);
  return (mimeType === WORD ? deWord(zip) : deExcel(zip)).trim();
}
