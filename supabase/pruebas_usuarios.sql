-- Pruebas de admin_crear_usuario(): la cuenta queda lista para iniciar sesión.
-- Simula al superadmin y a un usuario normal sin iniciar sesión.
-- Todo corre en una transacción que se deshace al final: no modifica nada.
--
-- Requiere aplicada 20261208000000.
-- Uso: supabase db query --linked -f supabase/pruebas_usuarios.sql

begin;

do $$
declare
  r        jsonb := '[]'::jsonb;
  v_super  uuid;
  v_normal uuid;
  v_nuevo  jsonb;
  v_id     uuid;
  v_n      int;
  v_err    text;
begin
  select id into v_super from public.profiles where rol = 'admin' and activo limit 1;
  select id into v_normal from public.profiles where rol = 'usuario' and activo limit 1;

  -- ── Como superadmin ──────────────────────────────────────────────────────
  perform set_config('request.jwt.claims', json_build_object('sub', v_super, 'role', 'authenticated')::text, true);
  set local role authenticated;

  v_nuevo := public.admin_crear_usuario('  Prueba.Cuenta@Ejemplo.COM ', 'clave-de-prueba-123', 'usuario');
  v_id := (v_nuevo->>'id')::uuid;
  reset role;

  r := r || jsonb_build_object('prueba', 'guarda el correo en minúsculas y sin espacios',
         'ok', v_nuevo->>'email' = 'prueba.cuenta@ejemplo.com', 'detalle', v_nuevo->>'email');

  select count(*) into v_n from auth.users
   where id = v_id and confirmation_token = '' and recovery_token = ''
     and email_change = '' and email_change_token_new = '' and email_confirmed_at is not null;
  r := r || jsonb_build_object('prueba', 'campos de Auth vacíos, no NULL, y correo confirmado', 'ok', v_n = 1, 'detalle', v_n || ' de 1');

  select count(*) into v_n from auth.identities
   where user_id = v_id and provider = 'email' and provider_id = v_id::text and identity_data->>'email' = 'prueba.cuenta@ejemplo.com';
  r := r || jsonb_build_object('prueba', 'tiene su identidad de correo', 'ok', v_n = 1, 'detalle', v_n || ' de 1');

  select count(*) into v_n from auth.users
   where id = v_id and encrypted_password = extensions.crypt('clave-de-prueba-123', encrypted_password);
  r := r || jsonb_build_object('prueba', 'la contraseña coincide', 'ok', v_n = 1, 'detalle', v_n || ' de 1');

  select count(*) into v_n from public.profiles where id = v_id and rol = 'usuario' and activo;
  r := r || jsonb_build_object('prueba', 'perfil activo con el rol pedido', 'ok', v_n = 1, 'detalle', v_n || ' de 1');

  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_super, 'role', 'authenticated')::text, true);
    set local role authenticated;
    perform public.admin_crear_usuario('PRUEBA.cuenta@ejemplo.com', 'otra-clave-123', 'usuario');
    v_err := 'ok';
  exception when others then v_err := sqlerrm;
  end;
  reset role;
  r := r || jsonb_build_object('prueba', 'rechaza un correo repetido aunque cambien mayúsculas',
         'ok', v_err like '%ya se encuentra registrado%', 'detalle', v_err);

  -- ── Como usuario normal ──────────────────────────────────────────────────
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_normal, 'role', 'authenticated')::text, true);
    set local role authenticated;
    perform public.admin_crear_usuario('intruso@ejemplo.com', 'clave-123456', 'admin');
    v_err := 'ok';
  exception when others then v_err := sqlstate;
  end;
  reset role;
  r := r || jsonb_build_object('prueba', 'un usuario normal no crea cuentas', 'ok', v_err = '42501', 'detalle', v_err);

  -- ── Cuentas existentes ───────────────────────────────────────────────────
  select count(*) into v_n from auth.users u
   where u.confirmation_token is null or u.recovery_token is null
      or u.email_change is null or u.email_change_token_new is null
      or not exists (select 1 from auth.identities i where i.user_id = u.id);
  r := r || jsonb_build_object('prueba', 'ninguna cuenta queda sin poder entrar', 'ok', v_n = 0, 'detalle', v_n || ' por reparar');

  perform set_config('pruebas.resultado', r::text, true);
end;
$$;

select json_build_object(
  'total',   jsonb_array_length(current_setting('pruebas.resultado')::jsonb),
  'fallidas', (select count(*) from jsonb_array_elements(current_setting('pruebas.resultado')::jsonb) e where not (e->>'ok')::boolean),
  'detalle', current_setting('pruebas.resultado')::jsonb
) as resultado;

rollback;
