import { describe, it, expect } from 'vitest';
import { hojasDeCopia, cuentaDeCopia, nombreDeCopia, ICopiaEmpresa } from './copia-empresa';

const copia: ICopiaEmpresa = {
  formato: 'copia-empresa-1',
  exportado_en: '2026-12-09T15:00:00Z',
  empresa: { id: 'VDC', nombre_comercial: 'VIRGEN DEL CARMEN', ruc: '10215770635' },
  cotizaciones: [
    { folio: 'C-1', fecha: '2026-12-01', total: 160, items: [{ sku: 'P1', descripcion: 'Agua', unidad: 'm3', cantidad: 10, precio_unitario: 16, subtotal: 160 }] },
    { folio: 'C-2', fecha: '2026-12-02', total: 0, items: [] },
  ],
  ventas: [],
  clientes: [{ id: 1, telefono: '999', nombre_razon_social: 'ACME' }, { id: 2, nombre_razon_social: 'B', correo: 'b@x.pe' }],
};

describe('hojasDeCopia', () => {
  const hojas = hojasDeCopia(copia);

  it('resumen y ficha primero; solo hojas con datos', () => {
    expect(hojas.map(h => h.nombre)).toEqual(['Resumen', 'Empresa', 'Cotizaciones', 'Ítems de cotizaciones', 'Clientes']);
  });

  it('las cotizaciones sin la columna de ítems, y los ítems uno por fila', () => {
    expect(hojas[2].filas[0]).toEqual(['folio', 'fecha', 'total']);
    expect(hojas[3].filas).toEqual([
      ['folio', 'fecha', 'codigo', 'descripcion', 'unidad', 'cantidad', 'precio_unitario', 'subtotal'],
      ['C-1', '2026-12-01', 'P1', 'Agua', 'm3', 10, 16, 160],
    ]);
  });

  it('lo importante primero y todas las columnas aunque no todas las filas las tengan', () => {
    expect(hojas[4].filas).toEqual([
      ['nombre_razon_social', 'telefono', 'correo', 'id'],
      ['ACME', '999', undefined, 1],
      ['B', undefined, 'b@x.pe', 2],
    ]);
  });

  it('el resumen cuenta cada cosa', () => {
    expect(cuentaDeCopia(copia).slice(0, 2)).toEqual([['Cotizaciones', 2], ['Ventas', 0]]);
    expect(hojas[0].filas[2]).toEqual(['Código', 'VDC']);
  });
});

describe('nombreDeCopia', () => {
  it('usa el día de Lima', () => {
    expect(nombreDeCopia('VDC', 'xlsx', new Date('2026-12-10T03:00:00Z'))).toBe('copia-VDC-2026-12-09.xlsx');
  });
});
