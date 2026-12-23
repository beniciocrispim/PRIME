-- PRIME 2.0.0 | Preserva IDs, revisões e registros da versão 1.
begin;
create table public.prime_sessions(
 owner uuid references auth.users on delete cascade, id text, plan text, title text, started bigint, ended bigint, event_id text, snapshot jsonb not null, primary key(owner,id)
);
create table public.prime_sets(
 owner uuid, session_id text, position int, serial int, movement text, muscle text, equipment text, load_kind text, setup text, weight numeric, quantity integer, unit text, warm boolean, rir text, note text, done boolean,
 primary key(owner,session_id,position,serial), foreign key(owner,session_id) references public.prime_sessions on delete cascade);
create index prime_session_time on public.prime_sessions(owner,ended);
create function prime_private.project_vault(who uuid,v jsonb) returns void language plpgsql security definer set search_path='' as $$
declare h jsonb; seen text[]:='{}'; sid text;
begin
 for h in select value from jsonb_array_elements(coalesce(v->'history','[]')||jsonb_build_array(v->'active')) loop
 sid:=h->>'id';
 if sid is null or sid=any(seen) then continue;end if;
 seen:=array_append(seen,sid);
 insert into public.prime_sessions values(who,sid,h->>'planId',h->>'name',(h->>'start')::bigint,(h->>'end')::bigint,h->>'eventId',h)
 on conflict(owner,id) do update set title=excluded.title,ended=excluded.ended,snapshot=excluded.snapshot,event_id=excluded.event_id,plan=excluded.plan,started=excluded.started where public.prime_sessions.snapshot is distinct from excluded.snapshot;
 if found then
 delete from public.prime_sets where owner=who and session_id=sid;
 insert into public.prime_sets
 select who,sid,i,j,x->>'name',x->>'group',concat_ws(' · ',coalesce(nullif(x->>'variant',''),x->>'gear'),x->>'station'),coalesce(x->>'mode','legacy'),x->>'setup',
 case when s->>'done'='true' then (s->>'weight')::numeric end,case when s->>'done'='true' then (s->>'reps')::int end,x->>'unit',coalesce((s->>'warm')::boolean,s->>'note' ilike '%aquecimento%',false),s->>'rir',s->>'comment',s->>'done'='true'
 from jsonb_array_elements(h->'items') with ordinality a(x,i) cross join lateral jsonb_array_elements(x->'sets') with ordinality b(s,j);
 end if;
 end loop;
 delete from public.prime_sessions where owner=who and not(id=any(seen));
end;$$;
create function prime_private.refresh_vault() returns trigger language plpgsql security definer set search_path='' as $$begin
 perform prime_private.project_vault(new.id,new.payload);return new;
end;$$;
create trigger prime_projection after insert or update on public.prime_vault for each row execute function prime_private.refresh_vault();
select prime_private.project_vault(id,payload) from public.prime_vault;
create table public.prime_rights(
 owner uuid primary key references auth.users on delete cascade,
 social_ok boolean not null default false, moderator boolean not null default false, plus_until timestamptz, professional boolean not null default false
);
create table public.prime_mutes(owner uuid default auth.uid() references public.prime_profiles on delete cascade,target uuid references public.prime_profiles on delete cascade,primary key(owner,target),check(owner<>target));
create table public.prime_support(id uuid primary key default gen_random_uuid(),author uuid default auth.uid() not null references auth.users on delete cascade,category text not null check(category in ('Suporte','Privacidade','Academia','Personal','Correção','Equipamento')),body text not null check(length(trim(body)) between 5 and 1200), answer text check(length(answer)<=1500),created_at timestamptz default now() not null);
create index prime_support_by on public.prime_support(author,created_at);
alter table public.prime_profiles add column interests text not null default '' check(length(interests)<=100),add column achievement text not null default '' check(length(achievement)<=90);
grant insert(interests,achievement),update(interests,achievement) on public.prime_profiles to authenticated;
alter table public.prime_reports add column resolution text check(length(resolution)<=220);
alter table public.prime_messages add column delivered_at timestamptz,add column read_at timestamptz;
alter table public.prime_posts add column media text;
alter table public.prime_stories add column media text,add column viewer uuid references public.prime_profiles on delete cascade;
grant insert(media) on public.prime_posts to authenticated;
grant insert(media,viewer) on public.prime_stories to authenticated;
create function prime_private.adult() returns boolean language sql stable security definer set search_path='' as $$select exists(select from public.prime_rights where owner=auth.uid() and social_ok)$$;
create function prime_private.staff() returns boolean language sql stable security definer set search_path='' as $$select exists(select from public.prime_rights where owner=auth.uid() and moderator)$$;
create or replace function prime_private.allowed(other uuid) returns boolean language sql stable security definer set search_path='' as $$
select auth.uid() is not null and (auth.uid()=other or (prime_private.adult() and exists(select from public.prime_rights where owner=other and social_ok) and not exists(select from public.prime_blocks where (owner=auth.uid() and target=other) or (target=auth.uid() and owner=other))))
$$;
do $$declare t text; begin
 foreach t in array array['prime_sessions','prime_sets','prime_rights','prime_mutes','prime_support'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from public,anon,authenticated',t);
 execute format('grant select on public.%I to authenticated',t);
 execute format('create policy registered_only on public.%I as restrictive for all to authenticated using ((select auth.uid()) is not null and coalesce((select auth.jwt()->>''is_anonymous''),''false'')=''false'')',t);
 if t<>'prime_support' then execute format('create policy mine on public.%I for select to authenticated using(owner=(select auth.uid()))',t);end if;
 end loop;
 foreach t in array array['prime_links','prime_likes','prime_comments','prime_posts','prime_messages','prime_stories'] loop
 execute format('create policy protected_mode on public.%I as restrictive for all to authenticated using ((select prime_private.adult()))',t);
 end loop;
end;$$;
create policy private_profile on public.prime_profiles as restrictive for all to authenticated using (id=auth.uid() or prime_private.allowed(id)) with check (prime_private.adult() or (not listed and gym='' and city=''));
create policy targeted_story on public.prime_stories as restrictive for select to authenticated using(viewer is null or author=auth.uid() or viewer=auth.uid());
create policy private_story on public.prime_stories as restrictive for insert to authenticated with check(viewer is null or prime_private.friend(viewer));
grant insert(target),delete on public.prime_mutes to authenticated;
grant select on public.prime_mutes,public.prime_rights to service_role;
create policy mute_target on public.prime_mutes for insert to authenticated with check(owner=auth.uid() and prime_private.allowed(target));
create policy unmute on public.prime_mutes for delete to authenticated using(owner=auth.uid());
create policy muted_alert on public.prime_alerts as restrictive for select to authenticated using(not exists(select from public.prime_mutes where target=actor));
create policy muted_feed on public.prime_posts as restrictive for select to authenticated using(not exists(select from public.prime_mutes where target=prime_posts.author));
create policy muted_stories on public.prime_stories as restrictive for select to authenticated using(not exists(select from public.prime_mutes where target=prime_stories.author));
grant insert(category,body),update(answer) on public.prime_support to authenticated;
create policy support_read on public.prime_support for select to authenticated using(author=auth.uid() or prime_private.staff());
create policy support_post on public.prime_support for insert to authenticated with check(author=auth.uid());
create policy support_answer on public.prime_support for update to authenticated using(prime_private.staff());
create trigger prime_limit before insert on public.prime_support for each row execute function prime_private.limit_write();
grant select,update(resolution) on public.prime_reports to authenticated;
create policy manage_reports on public.prime_reports for select to authenticated using(prime_private.staff());
create policy resolve on public.prime_reports for update to authenticated using(prime_private.staff());
grant update(delivered_at,read_at) on public.prime_messages to authenticated;
create policy receipt on public.prime_messages for update to authenticated using(recipient=auth.uid() and prime_private.friend(sender));
create function prime_private.stamp_receipt() returns trigger language plpgsql set search_path='' as $$
begin
 new.delivered_at:=coalesce(old.delivered_at,now());
 new.read_at:=coalesce(old.read_at,case when new.read_at is not null then now() end);
 return new;
end;$$;
create trigger prime_receipt before update on public.prime_messages for each row execute function prime_private.stamp_receipt();
revoke execute on all functions in schema prime_private from public,anon;
revoke execute on function prime_private.project_vault(uuid,jsonb),prime_private.refresh_vault(),prime_private.stamp_receipt() from authenticated;
grant execute on function prime_private.adult(),prime_private.staff() to authenticated;
commit;
