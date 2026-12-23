begin;
-- Autorizações e vinculação de unidade sem sobrepor o local digitado livremente.
alter table public.prime_events add column gym_id uuid references public.prime_gyms;
grant insert(gym_id),update(gym_id) on public.prime_events to authenticated;
create function prime_private.event_unit() returns trigger language plpgsql set search_path='' as $$
begin
 if new.gym_id is not null and not exists(select from public.prime_gyms where id=new.gym_id and verified) then raise exception 'unit';end if;
 if tg_op='UPDATE' and new.gym_id is distinct from old.gym_id then
 if auth.uid()<>old.author or old.status='cancelled' or new.starts_at<=now() then raise exception 'unit';end if;
 new.status:=case when new.guest is null then 'solo' else 'pending' end;
 end if;
 return new;
end;$$;
create trigger prime_check_unit before insert or update on public.prime_events for each row execute function prime_private.event_unit();
-- Valida a estrutura mínima e impede anexar dados privados a fichas.
create function prime_private.check_plan(v jsonb) returns boolean language plpgsql immutable set search_path='' as $$
declare x jsonb; s jsonb;
begin
 if v is null then return true;end if;
 if jsonb_typeof(v)<>'object' or jsonb_typeof(v->'items') is distinct from 'array' or jsonb_array_length(v->'items') not between 1 and 35 or coalesce(length(v->>'name'),0) not between 1 and 60 or v-ARRAY['items','name']<>'{}' then return false;end if;
 for x in select value from jsonb_array_elements(v->'items') loop
 if jsonb_typeof(x)<>'object' or x-ARRAY['name','group','gear','unit','body','sides','cue','optional','sets','rest','variant']<>'{}' or jsonb_typeof(x->'sets') is distinct from 'array' or jsonb_array_length(x->'sets') not between 1 and 15 or coalesce(length(x->>'name'),0) not between 1 and 80 or coalesce((x->>'rest')::int,-1) not between 0 and 600 then return false;end if;
 for s in select value from jsonb_array_elements(x->'sets') loop
 if s-ARRAY['min','max','note']<>'{}' or coalesce((s->>'min')::int,-1) not between 1 and 9999 or coalesce((s->>'max')::int,-1) not between (s->>'min')::int and 9999 or length(coalesce(s->>'note',''))>120 then return false;end if;
 end loop;
 end loop;
 return true;
exception when others then return false;
end;$$;
-- Não bloqueia a migração de linhas legadas.
alter table public.prime_posts add constraint prime_post_plan check(prime_private.check_plan(shared)) not valid;
alter table public.prime_stories add constraint prime_story_plan check(prime_private.check_plan(shared)) not valid;
alter table public.prime_messages add constraint prime_dm_plan check(prime_private.check_plan(shared)) not valid;
alter table public.prime_events add constraint prime_event_plan check(prime_private.check_plan(plan)) not valid;
alter table public.prime_board add constraint prime_board_plan check(prime_private.check_plan(plan)) not valid;
-- Relatório premium individual. O banco sempre lê o titular autenticado.
create function public.prime_plus_report() returns table(muscle text,load_kind text,sessions bigint,working_sets bigint,peak numeric) language sql stable security invoker set search_path='' as $$
 select t.muscle,t.load_kind,count(distinct s.id),count(*),max(t.weight)
 from public.prime_sets t join public.prime_sessions s on s.owner=t.owner and t.session_id=s.id
 where s.owner=auth.uid() and s.ended>extract(epoch from (now()-interval '90 days'))*1000 and t.done and not t.warm and t.unit='rep'
 and exists(select from public.prime_rights where owner=auth.uid() and plus_until>now())
 group by t.muscle,t.load_kind order by 4 desc
$$;
revoke execute on function prime_private.event_unit(),prime_private.check_plan(jsonb),public.prime_plus_report() from public,anon;
grant execute on function prime_private.check_plan(jsonb),public.prime_plus_report() to authenticated;
-- Fila de limpeza para o processo servidor. Nunca editar storage.objects diretamente.
grant select on public.prime_posts,public.prime_stories to service_role;
create function prime_private.orphans() returns table(path text) language sql stable security definer set search_path='' as $$
 select o.name from storage.objects o where o.bucket_id='prime-media' and o.created_at<now()-interval '1 hour'
 and not exists(select from public.prime_posts p where p.media=o.name)
 and not exists(select from public.prime_stories s where s.media=o.name and s.created_at>now()-interval '24 hours')
 order by o.created_at limit 200
$$;
create function public.prime_orphans() returns table(path text) language sql stable security invoker set search_path='' as $$select * from prime_private.orphans()$$;
revoke execute on function prime_private.orphans(),public.prime_orphans() from public,anon,authenticated;
grant usage on schema prime_private to service_role;
grant execute on function prime_private.orphans(),public.prime_orphans() to service_role;
commit;
