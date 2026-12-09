import type { IHoja } from '../services/excel';

type Fila = Record<string, unknown>;

/** Lo que devuelve admin_exportar_empresa(). */
export interface ICopiaEmpresa {
  formato: string;
  exportado_en: string;
  empresa: Fila;
  [tabla: string]: unknown;
}

/** Tablas de la copia, en el orden y con el nombre de hoja que se ve en Excel. */
const TABLAS: [string, string][] = [
  ['cotizaciones', 'Cotizaciones'],
  ['ventas', 'Ventas'],
  ['venta_items', 'Ítems de ventas'],
  ['pagos', 'Pagos'],
  ['venta_comprobantes', 'Comprobantes'],
  ['venta_cambios', 'Cambios de ventas'],
  ['salidas', 'Salidas de cantera'],
  ['clientes', 'Clientes'],
  ['productos', 'Productos'],
  ['cuentas_bancarias', 'Cuentas bancarias'],
  ['vehiculos', 'Vehículos'],
  ['maquinaria', 'Maquinaria'],
  ['lecturas_horometro', 'Lecturas de horómetro'],
  ['usuarios', 'Usuarios con acceso'],
  ['folios_documentos', 'Folios'],
  ['folios_empresas', 'Folios (antiguos)'],
];

/** Columnas que van primero en cada hoja; el resto sigue detrás. */
const PRIMERO: Record<string, string[]> = {
  cotizaciones: ['folio', 'fecha', 'estado', 'cliente_nombre', 'cliente_documento', 'subtotal', 'igv', 'total', 'vendedor_nombre'],
  ventas: ['folio', 'fecha', 'estado', 'estado_entrega', 'cliente_nombre', 'cliente_documento', 'total', 'pagado', 'saldo', 'condicion_pago', 'vence_el'],
  venta_items: ['venta_id', 'orden', 'sku', 'descripcion', 'unidad', 'cantidad', 'precio_unitario', 'importe', 'entregado'],
  pagos: ['fecha', 'monto', 'metodo', 'referencia', 'nota', 'anulado'],
  venta_comprobantes: ['fecha', 'tipo', 'numero', 'monto', 'archivo_nombre', 'anulado'],
  venta_cambios: ['fecha', 'tipo', 'detalle', 'motivo', 'usuario_nombre'],
  salidas: ['fecha', 'folio_venta', 'cliente', 'material', 'cantidad', 'unidad', 'placa', 'chofer', 'guia', 'estado'],
  clientes: ['nombre_razon_social', 'documento_identidad', 'telefono', 'correo', 'direccion'],
  productos: ['codigo_sku', 'descripcion', 'unidad', 'precio_unitario_base'],
  cuentas_bancarias: ['banco', 'tipo_cuenta', 'moneda', 'numero', 'cci', 'titular', 'activa'],
  vehiculos: ['placa', 'capacidad_m3', 'propietario', 'chofer', 'activo'],
  maquinaria: ['codigo', 'nombre', 'tipo', 'marca', 'modelo', 'placa', 'estado'],
  usuarios: ['email', 'nombre', 'rol', 'activo', 'desde'],
};

function filasDe(copia: ICopiaEmpresa, tabla: string): Fila[] {
  const v = copia[tabla];
  return Array.isArray(v) ? (v as Fila[]) : [];
}

/** Encabezados: todas las claves, en el orden en que aparecen. */
function tabla(filas: Fila[], sin: string[] = [], primero: string[] = []): unknown[][] {
  const claves: string[] = primero.filter(k => filas.some(f => k in f));
  for (const f of filas) for (const k of Object.keys(f)) if (!sin.includes(k) && !claves.includes(k)) claves.push(k);
  return [claves, ...filas.map(f => claves.map(k => f[k]))];
}

/** Los ítems de cada cotización, uno por fila (en la BD van dentro de la cotización). */
function itemsDeCotizaciones(cotizaciones: Fila[]): unknown[][] {
  const filas: unknown[][] = [['folio', 'fecha', 'codigo', 'descripcion', 'unidad', 'cantidad', 'precio_unitario', 'subtotal']];
  for (const c of cotizaciones) {
    const items = Array.isArray(c['items']) ? (c['items'] as Fila[]) : [];
    for (const i of items) {
      filas.push([c['folio'], c['fecha'], i['sku'], i['descripcion'], i['unidad'], i['cantidad'], i['precio_unitario'], i['subtotal']]);
    }
  }
  return filas;
}

/** Cuántas filas hay de cada cosa, para el resumen y para revisar la copia. */
export function cuentaDeCopia(copia: ICopiaEmpresa): [string, number][] {
  return TABLAS.map(([t, nombre]) => [nombre, filasDe(copia, t).length]);
}

/** La copia en hojas de Excel: resumen, ficha de la empresa y una hoja por tabla con datos. */
export function hojasDeCopia(copia: ICopiaEmpresa): IHoja[] {
  const e = copia.empresa ?? {};
  const resumen: unknown[][] = [
    ['Dato', 'Valor'],
    ['Empresa', e['nombre_comercial']],
    ['Código', e['id']],
    ['RUC', e['ruc']],
    ['Copia del', copia.exportado_en],
    ['', ''],
    ...cuentaDeCopia(copia),
  ];
  const ficha: unknown[][] = [['Campo', 'Valor'], ...Object.entries(e)];

  const hojas: IHoja[] = [
    { nombre: 'Resumen', filas: resumen },
    { nombre: 'Empresa', filas: ficha },
  ];

  for (const [t, nombre] of TABLAS) {
    const filas = filasDe(copia, t);
    if (!filas.length) continue;
    if (t === 'cotizaciones') {
      hojas.push({ nombre, filas: tabla(filas, ['items'], PRIMERO[t]) });
      const items = itemsDeCotizaciones(filas);
      if (items.length > 1) hojas.push({ nombre: 'Ítems de cotizaciones', filas: items });
    } else {
      hojas.push({ nombre, filas: tabla(filas, [], PRIMERO[t]) });
    }
  }
  return hojas;
}

/** copia-VDC-2026-12-09.xlsx */
export function nombreDeCopia(codigo: string, extension: 'xlsx' | 'json', hoy = new Date()): string {
  const dia = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima' }).format(hoy);
  return `copia-${codigo}-${dia}.${extension}`;
}
