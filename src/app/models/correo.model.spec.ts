import { describe, it, expect } from 'vitest';
import { correoPareceInventado, esCorreoValido, normalizarCorreo, problemaDelCorreo } from './correo.model';

describe('correos de las cuentas', () => {
  it('normaliza espacios y mayúsculas', () => {
    expect(normalizarCorreo('  Ana.Quispe@Gmail.COM ')).toBe('ana.quispe@gmail.com');
    expect(normalizarCorreo(null)).toBe('');
  });

  it('acepta correos bien escritos', () => {
    for (const c of ['ana@gmail.com', 'ventas.vdc@empresa.com.pe', 'u20202647@utp.edu.pe', 'a+b@sub.dominio.pe']) {
      expect(esCorreoValido(c), c).toBe(true);
    }
  });

  it('rechaza los mal escritos', () => {
    for (const c of ['ana', 'ana@', '@gmail.com', 'ana@gmail', 'ana gomez@gmail.com', 'ana@@gmail.com', 'ana@gmail.c']) {
      expect(esCorreoValido(c), c).toBe(false);
    }
  });

  it('marca como inventados los dominios de relleno', () => {
    for (const c of ['ryan@admin.com', 'mate@user.com', 'x@example.com', 'x@ejemplo.com', 'x@pruebas.com', 'x@algo.test', 'x@pc.local']) {
      expect(correoPareceInventado(c), c).toBe(true);
    }
  });

  it('no marca dominios reales ni los que solo se parecen', () => {
    for (const c of ['ana@gmail.com', 'ana@hotmail.com', 'ana@outlook.es', 'ana@admin.com.pe', 'ana@miempresa.com', 'ana@superuser.com']) {
      expect(correoPareceInventado(c), c).toBe(false);
    }
  });

  it('dice qué falta, o null si sirve', () => {
    expect(problemaDelCorreo('')).toBe('Escribe el correo.');
    expect(problemaDelCorreo('ana@gmail')).toBe('Ese correo no está bien escrito.');
    expect(problemaDelCorreo('ana@admin.com')).toContain('parece inventado');
    expect(problemaDelCorreo(' Ana@Gmail.com ')).toBeNull();
  });
});
