import { describe, it, expect } from 'vitest';
import { actualizarAhora } from './pwa-update.service';

describe('actualizarAhora', () => {
  it('recién abierta: se actualiza al instante', () => {
    expect(actualizarAhora(5_000)).toBe(true);
  });

  it('usándola: espera, para no perder lo que se está llenando', () => {
    expect(actualizarAhora(5 * 60_000)).toBe(false);
    expect(actualizarAhora(Infinity, 30_000)).toBe(false);
  });

  it('al volver después de 10 minutos o más: se actualiza', () => {
    expect(actualizarAhora(Infinity, 10 * 60_000)).toBe(true);
  });
});
