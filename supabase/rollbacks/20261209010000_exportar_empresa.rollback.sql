-- Deshace supabase/migrations/20261209010000_exportar_empresa.sql
begin;
drop function if exists public.admin_exportar_empresa(text);
commit;
