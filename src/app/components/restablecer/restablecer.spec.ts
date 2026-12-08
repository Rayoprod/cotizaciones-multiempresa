import { describe, it, expect } from 'vitest';
import { mensajeDeErrorAuth, problemaDeContrasena } from './restablecer';

describe('contraseña nueva', () => {
  it('pide escribirla, un largo mínimo y que coincidan', () => {
    expect(problemaDeContrasena('', '')).toBe('Escribe la contraseña nueva.');
    expect(problemaDeContrasena('corta', 'corta')).toBe('Usa al menos 8 caracteres.');
    expect(problemaDeContrasena('larga-y-buena', 'larga-y-buen')).toBe('Las dos contraseñas no son iguales.');
    expect(problemaDeContrasena('larga-y-buena', 'larga-y-buena')).toBeNull();
  });
});

describe('errores de Supabase Auth en palabras', () => {
  it('traduce los que la persona puede resolver', () => {
    expect(mensajeDeErrorAuth({ code: 'same_password', status: 422 })).toContain('distinta de la anterior');
    expect(mensajeDeErrorAuth({ code: 'weak_password', status: 422 })).toContain('fácil de adivinar');
    expect(mensajeDeErrorAuth({ code: 'session_not_found', status: 403 })).toContain('venció');
    expect(mensajeDeErrorAuth({ code: 'over_email_send_rate_limit', status: 429 })).toContain('Espera unos minutos');
    expect(mensajeDeErrorAuth({ code: 'email_address_not_authorized', status: 400 })).toContain('todavía no puede enviar correos');
  });

  it('sin respuesta del servidor habla de la conexión', () => {
    expect(mensajeDeErrorAuth({ message: 'Failed to fetch' })).toContain('conexión');
    expect(mensajeDeErrorAuth({ status: 503 })).toContain('conexión');
  });

  it('lo demás, un mensaje general', () => {
    expect(mensajeDeErrorAuth({ code: 'otra_cosa', status: 400 })).toBe('No se pudo completar. Inténtalo de nuevo.');
  });
});
