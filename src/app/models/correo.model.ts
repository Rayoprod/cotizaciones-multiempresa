/**
 * Correos de las cuentas. Tienen que ser reales: por ahí llega el enlace para
 * recuperar la contraseña.
 *
 * Es la misma regla que aplican en la BD admin_crear_usuario() y
 * admin_cambiar_correo() (correo_valido() y correo_parece_inventado(), en
 * 20261208010000_correos_reales.sql): si cambia aquí, cambia allá.
 */

/** Dominios que no son de nadie que use la app: se ponían para salir del paso. */
export const DOMINIOS_INVENTADOS: readonly string[] = [
  'admin.com', 'user.com', 'usuario.com', 'usuarios.com',
  'example.com', 'example.net', 'example.org', 'ejemplo.com',
  'test.com', 'prueba.com', 'pruebas.com', 'correo.com', 'empresa.com', 'demo.com'
];

/** Terminaciones reservadas que nunca reciben correo. */
const TERMINACIONES_RESERVADAS = ['.test', '.example', '.invalid', '.localhost', '.local'];

const FORMATO_CORREO = /^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/;

export function normalizarCorreo(correo: string | null | undefined): string {
  return String(correo ?? '').trim().toLowerCase();
}

export function esCorreoValido(correo: string | null | undefined): boolean {
  return FORMATO_CORREO.test(normalizarCorreo(correo));
}

export function correoPareceInventado(correo: string | null | undefined): boolean {
  const c = normalizarCorreo(correo);
  const dominio = c.split('@')[1] ?? '';
  return DOMINIOS_INVENTADOS.includes(dominio) || TERMINACIONES_RESERVADAS.some(t => dominio.endsWith(t));
}

/** Qué le falta a un correo para poder usarse en una cuenta, en palabras; null si sirve. */
export function problemaDelCorreo(correo: string | null | undefined): string | null {
  if (!normalizarCorreo(correo)) return 'Escribe el correo.';
  if (!esCorreoValido(correo)) return 'Ese correo no está bien escrito.';
  if (correoPareceInventado(correo)) {
    return 'Ese correo parece inventado. Usa uno que la persona revise: por ahí le llegará el enlace para recuperar su contraseña.';
  }
  return null;
}
