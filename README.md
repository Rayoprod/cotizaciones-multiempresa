# Cotizaciones multiempresa

Aplicación web para emitir cotizaciones en PDF desde varias empresas con un
mismo usuario. Cada empresa tiene su catálogo, cartera de clientes,
cuentas bancarias, logo, firma, lugares de entrega y numeración de folios
propios.
Es el prototipo multiempresa de SIGO-WM.

## Stack

| Capa | Tecnología |
| --- | --- |
| Frontend | Angular 17.3 (componentes standalone, signals, `OnPush`), PrimeNG 17 + PrimeFlex |
| PDF | pdfmake, cargado bajo demanda |
| Backend | Supabase: Postgres con RLS, Auth y Storage |
| Hosting | Vercel (sitio estático + función `api/consulta-documento.ts`) |
| Consulta DNI/RUC | Decolecta, solo desde la función de Vercel |
| Offline | Service worker de Angular (instalable como PWA) |
| Pruebas | Vitest (frontend) y scripts SQL que se deshacen solos (BD) |

## Estructura

```
api/                      Función de Vercel: consulta DNI/RUC con sesión y límite por usuario
scripts/generar-tema.mjs  Genera src/theme/lara-acento.css; volver a correrlo al actualizar PrimeNG
src/app/
  components/             Pantallas (cotizador, historial, ventas, por-cobrar, clientes, productos, empresas, usuarios…)
  guards/                 Acceso por sesión y rol; verifican que la cuenta siga activa
  layout/                 Marco de la app: un solo menú lateral para todos los roles
  models/                 Tipos y lógica pura (p. ej. cálculo de totales)
  services/               Supabase, sesión, PDF, imágenes, consulta DNI/RUC, PWA
supabase/
  migrations/             Cambios de esquema, en orden de aplicación
  rollbacks/              Cómo deshacer cada migración
  pruebas_*.sql           Pruebas contra la BD real; corren en una transacción con rollback
  diagnostico_*.sql       Consultas de solo lectura
```

## Desarrollo local

```bash
npm install
npm start          # http://localhost:4200
npx vitest run     # pruebas del frontend
npx ng build       # build de producción
```

`ng serve` no ejecuta la función de Vercel. Para probar la búsqueda de DNI/RUC
en local, apunta el proxy a un despliegue:

```bash
API_PROXY_TARGET=https://cotizaciones-multiempresa.vercel.app npm start
```

## Configuración

`src/environments/environment.ts` tiene la URL y la *anon key* de Supabase.
Son públicas por diseño: la seguridad está en las políticas RLS, no en ocultarlas.

Variables de entorno en Vercel (Production y Preview):

| Variable | Uso |
| --- | --- |
| `DECOLECTA_TOKEN` | Token de Decolecta (secreto; nunca en el frontend) |
| `SUPABASE_URL` | Para validar la sesión del usuario en la función |
| `SUPABASE_ANON_KEY` | Ídem |

Las variables solo se aplican en un despliegue nuevo.

### Tarea diaria

En el plan gratuito, Supabase pausa el proyecto tras unos 7 días sin actividad. Un cron
de Vercel (`vercel.json`) llama todos los días a `api/latido.ts` (13:17 UTC, 8:17 en
Lima), que ejecuta `latido()`: anota el día en la tabla `latidos`. Para revisar que corre:
`select * from latidos order by dia desc;`. Opcional: definir `CRON_SECRET` en Vercel
para que solo el cron pueda llamarla.

### Borrar una empresa

Solo el superadmin, desde Empresas. La ventana muestra cuánto se pierde (cotizaciones,
ventas, pagos, salidas, clientes, productos, accesos), ofrece **desactivarla** en su lugar
(no borra nada), pide **descargar una copia** antes y luego escribir el código de la
empresa. La copia sale de `admin_exportar_empresa()`: un Excel con una hoja por tabla
(`src/app/services/excel.ts`, sin librerías) o el JSON completo. Los archivos de Storage
(logo, firma, comprobantes) no se borran; la copia guarda sus rutas. Lo hace
`admin_eliminar_empresa()` en una sola transacción; la tabla `empresas` ya no acepta un
`delete` directo. Pruebas: `supabase/pruebas_empresas.sql` (usa la empresa PRUEBAS).

## Modelo de acceso

Las reglas viven en Postgres (RLS); el frontend solo esconde lo que el usuario
no puede usar.

Cada persona tiene **una cuenta**. Esa cuenta se asigna a una o varias
empresas, y en **cada una** tiene un rol (`usuario_empresa.rol`): alguien
puede ser admin en VDC y vendedor en WM.

| Acción | Superadmin | Admin de la empresa | Vendedor de la empresa |
| --- | --- | --- | --- |
| Cotizar, revisar, cambiar estado, ocultar | ✓ | ✓ | ✓ |
| Clientes y productos (incluidos precios base) | ✓ | ✓ | ✓ |
| Ficha, cuentas bancarias, logos, lugares de entrega y modo de IGV | ✓ | ✓ | ✗ |
| Crear empresas y cuentas, asignar empresas y roles | ✓ | ✗ | ✗ |
| Borrar empresas (con todo lo suyo) | ✓ | ✗ | ✗ |

- `profiles.rol` solo distingue al superadmin (`'admin'`) del resto (`'usuario'`).
- Un usuario con
  `profiles.activo = false` no ve nada. La app lo saca al iniciar sesión, al
  abrir una pestaña nueva o al navegar, porque el perfil se vuelve a
  confirmar cada 5 minutos.
- El usuario anónimo no tiene acceso a ninguna tabla.
- **Correos reales**: crear una cuenta (`admin_crear_usuario`) o cambiarle el correo
  (`admin_cambiar_correo`, solo superadmin) rechaza correos mal escritos o inventados
  (`admin.com`, `user.com`, `example.com`…). La regla está en la BD y en
  `models/correo.model.ts`; Usuarios marca las cuentas que hay que corregir.
- **Recuperar la contraseña**: "¿Olvidaste tu contraseña?" en el login, o "Enviarle
  enlace" en Usuarios, manda un correo de Supabase Auth con un enlace a `/restablecer`,
  que sirve una vez y por una hora. Requiere en Supabase un SMTP propio, el *Site URL*
  de producción y `/restablecer` en las *Redirect URLs*.

Funciones auxiliares de las políticas: `es_superadmin()`,
`tiene_acceso_empresa(empresa)` y `es_admin_de_empresa(empresa)`.

## Cotizaciones

- Se crean **solo** con `crear_cotizacion()`, en una transacción. Esa función
  asigna el folio (`PREFIJO-00000001`, correlativo por empresa), recalcula
  importes, descuento e IGV, guarda o actualiza el cliente y, si es una
  revisión, anula la original. Si algo falla no se guarda nada ni se consume
  folio.
- Desde la app solo se puede cambiar el `estado` y la marca `oculta` de una
  cotización emitida. Ítems, totales y folio no se editan y las cotizaciones
  no se borran (se ocultan); para corregir se crea una **revisión**.
- **Revisión**: solo de una cotización Pendiente y dentro de la misma empresa.
  La nueva reemplaza a la original (`cotizacion_origen_id`, `folio_origen`), que
  pasa a Anulada al guardarse la nueva. La nueva lleva folio y fecha de hoy, nace
  Pendiente, su vendedor es quien la guarda y el PDF dice a cuál reemplaza. Cada
  cotización admite una sola revisión. Si cambia el RUC o DNI, el cotizador avisa.
- **Duplicado**: copia los datos dentro de la misma empresa, desde cualquier
  estado; la original no cambia.
- **Estados**: aprobar es convertir en venta, en un solo paso. Aprobada vuelve a
  Pendiente o pasa a Anulada, salvo que tenga una venta activa: entonces primero se
  anula la venta. Anulada es definitivo (el PDF sale con marca de agua). Lo aplica un
  trigger, que además guarda quién hizo el último cambio y cuándo.
- **Vencida** no es un estado: es una Pendiente con la validez pasada, y se calcula
  al mostrarla (`estaVencida`). No suma en "Por cerrar" y se puede vender o
  revisar. Las cotizaciones que no guardaron sus condiciones asumen 15 días.
- **IGV**, en tres modos (`incluye_igv` y `precios_con_igv`). Cada empresa define
  con cuál abre el cotizador (`empresas.modo_igv`), y se puede cambiar en cada
  cotización. El precio del catálogo se copia tal cual, sin convertir:

  | Modo | Total | `igv` | Aviso en el PDF |
  | --- | --- | --- | --- |
  | Sumar IGV | neto + 18 % | 18 % del neto | El total incluye IGV (18%) |
  | Ya incluyen IGV | neto | lo que el neto lleva dentro | Los precios incluyen IGV (18%) |
  | Sin IGV | neto | 0 | Los precios NO incluyen IGV |

  `subtotal` es siempre la suma de los ítems y neto = subtotal - `descuento_global`.
- El **vendedor** que imprime el PDF es `vendedor_nombre`: el nombre de la cuenta
  (Usuarios) copiado al crear la cotización. Sin nombre no se imprime esa línea;
  el correo (`vendedor`) nunca sale en el PDF.
- Las condiciones del PDF (validez, cuentas, contacto) se guardan con la
  cotización, así que el PDF del historial sale igual al original.
- El lugar de entrega se elige entre las opciones de la empresa
  (`empresas.lugares_entrega`), y el servidor rechaza cualquier otro. Se
  guarda el texto tal como sale en el PDF. Si la empresa no tiene opciones, el
  campo no aparece.
- El cotizador muestra los totales con el mismo cálculo que el servidor
  (`calcularTotales` en `models/cotizacion.model.ts`).

## Ventas y cobros

- Una venta nace directa (selector Cotización / Venta directa en Nueva) o desde una
  cotización (`convertir_cotizacion_en_venta`), que pasa a Aprobada en la misma
  transacción. Una cotización solo puede tener una venta activa. Lleva su propia
  serie: `PREFIJO-V-00000001`.
- Siempre con **RUC o DNI válido**. Si la cotización no lo tiene, se pide al convertir.
- **Fecha**: puede ser anterior a hoy, para cargar ventas y deudas pasadas; el
  vencimiento se cuenta desde esa fecha y `registrada_en` guarda cuándo se anotó.
- **Cobro**: contado o crédito, con o sin días. Una venta se paga en una o varias
  partes y cada pago es de una sola venta. No se puede pagar más que el saldo.
  `pagado` lo mantienen las funciones; `saldo` es una columna calculada.
  "Vencida" y "Pagada" no se guardan: se calculan (`estadoCobro`).
- **Entrega**: Por entregar, Parcial o Entregada. Se marca a mano mientras la venta no
  tenga salidas; con salidas, la calculan ellas.
- **Facturas y boletas**: se emiten en el sistema de siempre; aquí se guardan para
  ubicarlas. Una venta puede tener varias, por ejemplo una por cada adelanto y otra
  por el saldo. Cada una lleva número, fecha, monto y, si ya se tiene, su archivo: un
  PDF o una foto de hasta 10 MB en el bucket privado `comprobantes`, que se abre con
  un enlace temporal y no se reemplaza ni se borra.
- **Lo facturado**: la venta muestra cuánto falta facturar y lo cobrado sin facturar,
  salvo si va sin IGV: ahí la factura puede llevarlo encima del total y los montos no
  se comparan. Facturar más que el total se avisa, no se bloquea.
- El PDF de la venta es una **orden de venta** y aclara que no es comprobante de pago.
- **Quién puede qué**: cualquiera de la empresa registra ventas y pagos, marca la
  entrega y agrega facturas y sus archivos. Solo el admin anula pagos y facturas,
  ajusta y anula ventas, y siempre con motivo. Lo aplica el servidor.
- **Ajustar**: a diferencia de las cotizaciones, una venta se ajusta sin cambiar de
  folio (cantidades, precios, IGV, descuento, fecha y crédito; no el cliente), porque
  vive semanas. Guarda en `venta_cambios` cómo estaba antes. El total no puede quedar
  por debajo de lo pagado. Las líneas conservan su `id` para ligar las salidas.
- **Anular**: una venta con pagos vigentes no se anula; primero se anulan los pagos,
  que no se borran. Si venía de una cotización, esta vuelve a Pendiente.
- Se escribe solo por funciones (`crear_venta`, `registrar_pago`, `agregar_comprobante_venta`…);
  `authenticated` únicamente lee. `supabase/pruebas_ventas.sql` prueba estas reglas.


## Salidas de cantera

El módulo se activa por empresa (`empresas.modulos`) y solo lo cambia el superadmin.
La oficina vende; el encargado anota cada volquete en la cantera, casi siempre sin señal.

- **Rol Encargado** (`usuario_empresa.rol`): no ve precios, montos ni deudas.
  `tiene_acceso_empresa()` significa "acceso de oficina" y lo deja fuera de todo lo
  demás; recibe lo suyo por `datos_cantera()`, que no trae montos ni observaciones. De
  una venta detenida solo sabe que lo está: el motivo suele hablar de deudas.
- **Sin señal**: `/cantera` abre desde lo guardado, sin esperar a la red. Cada salida va
  primero a IndexedDB (`AlmacenCampoService`) y `ColaCampoService` la envía en orden
  cuando puede. El service worker no sincroniza en segundo plano: lo pendiente sale con
  la app abierta y con señal.
- **Enviar dos veces no duplica**: el celular genera el `id` y `registrar_salida` lo
  usa. Un error de conexión, 401 o 42501 se reintenta (sin señal, un token vencido llega
  como falta de permisos); un rechazo real (22xxx, 23xxx, P0001) queda "con problema" y
  no detiene a las demás.
- **Lo que no calza se marca, no se rechaza**, porque el volquete ya salió: sin venta,
  de más, con la venta detenida o anulada. Queda `por_revisar` hasta que la oficina la
  enlace a una venta (`enlazar_salida`) o la dé por revisada con una nota.
- **Lo que falta entregar** en el celular es lo del servidor menos lo que aún no llegó
  (`faltanteDeLinea`).
- **Volquetes**: una placa nueva se guarda sola, con la capacidad del primer viaje, y
  queda por completar en oficina. La cantidad se propone desde la capacidad y se puede
  corregir. El chofer se propone con el último de esa placa.
- **Anular**: quien la registró, el mismo día y con motivo (cuenta la hora del celular:
  anulada a tiempo sin señal puede llegar al día siguiente). Después, solo un admin.
- **En la venta**: `venta_items.entregado` se calcula de nuevo desde las salidas. No se
  puede quitar una línea con salidas, bajar de lo entregado ni anular la venta sin
  resolverlas. Las unidades viaje, hora, día, mes y glb son servicios: no salen de la
  cantera.
- **Detener salidas**: no impide anotar. El encargado lo ve cuando su celular tiene
  señal y, si sale igual, queda marcado.
- `supabase/pruebas_cantera.sql` prueba estas reglas y que el encargado no lea nada de
  oficina.

## Color de la empresa

Toda la interfaz usa un solo acento, el color de la empresa activa. `services/tema.ts`
lo convierte en las variables `--acento*` y lo oscurece si hace falta para que el texto
blanco se lea (contraste de al menos 4.5:1). El PDF y la cabecera usan el color original.
El tema de PrimeNG trae su azul escrito a mano, por eso la app usa una copia generada
con esas variables (`src/theme/lara-acento.css`) en lugar del tema original.

## Base de datos

Las migraciones se aplican en orden con la CLI de Supabase vinculada al proyecto:

```bash
supabase db query --linked -f supabase/migrations/<archivo>.sql
```

Antes de aplicar una migración, ensáyala junto con su prueba dentro de una
transacción que termine en `rollback` (así se probaron todas las de este repo).
Las pruebas se corren igual:

```bash
supabase db query --linked -f supabase/pruebas_cotizaciones.sql
```

Hay migraciones que dependen del frontend. `20261029030000_cotizaciones_solo_por_funcion.sql`,
por ejemplo, se aplica después de desplegar el frontend que usa
`crear_cotizacion()`, porque la versión anterior insertaba directamente. Lo mismo
`20261031010000_quitar_comprobante_unico.sql`, después de `20261031000000`.

**Pendiente:** el esquema base (anterior a estas migraciones) no está
versionado. Para generarlo hace falta Docker (`supabase db dump`).

## Despliegue

Cada push a `main` despliega en Vercel. Si un cambio necesita una migración,
el orden es: migración aditiva → push del frontend → migración que cierra
lo viejo.
