import { describe, expect, it } from 'vitest';
import { zip, zipCrudo } from '../../../test/zip-de-prueba.js';
import { EXCEL, textoDeOffice, WORD } from './office-text.js';

const p = (t: string) => `<w:p><w:r><w:t xml:space="preserve">${t}</w:t></w:r></w:p>`;
const word = (cuerpo: string) => zip({ 'word/document.xml': `<w:document><w:body>${cuerpo}</w:body></w:document>` });

describe('Texto de un Word', () => {
  it('saca los párrafos y las tablas, con las celdas en la misma línea', () => {
    const tabla = `<w:tbl><w:tr><w:tc>${p('Corte')}</w:tc><w:tc>${p('$25.000')}</w:tc></w:tr></w:tbl>`;
    expect(textoDeOffice(WORD, word(`${p('Precios &amp; horarios')}${tabla}`))).toBe('Precios & horarios\nCorte | $25.000');
  });

  it('también si las partes van sin comprimir', () => {
    expect(textoDeOffice(WORD, zip({ 'word/document.xml': `<w:body>${p('Hola')}</w:body>` }, false))).toBe('Hola');
  });
});

describe('Texto de un Excel', () => {
  const libro = (extra: Record<string, string> = {}) =>
    zip({
      'xl/workbook.xml': '<workbook><sheets><sheet name="Precios" sheetId="1" r:id="rId1"/><sheet name="Costos" sheetId="2" state="hidden" r:id="rId2"/></sheets></workbook>',
      'xl/_rels/workbook.xml.rels': '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Target="worksheets/sheet2.xml"/></Relationships>',
      'xl/sharedStrings.xml': '<sst><si><t>Servicio</t></si><si><r><t>Cor</t></r><r><t>te</t></r></si></sst>',
      'xl/styles.xml': '<styleSheet><cellXfs count="3"><xf numFmtId="0"/><xf numFmtId="14"/><xf numFmtId="9"/></cellXfs></styleSheet>',
      'xl/worksheets/sheet1.xml':
        '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="inlineStr"><is><t>Precio</t></is></c></row>' +
        '<row r="2"><c r="A2" t="s"><v>1</v></c><c r="B2"><v>25000</v></c><c r="C2" s="1"><v>46387</v></c><c r="D2" s="2"><v>0.15</v></c><c r="E2" t="str"><f>A1&amp;B1</f><v>ok</v></c><c r="F2"/></row></sheetData></worksheet>',
      'xl/worksheets/sheet2.xml': '<worksheet><sheetData><row r="1"><c r="A1"><v>999</v></c></row></sheetData></worksheet>',
      ...extra,
    });

  it('lee cada fila con sus valores, fechas y porcentajes, y deja fuera las hojas ocultas', () => {
    expect(textoDeOffice(EXCEL, libro())).toBe('Hoja «Precios»:\nServicio | Precio\nCorte | 25000 | 2026-12-31 | 15% | ok');
  });
});

describe('Un archivo que no se deja abrir', () => {
  it.each([
    ['no es un zip', new TextEncoder().encode('hola')],
    ['un zip que no es un Word', zip({ 'otra.txt': 'x' })],
    ['una bomba: abierto pesa demasiado', zip({ 'word/document.xml': Buffer.alloc(21 * 1024 * 1024, 'a') })],
  ])('%s: falla sin colgarse', (_caso, data) => {
    expect(() => textoDeOffice(WORD, data)).toThrow();
  });
});

describe('Excel con huecos, horas y prefijos', () => {
  const hoja = (celdas: string, extra: Record<string, string> = {}) =>
    zip({ 'xl/workbook.xml': '<x:workbook><x:sheets><x:sheet name="H" sheetId="1"/></x:sheets></x:workbook>', 'xl/worksheets/sheet1.xml': `<x:worksheet><x:sheetData>${celdas}</x:sheetData></x:worksheet>`, ...extra });
  const t = (ref: string, v: string) => `<x:c r="${ref}" t="inlineStr"><x:is><x:t>${v}</x:t></x:is></x:c>`;

  it('una celda vacía no corre los precios de columna', () => {
    const data = hoja(`<x:row>${t('A1', 'Tour')}${t('B1', 'Adulto')}${t('C1', 'Niño')}</x:row><x:row>${t('A2', 'Isla')}${t('C2', '50000')}</x:row>`);
    expect(textoDeOffice(EXCEL, data)).toBe('Hoja «H»:\nTour | Adulto | Niño\nIsla |  | 50000');
  });

  it('una moneda con «s» no se toma por hora', () => {
    const data = hoja('<x:row><x:c r="A1" s="1"><x:v>50000</x:v></x:c></x:row>', { 'xl/styles.xml': '<styleSheet><numFmts><numFmt numFmtId="164" formatCode="Bs #,##0"/></numFmts><cellXfs><xf numFmtId="0"/><xf numFmtId="164"/></cellXfs></styleSheet>' });
    expect(textoDeOffice(EXCEL, data)).toBe('Hoja «H»:\n50000');
  });

  it('las guías de pronunciación no se aprenden', () => {
    const data = hoja('<x:row><x:c t="s"><x:v>0</x:v></x:c></x:row>', { 'xl/sharedStrings.xml': '<sst><si><t>Tokio</t><rPh sb="0" eb="1"><t>to</t></rPh><rPh sb="1" eb="2"><t>kyo</t></rPh></si></sst>' });
    expect(textoDeOffice(EXCEL, data)).toBe('Hoja «H»:\nTokio');
  });

  it('las horas se leen como horas', () => {
    const data = hoja('<x:row><x:c r="A1" s="1"><x:v>0.3333333333333333</x:v></x:c><x:c r="B1" s="2"><x:v>1.5</x:v></x:c></x:row>', {
      'xl/styles.xml': '<styleSheet><numFmts><numFmt numFmtId="164" formatCode="[h]:mm"/></numFmts><cellXfs><xf numFmtId="0"/><xf numFmtId="20"/><xf numFmtId="164"/></cellXfs></styleSheet>',
    });
    expect(textoDeOffice(EXCEL, data)).toBe('Hoja «H»:\n8:00 | 36:00');
  });

  it('un texto repetido en miles de celdas no llena la memoria', () => {
    const data = hoja(`<x:row>${'<x:c t="s"><x:v>0</x:v></x:c>'.repeat(3000)}</x:row>`, { 'xl/sharedStrings.xml': `<sst><si><t>${'a'.repeat(100_000)}</t></si></sst>` });
    expect(textoDeOffice(EXCEL, data).length).toBeLessThan(100_000);
  });
});

describe('XML hostil: no frena el servidor', () => {
  const excel = (partes: Record<string, string>) => zip({ 'xl/workbook.xml': '<sheets><sheet name="H" sheetId="1"/></sheets>', ...partes });
  const MUCHO = 2_000_000;
  const veces = (s: string) => s.repeat(Math.ceil(MUCHO / s.length));

  it('miles de hojas que apuntan a la misma parte hueca', () => {
    // Bloques vacíos de deflate: varios MB comprimidos que abiertos no son nada, así que el tope de tamaño no los ve.
    const hueca = Buffer.alloc(4 * 1024 * 1024);
    for (let i = 0; i + 5 <= hueca.length; i += 5) hueca.set([0x00, 0x00, 0x00, 0xff, 0xff], i);
    hueca.set([0x01, 0x00, 0x00, 0xff, 0xff], hueca.length - (hueca.length % 5) - 5);
    const data = zipCrudo({ 'xl/workbook.xml': Buffer.from(`<sheets>${'<sheet r:id="a"/>'.repeat(5000)}</sheets>`), 'xl/_rels/workbook.xml.rels': Buffer.from('<Relationship Id="a" Target="h.xml"/>') }, { 'xl/h.xml': hueca });
    const antes = Date.now();
    expect(textoDeOffice(EXCEL, data)).toBe('');
    expect(Date.now() - antes).toBeLessThan(2000);
  });

  it.each([
    ['espacios en un Word', WORD, word(p(' '.repeat(MUCHO)))],
    ['<si> sin cerrar', EXCEL, excel({ 'xl/sharedStrings.xml': veces('<si>') })],
    ['<rPh> sin cerrar', EXCEL, excel({ 'xl/sharedStrings.xml': `<si>${veces('<rPh>')}</si>` })],
    ['<row> sin cerrar', EXCEL, excel({ 'xl/worksheets/sheet1.xml': veces('<row >') })],
    ['<c> sin cerrar', EXCEL, excel({ 'xl/worksheets/sheet1.xml': `<row>${veces('<c >')}</row>` })],
    ['nombres parecidos a <si>', EXCEL, excel({ 'xl/sharedStrings.xml': `${veces('<six')}>` })],
    ['nombres parecidos a <row>', EXCEL, excel({ 'xl/worksheets/sheet1.xml': `${veces('<rowx')}>` })],
    ['nombres parecidos a <cellXfs>', EXCEL, excel({ 'xl/styles.xml': `${veces('<cellXfsx')}>` })],
    ['miles de <rPh> cerrados', EXCEL, excel({ 'xl/sharedStrings.xml': `<si><t>${'a'.repeat(MUCHO / 2)}</t>${veces('<rPh>y</rPh>')}</si>` })],
    ['<cellXfs> sin cerrar', EXCEL, excel({ 'xl/styles.xml': veces('<cellXfs>') })],
    ['un formato de número enorme', EXCEL, excel({ 'xl/styles.xml': `<numFmt numFmtId="164" formatCode="${veces('[')}"/><cellXfs>${'<xf numFmtId="164"/>'.repeat(5000)}</cellXfs>` })],
  ])('%s', (_caso, tipo, data) => {
    const antes = Date.now();
    textoDeOffice(tipo, data);
    expect(Date.now() - antes).toBeLessThan(2000);
  });
});
