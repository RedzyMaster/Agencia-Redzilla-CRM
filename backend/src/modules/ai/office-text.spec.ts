import { describe, expect, it } from 'vitest';
import { zip } from '../../../test/zip-de-prueba.js';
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
