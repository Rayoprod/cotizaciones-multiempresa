-- Correos reales en las cuentas, para que cada persona pueda recuperar su
-- contraseña por correo.
--
-- - correo_valido() y correo_parece_inventado(): la regla, la misma que
--   src/app/models/correo.model.ts. Si cambia una, cambia la otra.
-- - admin_crear_usuario() rechaza correos mal escritos o inventados.
-- - admin_cambiar_correo(): el superadmin corrige el correo de una cuenta. Lo
--   cambia en auth.users, en su identidad y en profiles, sin tocar la contraseña
--   ni sus datos.
--
-- No cambia ninguna cuenta existente: las que tienen correos inventados se
-- corrigen una por una desde Usuarios.
--
-- Reversible con supabase/rollbacks/20261208010000_correos_reales.rollback.sql
-- Pruebas: supabase/pruebas_usuarios.sql

begin;

create or replace function public.correo_valido(p_email text)
returns boolean
language sql immutable
set search_path = public
as $$
  select coalesce(lower(trim(p_email)) ~ '^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$', false);
$$;

create or replace function public.correo_parece_inventado(p_email text)
returns boolean
language sql immutable
set search_path = public
as $$
  select split_part(lower(trim(coalesce(p_email, ''))), '@', 2) = any (array[
           'admin.com', 'user.com', 'usuario.com', 'usuarios.com',
           'example.com', 'example.net', 'example.org', 'ejemplo.com',
           'test.com', 'prueba.com', 'pruebas.com', 'correo.com', 'empresa.com', 'demo.com'])
      or split_part(lower(trim(coalesce(p_email, ''))), '@', 2) ~ '\.(test|example|invalid|localhost|local)$';
$$;

grant execute on function public.correo_valido(text) to authenticated;
grant execute on function public.correo_parece_inventado(text) to authenticated;

-- Común a crear y a cambiar: el correo sirve y no lo usa otra cuenta.
create or replace function public.validar_correo_de_cuenta(p_email text, p_excepto uuid default null)
returns text
language plpgsql
security definer set search_path = public, auth
as $$
declare
  v_email text := lower(trim(coalesce(p_email, '')));
begin
  if not public.correo_valido(v_email) then
    raise exception 'El correo "%" no está bien escrito.', v_email using errcode = '22023';
  end if;
  if public.correo_parece_inventado(v_email) then
    raise exception 'El correo "%" parece inventado. Usa uno que la persona revise: por ahí le llegará el enlace para recuperar su contraseña.', v_email
      using errcode = '22023';
  end if;
  if exists (select 1 from auth.users where lower(email) = v_email and id is distinct from p_excepto) then
    raise exception 'El correo electrónico "%" ya se encuentra registrado.', v_email using errcode = '23505';
  end if;
  return v_email;
end;
$$;

revoke all on function public.validar_correo_de_cuenta(text, uuid) from public, anon, authenticated;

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

  p_email := public.validar_correo_de_cuenta(p_email);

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

create or replace function public.admin_cambiar_correo(p_user_id uuid, p_email text)
returns jsonb
language plpgsql security definer set search_path = public, auth
as $function$
declare
  v_email text;
begin
  if not public.es_superadmin() then
    raise exception 'Solo el administrador general puede cambiar correos.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.profiles where id = p_user_id) then
    raise exception 'La cuenta no existe.' using errcode = 'P0002';
  end if;

  v_email := public.validar_correo_de_cuenta(p_email, p_user_id);

  -- Un cambio de correo pendiente de confirmar dejaría de tener sentido.
  update auth.users
     set email = v_email, email_confirmed_at = coalesce(email_confirmed_at, now()),
         email_change = '', email_change_token_new = '', email_change_token_current = '',
         updated_at = now()
   where id = p_user_id;

  update auth.identities
     set identity_data = identity_data || jsonb_build_object('email', v_email, 'email_verified', true),
         updated_at = now()
   where user_id = p_user_id and provider = 'email';

  update public.profiles set email = v_email where id = p_user_id;

  return jsonb_build_object('id', p_user_id, 'email', v_email, 'success', true);
end;
$function$;

revoke all on function public.admin_cambiar_correo(uuid, text) from public, anon;
grant execute on function public.admin_cambiar_correo(uuid, text) to authenticated;

notify pgrst, 'reload schema';

commit;
