-- Borrar una empresa con todo lo suyo, solo el administrador general y
-- escribiendo su código para confirmar.
--
-- Antes: borrar desde Empresas fallaba con un error genérico si la empresa tenía
-- ventas (salidas y ventas no se borran en cascada), y si no tenía ventas se
-- llevaba sus cotizaciones, clientes y productos sin decir nada.
--
-- - admin_resumen_empresa(): cuánto se borraría, para mostrarlo antes.
-- - admin_eliminar_empresa(): borra todo en una transacción: salidas, ventas
--   (con sus ítems, pagos, cambios y comprobantes) y la empresa, que arrastra
--   cotizaciones, clientes, productos, cuentas, vehículos, folios y accesos.
-- - Se quita el permiso de borrar empresas directo de la tabla: así nadie la
--   borra sin ver el resumen ni confirmar.
--
-- No borra ninguna empresa por sí sola.
-- Reversible con supabase/rollbacks/20261209000000_borrar_empresa.rollback.sql
-- Pruebas: supabase/pruebas_empresas.sql

begin;

create or replace function public.admin_resumen_empresa(p_empresa_id text)
returns jsonb
language plpgsql stable security definer set search_path = public
as $function$
begin
  if not public.es_superadmin() then
    raise exception 'Solo el administrador general puede borrar empresas.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.empresas where id = p_empresa_id) then
    raise exception 'La empresa no existe.' using errcode = 'P0002';
  end if;

  return jsonb_build_object(
    'cotizaciones', (select count(*) from public.cotizaciones where empresa_id = p_empresa_id),
    'ventas',       (select count(*) from public.ventas where empresa_id = p_empresa_id),
    'pagos',        (select count(*) from public.pagos where empresa_id = p_empresa_id),
    'salidas',      (select count(*) from public.salidas where empresa_id = p_empresa_id),
    'clientes',     (select count(*) from public.clientes where empresa_id = p_empresa_id),
    'productos',    (select count(*) from public.productos where empresa_id = p_empresa_id),
    'usuarios',     (select count(*) from public.usuario_empresa where empresa_id = p_empresa_id)
  );
end;
$function$;

create or replace function public.admin_eliminar_empresa(p_empresa_id text, p_confirmacion text)
returns jsonb
language plpgsql security definer set search_path = public
as $function$
declare
  v_resumen jsonb;
begin
  -- También comprueba que sea superadmin y que la empresa exista.
  v_resumen := public.admin_resumen_empresa(p_empresa_id);

  if upper(trim(coalesce(p_confirmacion, ''))) <> upper(p_empresa_id) then
    raise exception 'Escribe el código de la empresa para confirmar.' using errcode = '22023';
  end if;

  -- Lo que no se borra en cascada con la empresa, de hijos a padres.
  delete from public.salidas            where empresa_id = p_empresa_id;
  delete from public.venta_comprobantes where empresa_id = p_empresa_id;
  delete from public.venta_cambios      where empresa_id = p_empresa_id;
  delete from public.pagos              where empresa_id = p_empresa_id;
  delete from public.venta_items        where empresa_id = p_empresa_id;
  delete from public.ventas             where empresa_id = p_empresa_id;

  delete from public.empresas where id = p_empresa_id;

  return v_resumen;
end;
$function$;

revoke all on function public.admin_resumen_empresa(text) from public, anon;
revoke all on function public.admin_eliminar_empresa(text, text) from public, anon;
grant execute on function public.admin_resumen_empresa(text) to authenticated;
grant execute on function public.admin_eliminar_empresa(text, text) to authenticated;

drop policy if exists empresas_delete on public.empresas;

commit;
