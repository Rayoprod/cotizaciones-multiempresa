-- Latido diario para que Supabase no pause el proyecto.
--
-- En el plan gratuito, Supabase pausa un proyecto tras unos 7 días sin
-- actividad. Una tarea diaria de Vercel (vercel.json → crons, api/latido.ts)
-- llama a latido(), que anota el día en latidos: así hay una consulta y una
-- escritura reales cada día, y se puede revisar que la tarea corre.
--
-- latidos no se lee por la API (RLS sin políticas); solo latido() escribe en
-- ella. Guarda los últimos 90 días.
--
-- Reversible con supabase/rollbacks/20261208020000_latido_diario.rollback.sql

begin;

create table if not exists public.latidos (
  dia     date primary key,
  veces   integer not null default 1,
  ultimo  timestamptz not null default now()
);

alter table public.latidos enable row level security;
revoke all on table public.latidos from anon, authenticated;

create or replace function public.latido()
returns jsonb
language plpgsql
security definer set search_path = public
as $$
declare
  v_hoy date := (now() at time zone 'America/Lima')::date;
  v_veces integer;
begin
  insert into public.latidos as l (dia) values (v_hoy)
  on conflict (dia) do update set veces = l.veces + 1, ultimo = now()
  returning veces into v_veces;

  delete from public.latidos where dia < v_hoy - 90;

  return jsonb_build_object('dia', v_hoy, 'veces', v_veces);
end;
$$;

-- La llama la función de Vercel con la clave pública: no devuelve ni expone datos.
revoke all on function public.latido() from public;
grant execute on function public.latido() to anon, authenticated;

notify pgrst, 'reload schema';

commit;
