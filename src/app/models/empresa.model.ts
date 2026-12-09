// src/app/models/empresa.model.ts
import { ModoIgv, Moneda, RolEmpresa } from './types';

export interface IEmpresa {
  id: string;
  nombre_comercial: string;
  razon_social?: string;
  ruc: string;
  color: string;
  direccion?: string;
  telefonos?: string;
  correo?: string;
  ruta_logo?: string;
  ruta_firma?: string;
  icono?: string;
  bg_class?: string;
  text_class?: string;
  border_hover?: string;
  activa?: boolean;
  contacto_aprobacion?: string;
  mostrar_cuentas?: boolean;
  prefijo?: string;
  fecha_creacion?: string;
  fecha_actualizacion?: string;
  usuario_creacion?: string;
  usuario_actualizacion?: string;
  /** Opciones de "lugar de entrega" de esta empresa; vacía = no se usa. */
  lugares_entrega?: string[];
  /** Modo de IGV con el que abre una cotización nueva de esta empresa. */
  modo_igv?: ModoIgv;
  /** Lo que esta empresa tiene activado; lo decide el administrador general. */
  modulos?: string[];
  /** Con cuántos m³ abre una salida de un volquete del que no se sabe la capacidad. */
  capacidad_volquete_m3?: number;
  // Relación cargada por separado desde tabla cuentas_bancarias
  cuentas_bancarias?: ICuentaBancaria[];
  /** Rol del usuario actual en esta empresa (no es columna: viene de usuario_empresa). */
  mi_rol?: RolEmpresa;
}

export interface ICuentaBancaria {
  id?: string;
  empresa_id?: string;
  banco: string;
  tipo_cuenta: string;
  moneda: Moneda;
  numero: string;
  cci?: string;
  titular?: string;
  activa?: boolean;
  orden?: number;
  created_at?: string;
}

// ── Tipos para el formulario de empresa ──────────────────────

export interface EmpresaFormData {
  id: string;
  nombre_comercial: string;
  razon_social?: string;
  ruc?: string;
  color: string;
  direccion?: string;
  telefonos?: string;
  correo?: string;
  ruta_logo?: string;
  ruta_firma?: string;
  activa?: boolean;
  cuentas_bancarias: ICuentaBancaria[];
  contacto_aprobacion?: string;
  mostrar_cuentas?: boolean;
  prefijo?: string;
  modulos?: string[];
  capacidad_volquete_m3?: number;
}

export interface EmpresaValidationError {
  campo: string;
  mensaje: string;
  severidad: 'error' | 'warning' | 'info';
}

export interface EmpresaFormState {
  cargando: boolean;
  guardando: boolean;
  errores: EmpresaValidationError[];
  dirty: boolean;
}
/** Lo que se borraría con una empresa (admin_resumen_empresa). */
export interface IResumenEmpresa {
  cotizaciones: number;
  ventas: number;
  pagos: number;
  salidas: number;
  clientes: number;
  productos: number;
  usuarios: number;
}

const NOMBRES_RESUMEN: Record<keyof IResumenEmpresa, [string, string]> = {
  cotizaciones: ['cotización', 'cotizaciones'],
  ventas: ['venta', 'ventas'],
  pagos: ['pago', 'pagos'],
  salidas: ['salida de cantera', 'salidas de cantera'],
  clientes: ['cliente', 'clientes'],
  productos: ['producto', 'productos'],
  usuarios: ['acceso de usuario', 'accesos de usuario'],
};

/** "58 cotizaciones", "1 venta"…: solo lo que hay, en este orden. */
export function queSeBorra(resumen: IResumenEmpresa | null | undefined): string[] {
  if (!resumen) return [];
  return (Object.keys(NOMBRES_RESUMEN) as (keyof IResumenEmpresa)[])
    .filter(k => Number(resumen[k]) > 0)
    .map(k => `${resumen[k]} ${NOMBRES_RESUMEN[k][Number(resumen[k]) === 1 ? 0 : 1]}`);
}

/** El código escrito coincide con el de la empresa, sin importar mayúsculas ni espacios. */
export function confirmaBorrado(codigo: string | null | undefined, escrito: string | null | undefined): boolean {
  const c = (codigo ?? '').trim().toUpperCase();
  return !!c && (escrito ?? '').trim().toUpperCase() === c;
}

/**
 * La dirección en una sola línea. Se guarda con "\n" escrito (dos caracteres)
 * para partirla en el PDF; aquí se muestra con " · ".
 */
export function direccionEnUnaLinea(direccion: string | null | undefined): string {
  return (direccion ?? '')
    .replace(/\\n/g, '\n')
    .split('\n')
    .map(l => l.trim())
    .filter(Boolean)
    .join(' · ');
}
