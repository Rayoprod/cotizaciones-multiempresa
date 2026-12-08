-- Las cuentas creadas con admin_crear_usuario() no podían iniciar sesión.
--
-- La función insertaba en auth.users sin los campos de texto que Supabase Auth
-- espera vacíos ('' y no NULL: confirmation_token, recovery_token,
-- email_change, email_change_token_new) y sin su fila en auth.identities. Al
-- entrar, Auth respondía 500 ("Database error querying schema") y la app decía
-- "Correo o contraseña incorrectos".
--
-- 1. La función deja esos campos en '' y crea la identidad 'email'.
-- 2. Repara las cuentas ya creadas así (al 2026-12-08: dos, de agosto, que nunca
--    entraron). No cambia contraseñas ni datos de la app.
--
-- Reversible con supabase/rollbacks/20261208000000_crear_usuario_que_pueda_entrar.rollback.sql
-- Pruebas: supabase/pruebas_usuarios.sql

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

revoke all on function public.admin_crear_usuario(text, text, text) from public, anon;
grant execute on function public.admin_crear_usuario(text, text, text) to authenticated;

-- Las cuentas ya creadas con la versión anterior.
update auth.users
   set confirmation_token     = coalesce(confirmation_token, ''),
       recovery_token         = coalesce(recovery_token, ''),
       email_change           = coalesce(email_change, ''),
       email_change_token_new = coalesce(email_change_token_new, '')
 where confirmation_token is null or recovery_token is null
    or email_change is null or email_change_token_new is null;

insert into auth.identities (provider_id, user_id, identity_data, provider, created_at, updated_at)
select u.id::text, u.id,
       jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true, 'phone_verified', false),
       'email', now(), now()
  from auth.users u
 where u.email is not null
   and not exists (select 1 from auth.identities i where i.user_id = u.id);

commit;
