-- Deshace 20261208010000_correos_reales.sql: admin_crear_usuario() vuelve a
-- aceptar cualquier correo (con la corrección de 20261208000000, que sigue) y se
-- quitan las funciones nuevas. Los correos ya corregidos se quedan como están.

begin;

create or replace function public.admin_crear_usuario(p_email text, p_password text, p_rol text default 'usuario')
returns jsonb
language plpgsql security definer set search_path = public, extensions, auth
as $function$
declare
  v_user_id uuid;
  v_encrypted_pw text;
begin
  if not public.es_superadmin() then
    raise exception 'Solo el administrador general puede crear usuarios.' using errcode = '42501';
  end if;
  if p_rol not in ('admin', 'usuario') then
    raise exception 'Tipo de cuenta no válido: % (usa admin o usuario).', p_rol using errcode = '22023';
  end if;

  p_email := lower(trim(p_email));

  if exists (select 1 from auth.users where lower(email) = p_email) then
    raise exception 'El correo electrónico "%" ya se encuentra registrado.', p_email;
  end if;

  v_user_id := gen_random_uuid();
  v_encrypted_pw := extensions.crypt(p_password, extensions.gen_salt('bf'));

  insert into auth.users (
    id, instance_id, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, aud, role, created_at, updated_at,
    confirmation_token, recovery_token, email_change, email_change_token_new
  ) values (
    v_user_id, '00000000-0000-0000-0000-000000000000', p_email, v_encrypted_pw, now(),
    jsonb_build_object('provider', 'email', 'providers', jsonb_build_array('email')),
    '{}'::jsonb, 'authenticated', 'authenticated', now(), now(),
    '', '', '', ''
  );

  insert into auth.identities (provider_id, user_id, identity_data, provider, created_at, updated_at)
  values (
    v_user_id::text, v_user_id,
    jsonb_build_object('sub', v_user_id::text, 'email', p_email, 'email_verified', true, 'phone_verified', false),
    'email', now(), now()
  );

  update public.profiles set rol = p_rol, activo = true, email = p_email where id = v_user_id;
  if not found then
    insert into public.profiles (id, email, rol, activo) values (v_user_id, p_email, p_rol, true);
  end if;

  return jsonb_build_object('id', v_user_id, 'email', p_email, 'rol', p_rol, 'success', true);
end;
$function$;

drop function if exists public.admin_cambiar_correo(uuid, text);
drop function if exists public.validar_correo_de_cuenta(text, uuid);
drop function if exists public.correo_parece_inventado(text);
drop function if exists public.correo_valido(text);

notify pgrst, 'reload schema';

commit;
