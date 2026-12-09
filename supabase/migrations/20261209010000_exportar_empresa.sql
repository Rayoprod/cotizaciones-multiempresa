-- Copia de todo lo de una empresa, para descargarla antes de borrarla.
--
-- admin_exportar_empresa(): un solo JSON con la ficha de la empresa y todas
-- sus filas (cotizaciones, ventas con ítems, pagos, cambios y comprobantes,
-- salidas, clientes, productos, cuentas, vehículos, maquinaria, folios y
-- quién tenía acceso). Solo el administrador general. Una sola llamada, sin el
-- tope de 1000 filas de la API.
--
-- Los archivos (logo, firma, comprobantes) quedan en Storage; la copia guarda
-- sus rutas.
--
-- Reversible con supabase/rollbacks/20261209010000_exportar_empresa.rollback.sql
-- Pruebas: supabase/pruebas_empresas.sql

begin;

create or replace function public.admin_exportar_empresa(p_empresa_id text)
returns jsonb
language plpgsql stable security definer set search_path = public
as $function$
begin
  if not public.es_superadmin() then
    raise exception 'Solo el administrador general puede exportar empresas.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.empresas where id = p_empresa_id) then
    raise exception 'La empresa no existe.' using errcode = 'P0002';
  end if;

  return jsonb_build_object(
    'formato', 'copia-empresa-1',
    'exportado_en', now(),
    'empresa', (select to_jsonb(e) from public.empresas e where e.id = p_empresa_id),
    'cuentas_bancarias', coalesce((select jsonb_agg(to_jsonb(t) order by t.orden, t.created_at) from public.cuentas_bancarias t where t.empresa_id = p_empresa_id), '[]'),
    'clientes', coalesce((select jsonb_agg(to_jsonb(t) order by t.nombre_razon_social) from public.clientes t where t.empresa_id = p_empresa_id), '[]'),
    'productos', coalesce((select jsonb_agg(to_jsonb(t) order by t.codigo_sku) from public.productos t where t.empresa_id = p_empresa_id), '[]'),
    'cotizaciones', coalesce((select jsonb_agg(to_jsonb(t) order by t.fecha) from public.cotizaciones t where t.empresa_id = p_empresa_id), '[]'),
    'ventas', coalesce((select jsonb_agg(to_jsonb(t) order by t.registrada_en) from public.ventas t where t.empresa_id = p_empresa_id), '[]'),
    'venta_items', coalesce((select jsonb_agg(to_jsonb(t) order by t.venta_id, t.orden) from public.venta_items t where t.empresa_id = p_empresa_id), '[]'),
    'pagos', coalesce((select jsonb_agg(to_jsonb(t) order by t.registrado_en) from public.pagos t where t.empresa_id = p_empresa_id), '[]'),
    'venta_cambios', coalesce((select jsonb_agg(to_jsonb(t) order by t.fecha) from public.venta_cambios t where t.empresa_id = p_empresa_id), '[]'),
    'venta_comprobantes', coalesce((select jsonb_agg(to_jsonb(t) order by t.registrado_en) from public.venta_comprobantes t where t.empresa_id = p_empresa_id), '[]'),
    'salidas', coalesce((select jsonb_agg(to_jsonb(t) order by t.registrada_en) from public.salidas t where t.empresa_id = p_empresa_id), '[]'),
    'vehiculos', coalesce((select jsonb_agg(to_jsonb(t) order by t.placa) from public.vehiculos t where t.empresa_id = p_empresa_id), '[]'),
    'maquinaria', coalesce((select jsonb_agg(to_jsonb(t) order by t.created_at) from public.maquinaria t where t.empresa_id = p_empresa_id), '[]'),
    'lecturas_horometro', coalesce((select jsonb_agg(to_jsonb(l) order by l.fecha_lectura)
                                      from public.lecturas_horometro l join public.maquinaria m on m.id = l.maquina_id
                                     where m.empresa_id = p_empresa_id), '[]'),
    'folios_documentos', coalesce((select jsonb_agg(to_jsonb(t)) from public.folios_documentos t where t.empresa_id = p_empresa_id), '[]'),
    'folios_empresas', coalesce((select jsonb_agg(to_jsonb(t)) from public.folios_empresas t where t.empresa_codigo = p_empresa_id), '[]'),
    'usuarios', coalesce((select jsonb_agg(jsonb_build_object(
                    'email', p.email, 'nombre', p.nombre, 'rol', ue.rol, 'activo', ue.activo, 'desde', ue.created_at) order by p.email)
                  from public.usuario_empresa ue join public.profiles p on p.id = ue.usuario_id
                 where ue.empresa_id = p_empresa_id), '[]')
  );
end;
$function$;

revoke all on function public.admin_exportar_empresa(text) from public, anon;
grant execute on function public.admin_exportar_empresa(text) to authenticated;

commit;
