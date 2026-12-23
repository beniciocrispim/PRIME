-- Índice de relacionamento da unidade e restrição de execução direta do event trigger gerenciado.
create index if not exists prime_managers_gym_idx on public.prime_managers(gym);
do $$ begin
 if exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='rls_auto_enable' and p.pronargs=0 and p.prorettype='event_trigger'::regtype) then
  revoke execute on function public.rls_auto_enable() from public,anon,authenticated;
 end if;
end $$;
