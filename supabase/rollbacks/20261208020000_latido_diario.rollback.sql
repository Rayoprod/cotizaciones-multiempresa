-- Deshace 20261208020000_latido_diario.sql. Quitar también el cron de vercel.json:
-- sin latido() la tarea diaria fallaría.

begin;

drop function if exists public.latido();
drop table if exists public.latidos;

notify pgrst, 'reload schema';

commit;
