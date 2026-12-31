import { inflateRawSync } from 'node:zlib';

/**
 * El texto de un Word (.docx) o un Excel (.xlsx), sin IA: por dentro son un zip con XML. Lo sube cualquiera,
 * así que todo lo que se abre tiene tope (una bomba de zip no puede frenar ni llenar el servidor).
 */

const MAX_DESCOMPRIMIDO = 20 * 1024 * 1024;
const MAX_ENTRADAS = 1000;

export class OfficeIlegible extends Error {}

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
  return {
    nombres: () => [...entradas.keys()],
    leer(nombre: string): string | null {
      const e = entradas.get(nombre);
      if (!e) return null;
      const crudo = b.subarray(e.inicio, e.inicio + e.comprimido);
      if (e.metodo !== 0 && e.metodo !== 8) throw new OfficeIlegible('compresión desconocida');
      const suelto = e.metodo === 0 ? crudo : inflateRawSync(crudo, { maxOutputLength: Math.max(1, libre) });
      libre -= suelto.length;
      if (libre < 0) throw new OfficeIlegible('pesa demasiado abierto');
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

/** El texto de todas las etiquetas `<t>` de un trozo. */
const textos = (xml: string) => [...xml.matchAll(/<(?:\w+:)?t(?:\s[^<>]*)?>([^<]*)<\//g)].map((m) => sinEntidades(m[1])).join('');
const atributo = (etiqueta: string, nombre: string) => new RegExp(`\\s${nombre}="([^"]*)"`).exec(etiqueta)?.[1];

function deWord(zip: ReturnType<typeof abrir>): string {
  const xml = zip.leer('word/document.xml');
  if (xml === null) throw new OfficeIlegible('no es un Word');
  // Se parte por piezas: texto, tabulador, salto, fin de párrafo y fin de celda. En una tabla, las celdas van en la misma línea.
  const piezas = xml.match(/<w:t(?:\s[^<>]*)?>[^<]*<\/w:t>|<w:tab\/>|<w:br\/>|<\/w:p>|<\/w:tc>|<\/w:tr>|<w:tc>/g) ?? [];
  let salida = '';
  let enCelda = false;
  for (const p of piezas) {
    if (p === '<w:tc>') enCelda = true;
    else if (p === '</w:tc>') {
      enCelda = false;
      salida += ' | ';
    } else if (p === '</w:p>') salida += enCelda ? ' ' : '\n';
    else if (p === '</w:tr>' || p === '<w:br/>') salida += '\n';
    else if (p === '<w:tab/>') salida += '\t';
    else salida += textos(p);
  }
  return salida.replace(/ +\| /g, ' | ').replace(/ \| \n/g, '\n');
}

/** Los formatos de número de Excel que cambian lo que se lee: fechas y porcentajes. */
function formatos(estilos: string | null): ('fecha' | 'porciento' | null)[] {
  if (!estilos) return [];
  const propios = new Map((estilos.match(/<numFmt\s[^<>]*>/g) ?? []).map((t) => [atributo(t, 'numFmtId'), sinEntidades(atributo(t, 'formatCode') ?? '')]));
  const celdas = /<cellXfs[^<>]*>([\s\S]*?)<\/cellXfs>/.exec(estilos)?.[1] ?? '';
  return (celdas.match(/<xf\s[^<>]*>/g) ?? []).map((t) => {
    const id = Number(atributo(t, 'numFmtId') ?? 0);
    const codigo = propios.get(String(id))?.replace(/"[^"]*"|\[[^\]]*\]|\\./g, '') ?? '';
    if (id === 9 || id === 10 || codigo.includes('%')) return 'porciento';
    return (id >= 14 && id <= 17) || id === 22 || /[yd]/i.test(codigo) ? 'fecha' : null;
  });
}

function numero(valor: string, formato: 'fecha' | 'porciento' | null | undefined): string {
  const n = Number(valor);
  if (!Number.isFinite(n)) return valor;
  if (formato === 'porciento') return `${Number((n * 100).toFixed(4))}%`;
  // Excel cuenta los días desde el 30/12/1899.
  if (formato === 'fecha' && n > 0 && n < 2_958_466) return new Date(Date.UTC(1899, 11, 30) + Math.floor(n) * 86_400_000).toISOString().slice(0, 10);
  // Sin la cola de decimales del cálculo interno (0.1+0.2).
  return String(Number(n.toPrecision(15)));
}

function deExcel(zip: ReturnType<typeof abrir>): string {
  const libro = zip.leer('xl/workbook.xml');
  if (libro === null) throw new OfficeIlegible('no es un Excel');
  const compartidos = (zip.leer('xl/sharedStrings.xml')?.match(/<si>[\s\S]*?<\/si>/g) ?? []).map((si) => textos(si.replace(/<rPh[\s\S]*?<\/rPh>/g, '')));
  const estilo = formatos(zip.leer('xl/styles.xml'));
  const rutas = new Map((zip.leer('xl/_rels/workbook.xml.rels')?.match(/<Relationship\s[^<>]*>/g) ?? []).map((r) => [atributo(r, 'Id'), atributo(r, 'Target') ?? '']));

  const hojas = (libro.match(/<sheet\s[^<>]*>/g) ?? []).map((s, i) => {
    // Las hojas ocultas suelen ser borradores o costos: no se aprenden.
    if (/\sstate="(?:hidden|veryHidden)"/.test(s)) return '';
    const destino = rutas.get(atributo(s, 'r:id')) ?? `worksheets/sheet${i + 1}.xml`;
    const xml = zip.leer(destino.startsWith('/') ? destino.slice(1) : `xl/${destino}`) ?? '';
    const filas = (xml.match(/<row[\s>][\s\S]*?<\/row>/g) ?? []).map((fila) =>
      [...fila.matchAll(/<c(\s[^<>]*?)?(?:\/>|>([\s\S]*?)<\/c>)/g)]
        .map(([, atributos = '', dentro = '']) => {
          const tipo = atributo(atributos, 't');
          if (tipo === 'inlineStr') return textos(dentro);
          const v = /<v>([^<]*)<\/v>/.exec(dentro)?.[1];
          if (v === undefined) return '';
          if (tipo === 's') return compartidos[Number(v)] ?? '';
          if (tipo === 'b') return v === '1' ? 'sí' : 'no';
          if (tipo === 'str' || tipo === 'e') return sinEntidades(v);
          return numero(v, estilo[Number(atributo(atributos, 's') ?? 0)]);
        })
        .filter((c) => c.trim())
        .join(' | '),
    );
    const contenido = filas.filter(Boolean).join('\n');
    return contenido ? `Hoja «${sinEntidades(atributo(s, 'name') ?? String(i + 1))}»:\n${contenido}` : '';
  });
  return hojas.filter(Boolean).join('\n\n');
}

export const WORD = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
export const EXCEL = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export function textoDeOffice(mimeType: string, data: Uint8Array): string {
  const zip = abrir(data);
  return (mimeType === WORD ? deWord(zip) : deExcel(zip)).trim();
}
