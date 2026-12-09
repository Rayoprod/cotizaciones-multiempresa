import { describe, it, expect } from 'vitest';
import { crc32, columna, escaparXml, nombresDeHoja, textoDeCelda, crearZip, crearXlsx } from './excel';

describe('excel', () => {
  it('crc32 da el valor estándar', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
  });

  it('nombra las columnas como Excel', () => {
    expect([0, 25, 26, 27, 701, 702].map(columna)).toEqual(['A', 'Z', 'AA', 'AB', 'ZZ', 'AAA']);
  });

  it('escapa el XML y quita caracteres de control', () => {
    expect(escaparXml('W&M <"x">\u0001')).toBe('W&amp;M &lt;&quot;x&quot;&gt;');
  });

  it('nombres de hoja válidos, cortos y sin repetir', () => {
    expect(nombresDeHoja(['Ventas', 'ventas', 'a/b', '', 'x'.repeat(40)]))
      .toEqual(['Ventas', 'ventas 2', 'a b', 'Hoja 4', 'x'.repeat(31)]);
  });

  it('Sí/No para booleanos y JSON para objetos', () => {
    expect(textoDeCelda(true)).toBe('Sí');
    expect(textoDeCelda(['a'])).toBe('["a"]');
    expect(textoDeCelda('hola')).toBe('hola');
  });

  it('el zip lleva sus firmas y la cantidad de archivos', () => {
    const zip = crearZip([['a.txt', 'hola'], ['ñ/b.xml', '<x/>']]);
    const v = new DataView(zip.buffer);
    expect(v.getUint32(0, true)).toBe(0x04034b50);
    const fin = zip.length - 22;
    expect(v.getUint32(fin, true)).toBe(0x06054b50);
    expect(v.getUint16(fin + 10, true)).toBe(2);
  });

  it('crea un xlsx con una hoja por cada una pedida', async () => {
    const blob = crearXlsx([{ nombre: 'Uno', filas: [['a', 'b'], [1, 'x']] }, { nombre: 'Dos', filas: [['c']] }]);
    expect(blob.type).toContain('spreadsheetml');
    const texto = new TextDecoder().decode(new Uint8Array(await blob.arrayBuffer()));
    expect(texto).toContain('xl/worksheets/sheet2.xml');
    expect(texto).toContain('<sheet name="Dos" sheetId="2" r:id="rId2"/>');
    expect(texto).toContain('<c r="A2"><v>1</v></c>');
  });
});
