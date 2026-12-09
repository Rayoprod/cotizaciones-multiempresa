import { describe, it, expect } from 'vitest';
import { queSeBorra, confirmaBorrado, direccionEnUnaLinea, IResumenEmpresa } from './empresa.model';

const vacio: IResumenEmpresa = { cotizaciones: 0, ventas: 0, pagos: 0, salidas: 0, clientes: 0, productos: 0, usuarios: 0 };

describe('queSeBorra', () => {
  it('lista solo lo que hay, en singular o plural', () => {
    expect(queSeBorra({ ...vacio, cotizaciones: 58, ventas: 1, clientes: 12 }))
      .toEqual(['58 cotizaciones', '1 venta', '12 clientes']);
  });

  it('nada que borrar o sin resumen: lista vacía', () => {
    expect(queSeBorra(vacio)).toEqual([]);
    expect(queSeBorra(null)).toEqual([]);
  });
});

describe('confirmaBorrado', () => {
  it('acepta el código sin importar mayúsculas ni espacios', () => {
    expect(confirmaBorrado('VDC', '  vdc ')).toBe(true);
    expect(confirmaBorrado('BLOQUETERA_VDC', 'bloquetera_vdc')).toBe(true);
  });

  it('rechaza otro texto, vacío o sin código', () => {
    expect(confirmaBorrado('VDC', 'VD')).toBe(false);
    expect(confirmaBorrado('VDC', 'BLOQUETERA_VDC')).toBe(false);
    expect(confirmaBorrado('VDC', '')).toBe(false);
    expect(confirmaBorrado('', '')).toBe(false);
  });
});

describe('direccionEnUnaLinea', () => {
  it('une las líneas guardadas con "\\n" escrito o saltos reales', () => {
    expect(direccionEnUnaLinea('CALLE LOS SAUCES MZA. 20\\nCHALA - AREQUIPA')).toBe('CALLE LOS SAUCES MZA. 20 · CHALA - AREQUIPA');
    expect(direccionEnUnaLinea('Uno\n\n  Dos  ')).toBe('Uno · Dos');
  });

  it('acepta vacío o null', () => {
    expect(direccionEnUnaLinea(null)).toBe('');
    expect(direccionEnUnaLinea('ICA')).toBe('ICA');
  });
});
