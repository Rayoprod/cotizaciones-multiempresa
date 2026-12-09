-- Pruebas de admin_resumen_empresa(), admin_exportar_empresa() y
-- admin_eliminar_empresa(): solo el
-- administrador general borra empresas, confirmando con el código, y se borra
-- todo lo de esa empresa y nada de las demás.
-- Usa la empresa PRUEBAS, que tiene cotización, venta y salida.
-- Todo corre en una transacción que se deshace al final: no borra nada.
--
-- Requiere aplicadas 20261209000000 y 20261209010000.
-- Uso: supabase db query --linked -f supabase/pruebas_empresas.sql

begin;

do $$
declare
  r         jsonb := '[]'::jsonb;
  v_super   uuid;
  v_normal  uuid;
  v_emp     text := 'PRUEBAS';
  v_resumen jsonb;
  v_otras   bigint;
  v_n       bigint;
  v_err     text;
  v_copia   jsonb;
begin
  select id into v_super from public.profiles where rol = 'admin' and activo limit 1;
  select id into v_normal from public.profiles where rol = 'usuario' and activo limit 1;

  select count(*) into v_otras from public.cotizaciones where empresa_id <> v_emp;
  select count(*) into v_n from public.ventas where empresa_id = v_emp;
  r := r || jsonb_build_object('prueba', 'la empresa de pruebas tiene ventas que borrar', 'ok', v_n > 0, 'detalle', v_n || ' ventas');

  -- ── Como usuario normal ──────────────────────────────────────────────────
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_normal, 'role', 'authenticated')::text, true);
    set local role authenticated;
    perform public.admin_resumen_empresa(v_emp);
    v_err := 'ok';
  exception when others then v_err := sqlstate;
  end;
  reset role;
  r := r || jsonb_build_object('prueba', 'un usuario normal no ve el resumen', 'ok', v_err = '42501', 'detalle', v_err);

  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_normal, 'role', 'authenticated')::text, true);
    set local role authenticated;
    perform public.admin_eliminar_empresa(v_emp, v_emp);
    v_err := 'ok';
  exception when others then v_err := sqlstate;
  end;
  reset role;
  r := r || jsonb_build_object('prueba', 'un usuario normal no borra empresas', 'ok', v_err = '42501', 'detalle', v_err);

  -- ── Como superadmin ──────────────────────────────────────────────────────
  perform set_config('request.jwt.claims', json_build_object('sub', v_super, 'role', 'authenticated')::text, true);
  set local role authenticated;
  v_resumen := public.admin_resumen_empresa(v_emp);
  reset role;
  select count(*) into v_n from public.cotizaciones where empresa_id = v_emp;
  r := r || jsonb_build_object('prueba', 'el resumen cuenta lo que se borraría',
         'ok', (v_resumen->>'cotizaciones')::bigint = v_n and (v_resumen->>'ventas')::bigint > 0,
         'detalle', v_resumen);

  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_super, 'role', 'authenticated')::text, true);
    set local role authenticated;
    perform public.admin_eliminar_empresa(v_emp, 'otra cosa');
    v_err := 'ok';
  exception when others then v_err := sqlstate;
  end;
  reset role;
  select count(*) into v_n from public.empresas where id = v_emp;
  r := r || jsonb_build_object('prueba', 'sin el código correcto no borra', 'ok', v_err = '22023' and v_n = 1, 'detalle', v_err);

  perform set_config('request.jwt.claims', json_build_object('sub', v_super, 'role', 'authenticated')::text, true);
  set local role authenticated;
  delete from public.empresas where id = v_emp;
  reset role;
  select count(*) into v_n from public.empresas where id = v_emp;
  r := r || jsonb_build_object('prueba', 'nadie la borra directo de la tabla, sin confirmar', 'ok', v_n = 1, 'detalle', v_n || ' sigue');

  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_super, 'role', 'authenticated')::text, true);
    set local role authenticated;
    perform public.admin_eliminar_empresa('NO_EXISTE_CLAUDE', 'NO_EXISTE_CLAUDE');
    v_err := 'ok';
  exception when others then v_err := sqlstate;
  end;
  reset role;
  r := r || jsonb_build_object('prueba', 'avisa si la empresa no existe', 'ok', v_err = 'P0002', 'detalle', v_err);

  -- ── Copia antes de borrar ────────────────────────────────────────────────
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_normal, 'role', 'authenticated')::text, true);
    set local role authenticated;
    perform public.admin_exportar_empresa(v_emp);
    v_err := 'ok';
  exception when others then v_err := sqlstate;
  end;
  reset role;
  r := r || jsonb_build_object('prueba', 'un usuario normal no exporta empresas', 'ok', v_err = '42501', 'detalle', v_err);

  perform set_config('request.jwt.claims', json_build_object('sub', v_super, 'role', 'authenticated')::text, true);
  set local role authenticated;
  v_copia := public.admin_exportar_empresa(v_emp);
  reset role;
  r := r || jsonb_build_object('prueba', 'la copia trae la ficha y todas las filas de la empresa',
         'ok', v_copia->'empresa'->>'id' = v_emp
           and jsonb_array_length(v_copia->'cotizaciones') = (select count(*) from public.cotizaciones where empresa_id = v_emp)
           and jsonb_array_length(v_copia->'ventas') = (select count(*) from public.ventas where empresa_id = v_emp)
           and jsonb_array_length(v_copia->'venta_items') = (select count(*) from public.venta_items where empresa_id = v_emp)
           and jsonb_array_length(v_copia->'pagos') = (select count(*) from public.pagos where empresa_id = v_emp)
           and jsonb_array_length(v_copia->'salidas') = (select count(*) from public.salidas where empresa_id = v_emp)
           and jsonb_array_length(v_copia->'clientes') = (select count(*) from public.clientes where empresa_id = v_emp)
           and jsonb_array_length(v_copia->'usuarios') = (select count(*) from public.usuario_empresa where empresa_id = v_emp),
         'detalle', jsonb_build_object('cotizaciones', jsonb_array_length(v_copia->'cotizaciones'),
                                       'ventas', jsonb_array_length(v_copia->'ventas'),
                                       'salidas', jsonb_array_length(v_copia->'salidas')));

  select count(*) into v_n from jsonb_array_elements(v_copia->'cotizaciones') c where c->>'empresa_id' <> v_emp;
  r := r || jsonb_build_object('prueba', 'la copia no trae nada de otras empresas', 'ok', v_n = 0, 'detalle', v_n || ' ajenas');

  perform set_config('request.jwt.claims', json_build_object('sub', v_super, 'role', 'authenticated')::text, true);
  set local role authenticated;
  perform public.admin_eliminar_empresa(v_emp, '  pruebas ');
  reset role;

  select (select count(*) from public.empresas where id = v_emp)
       + (select count(*) from public.cotizaciones where empresa_id = v_emp)
       + (select count(*) from public.ventas where empresa_id = v_emp)
       + (select count(*) from public.pagos where empresa_id = v_emp)
       + (select count(*) from public.salidas where empresa_id = v_emp)
       + (select count(*) from public.clientes where empresa_id = v_emp)
       + (select count(*) from public.productos where empresa_id = v_emp)
       + (select count(*) from public.usuario_empresa where empresa_id = v_emp)
    into v_n;
  r := r || jsonb_build_object('prueba', 'con el código (sin importar mayúsculas) borra la empresa y todo lo suyo',
         'ok', v_n = 0, 'detalle', v_n || ' filas quedan');

  select count(*) into v_n from public.cotizaciones where empresa_id <> v_emp;
  r := r || jsonb_build_object('prueba', 'no toca las cotizaciones de las demás empresas',
         'ok', v_n = v_otras, 'detalle', v_n || ' de ' || v_otras);

  perform set_config('pruebas.resultado', r::text, true);
end;
$$;

select json_build_object(
  'total',   jsonb_array_length(current_setting('pruebas.resultado')::jsonb),
  'fallidas', (select count(*) from jsonb_array_elements(current_setting('pruebas.resultado')::jsonb) e where not (e->>'ok')::boolean),
  'detalle', current_setting('pruebas.resultado')::jsonb
) as resultado;

rollback;
