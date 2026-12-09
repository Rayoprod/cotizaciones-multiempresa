-- Deshace supabase/migrations/20261209000000_borrar_empresa.sql
begin;

drop function if exists public.admin_eliminar_empresa(text, text);
drop function if exists public.admin_resumen_empresa(text);

drop policy if exists empresas_delete on public.empresas;
create policy empresas_delete on public.empresas for delete to authenticated
  using (public.es_superadmin());

commit;
