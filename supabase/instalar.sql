-- PRIME 4.4.1 | Somente para projeto novo.
begin;
-- PRIME 1.0 | Instalação única via SQL Editor em projeto Supabase dedicado.
-- Transação atômica. Não apaga objetos se já houver uma instalação.

create schema prime_private;
revoke all on schema prime_private from public, anon, authenticated;
grant usage on schema prime_private to authenticated;

create table public.prime_profiles (
 id uuid primary key references auth.users on delete cascade default auth.uid(),
 handle text not null unique check(handle ~ '^[a-z0-9_]{3,25}$'),
 name text not null check(length(trim(name)) between 1 and 48),
 bio text not null default '' check(length(bio)<=180),
 photo text not null default '' check(photo='' or (length(photo)<=64000 and photo ~ '^data:image/jpeg;base64,[A-Za-z0-9+/=]+$')),
 listed boolean not null default false,
 gym text not null default '' check(length(gym)<=70),
 city text not null default '' check(length(city)<=60),
 created_at timestamptz not null default now()
);
create table public.prime_vault (
 id uuid primary key default auth.uid() references auth.users on delete cascade,
 payload jsonb not null check(jsonb_typeof(payload)='object' and octet_length(payload::text)<=12000000),
 rev integer not null default 1 check(rev>0),
 updated_at timestamptz not null default now()
);
create table public.prime_links (
 id uuid primary key default gen_random_uuid(),
 sender uuid not null default auth.uid() references public.prime_profiles on delete cascade,
 recipient uuid not null references public.prime_profiles on delete cascade,
 accepted boolean not null default false,
 created_at timestamptz not null default now(),check(sender<>recipient)
);
create unique index prime_pair on public.prime_links(least(sender,recipient),greatest(sender,recipient));
create index prime_links_r on public.prime_links(recipient,accepted);
create index prime_links_s on public.prime_links(sender,accepted);
create table public.prime_blocks (
 owner uuid not null default auth.uid() references public.prime_profiles on delete cascade,
 target uuid not null references public.prime_profiles on delete cascade,
 primary key(owner,target),check(owner<>target)
);
create index prime_blocks_target on public.prime_blocks(target);
create table public.prime_posts (
 id uuid primary key default gen_random_uuid(), author uuid not null default auth.uid() references public.prime_profiles on delete cascade,
 body text not null check(length(trim(body)) between 1 and 1000),
 shared jsonb check(shared is null or (jsonb_typeof(shared)='object' and octet_length(shared::text)<=35000)),
 audience text not null default 'friends' check(audience in ('friends','members')),
 created_at timestamptz not null default now()
);
create index prime_posts_owner on public.prime_posts(author,created_at desc);
create index prime_posts_latest on public.prime_posts(created_at desc);
create table public.prime_comments (
 id uuid primary key default gen_random_uuid(), author uuid not null default auth.uid() references public.prime_profiles on delete cascade,
 post_id uuid not null references public.prime_posts on delete cascade,
 body text not null check(length(trim(body)) between 1 and 450),created_at timestamptz not null default now()
);
create index prime_comments_post on public.prime_comments(post_id,created_at);
create index prime_comments_owner on public.prime_comments(author);
create table public.prime_likes (
 post_id uuid not null references public.prime_posts on delete cascade,
 author uuid not null default auth.uid() references public.prime_profiles on delete cascade,primary key(post_id,author)
);
create index prime_likes_owner on public.prime_likes(author);
create table public.prime_messages (
 id uuid primary key default gen_random_uuid(),sender uuid not null default auth.uid() references public.prime_profiles on delete cascade,
 recipient uuid not null references public.prime_profiles on delete cascade,
 body text not null check(length(trim(body)) between 1 and 1500), created_at timestamptz not null default now(),check(sender<>recipient)
);
create index prime_messages_r on public.prime_messages(recipient,created_at desc);
create index prime_messages_s on public.prime_messages(sender,created_at desc);
create index prime_thread on public.prime_messages(sender,recipient,created_at desc);
create table public.prime_reports (
 id uuid primary key default gen_random_uuid(), author uuid not null default auth.uid() references auth.users on delete cascade,
 target uuid not null references public.prime_profiles on delete cascade,reason text not null check(length(trim(reason)) between 4 and 600),
 created_at timestamptz not null default now(),check(author<>target)
);
create index prime_reports_sender on public.prime_reports(author,created_at);
create index prime_reports_target on public.prime_reports(target);

-- As funções auxiliares só respondem a perguntas em relação ao usuário conectado.
create function prime_private.allowed(other uuid) returns boolean
 language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and not exists(select 1 from public.prime_blocks where
 (owner=auth.uid() and target=other) or (owner=other and target=auth.uid()))
$$;
create function prime_private.friend(other uuid) returns boolean
 language sql stable security definer set search_path='' as $$
 select prime_private.allowed(other) and exists(select 1 from public.prime_links where accepted and
 ((sender=auth.uid() and recipient=other) or (recipient=auth.uid() and sender=other)))
$$;
create function prime_private.connected(other uuid) returns boolean
 language sql stable security definer set search_path='' as $$
 select prime_private.allowed(other) and exists(select 1 from public.prime_links where
 ((sender=auth.uid() and recipient=other) or (recipient=auth.uid() and sender=other)))
$$;
create function prime_private.visible(other uuid) returns boolean
 language sql stable security definer set search_path='' as $$
 select prime_private.allowed(other) and exists(select 1 from public.prime_profiles where id=other and listed)
$$;
create function prime_private.disconnect() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.owner is distinct from auth.uid() then raise exception 'invalid owner'; end if;
 delete from public.prime_links where (sender=new.owner and recipient=new.target) or (sender=new.target and recipient=new.owner);
 return new;
end;$$;
create trigger prime_disconnect after insert on public.prime_blocks for each row execute function prime_private.disconnect();

-- Limites básicos por pessoa. O relógio e o autor são validados pelo servidor.
create function prime_private.limit_write() returns trigger language plpgsql security definer set search_path='' as $$
declare n int; lim int; col text; u uuid:=auth.uid();
begin
 if u is null then raise exception 'not authenticated'; end if;
 lim:=case tg_table_name when 'prime_messages' then 50 when 'prime_comments' then 18 when 'prime_links' then 12 else 6 end;
 col:=case when tg_table_name in ('prime_messages','prime_links') then 'sender' else 'author' end;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(u::text||tg_table_name));
 execute format('select count(*) from public.%I where %I=$1 and created_at > now()-interval ''1 minute''',tg_table_name,col) into n using u;
 if n>=lim then raise exception 'prime_rate_limit'; end if;
 return new;
end;$$;
create function prime_private.bump() returns trigger language plpgsql set search_path='' as $$
begin
 new.updated_at:=now();
 new.rev:=old.rev+1;
 return new;
end;$$;
create trigger prime_revision before update on public.prime_vault for each row execute function prime_private.bump();
do $$
declare t text;
begin
 foreach t in array array['prime_profiles','prime_vault','prime_posts','prime_comments','prime_likes','prime_messages','prime_links','prime_blocks','prime_reports'] loop
   execute format('alter table public.%I enable row level security', t);
   execute format('revoke all on public.%I from anon,authenticated,public',t);
   execute format('create policy registered_only on public.%I as restrictive for all to authenticated using ((select auth.uid()) is not null and coalesce((select auth.jwt() ->> ''is_anonymous''),''false'')=''false'') with check ((select auth.uid()) is not null and coalesce((select auth.jwt() ->> ''is_anonymous''),''false'')=''false'')',t);
   if t in ('prime_messages','prime_posts','prime_comments','prime_links','prime_reports') then
     execute format('create trigger prime_limit before insert on public.%I for each row execute function prime_private.limit_write()', t);
   end if;
 end loop;
end;$$;
revoke execute on all functions in schema prime_private from public,anon,authenticated;
grant execute on function prime_private.allowed(uuid),prime_private.friend(uuid),prime_private.connected(uuid),prime_private.visible(uuid) to authenticated;
grant select on public.prime_profiles,public.prime_vault,public.prime_links,public.prime_blocks,public.prime_posts,public.prime_comments,public.prime_likes,public.prime_messages to authenticated;
grant insert(handle,name,bio,photo,listed,gym,city),update(handle,name,bio,photo,listed,gym,city) on public.prime_profiles to authenticated;
grant insert(payload),update(payload) on public.prime_vault to authenticated;
grant insert(recipient),update(accepted),delete on public.prime_links to authenticated;
grant insert(target),delete on public.prime_blocks to authenticated;
grant insert(body,shared,audience),delete on public.prime_posts to authenticated;
grant insert(body,post_id),delete on public.prime_comments to authenticated;
grant insert(post_id),delete on public.prime_likes to authenticated;
grant insert(recipient,body),delete on public.prime_messages to authenticated;
grant insert(target,reason) on public.prime_reports to authenticated;
create policy profiles_read on public.prime_profiles for select to authenticated using(id=(select auth.uid()) or (listed and prime_private.allowed(id)) or prime_private.connected(id));
create policy profiles_add on public.prime_profiles for insert to authenticated with check(id=(select auth.uid()));
create policy profiles_modify on public.prime_profiles for update to authenticated using(id=(select auth.uid())) with check(id=(select auth.uid()));
create policy vault_own on public.prime_vault for all to authenticated using(id=(select auth.uid())) with check(id=(select auth.uid()));
create policy blocks_own on public.prime_blocks for all to authenticated using(owner=(select auth.uid())) with check(owner=(select auth.uid()) and prime_private.allowed(target));
create policy links_own on public.prime_links for select to authenticated using((select auth.uid()) in (sender,recipient));
create policy invite on public.prime_links for insert to authenticated with check(sender=(select auth.uid()) and not accepted and prime_private.visible(recipient));
create policy confirm on public.prime_links for update to authenticated using(recipient=(select auth.uid()) and not accepted and prime_private.allowed(sender)) with check(recipient=(select auth.uid()) and accepted and prime_private.allowed(sender));
create policy disconnect on public.prime_links for delete to authenticated using((select auth.uid()) in (sender,recipient));
create policy read_feed on public.prime_posts for select to authenticated using(author=(select auth.uid()) or prime_private.friend(author) or (audience='members' and prime_private.visible(author)));
create policy post on public.prime_posts for insert to authenticated with check(author=(select auth.uid()) and (audience='friends' or prime_private.visible(author)));
create policy remove_post on public.prime_posts for delete to authenticated using(author=(select auth.uid()));
create policy read_replies on public.prime_comments for select to authenticated using(prime_private.allowed(author) and exists(select from public.prime_posts where id=post_id));
create policy reply on public.prime_comments for insert to authenticated with check(author=(select auth.uid()) and exists(select from public.prime_posts where id=post_id));
create policy remove_reply on public.prime_comments for delete to authenticated using(author=(select auth.uid()) or exists(select from public.prime_posts where id=post_id and author=(select auth.uid())));
create policy read_likes on public.prime_likes for select to authenticated using(prime_private.allowed(author) and exists(select from public.prime_posts where id=post_id));
create policy like_post on public.prime_likes for insert to authenticated with check(author=(select auth.uid()) and exists(select from public.prime_posts where id=post_id));
create policy unlike on public.prime_likes for delete to authenticated using(author=(select auth.uid()));
create policy read_dm on public.prime_messages for select to authenticated using((sender=(select auth.uid()) and prime_private.friend(recipient)) or (recipient=(select auth.uid()) and prime_private.friend(sender)));
create policy send_dm on public.prime_messages for insert to authenticated with check(sender=(select auth.uid()) and prime_private.friend(recipient));
create policy remove_dm on public.prime_messages for delete to authenticated using(sender=(select auth.uid()));
create policy report_abuse on public.prime_reports for insert to authenticated with check(author=(select auth.uid()) and exists(select from public.prime_profiles where id=target));
-- A conta pode apagar exclusivamente a si mesma.
create function prime_private.erase_self() returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null then raise exception 'not authenticated'; end if;
 delete from auth.users where id=auth.uid();
end;$$;
create function public.prime_remove_account() returns void language sql security invoker set search_path='' as $$select prime_private.erase_self()$$;
revoke all on function prime_private.erase_self(),public.prime_remove_account() from public,anon;
grant execute on function prime_private.erase_self(),public.prime_remove_account() to authenticated;
do $$begin
 if exists(select from pg_publication where pubname='supabase_realtime') and not exists(select from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='prime_messages') then
  alter publication supabase_realtime add table public.prime_messages;
 end if;
end;$$;

-- PRIME 2.0. Somente se a versão 1 já estiver instalada.

alter table public.prime_messages add column shared jsonb check(shared is null or (jsonb_typeof(shared)='object' and octet_length(shared::text)<=35000));
grant insert(shared) on public.prime_messages to authenticated;

create table public.prime_stories (
 id uuid primary key default gen_random_uuid(),
 author uuid not null default auth.uid() references public.prime_profiles on delete cascade,
 body text not null check(length(trim(body)) between 1 and 320),
 image text not null default '' check(image='' or (length(image)<=190000 and image ~ '^data:image/jpeg;base64,[A-Za-z0-9+/=]+$')),
 theme smallint not null default 0 check(theme between 0 and 4),
 shared jsonb check(shared is null or (jsonb_typeof(shared)='object' and octet_length(shared::text)<=35000)),
 created_at timestamptz not null default now()
);
create index prime_stories_latest on public.prime_stories(created_at desc);
create index prime_stories_by on public.prime_stories(author,created_at desc);

create table public.prime_events (
 id uuid primary key default gen_random_uuid(),
 author uuid not null default auth.uid() references public.prime_profiles on delete cascade,
 guest uuid references public.prime_profiles on delete cascade,
 title text not null check(length(trim(title)) between 1 and 75),
 starts_at timestamptz not null,
 minutes int not null default 60 check(minutes between 5 and 360),
 place text not null default '' check(length(place)<=90),
 plan jsonb check(plan is null or (jsonb_typeof(plan)='object' and octet_length(plan::text)<=35000)),
 status text not null default 'pending' check(status in ('pending','solo','accepted','declined','cancelled')),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 check(guest is null or guest<>author)
);
create index prime_events_by on public.prime_events(author,starts_at);
create index prime_events_guest on public.prime_events(guest,starts_at);
create index prime_events_rate on public.prime_events(author,created_at);

create table public.prime_alerts (
 id uuid primary key default gen_random_uuid(),
 actor uuid not null references public.prime_profiles on delete cascade,
 recipient uuid not null references public.prime_profiles on delete cascade,
 kind text not null check(kind in ('message','invite','friend','like','comment','meeting','accepted','declined','cancelled')),
 subject uuid not null, seen boolean not null default false, dispatched boolean not null default false,
 created_at timestamptz not null default now(),
 check(actor<>recipient)
);
create index prime_alerts_recipient on public.prime_alerts(recipient,created_at desc);
create index prime_alerts_actor on public.prime_alerts(actor,created_at desc);
create index prime_alerts_subject on public.prime_alerts(subject);
create table public.prime_devices (
 endpoint text primary key check(length(endpoint) between 20 and 1800),
 owner uuid not null references public.prime_profiles on delete cascade,
 keys jsonb not null check(octet_length(keys::text)<800),
 created_at timestamptz not null default now()
);
create index prime_devices_by on public.prime_devices(owner);
do $$declare t text;begin
 foreach t in array array['prime_stories','prime_events','prime_alerts','prime_devices'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from public,anon,authenticated',t);
  execute format('create policy registered_only on public.%I as restrictive for all to authenticated using ((select auth.uid()) is not null and coalesce((select auth.jwt() ->> ''is_anonymous''),''false'')=''false'') with check ((select auth.uid()) is not null and coalesce((select auth.jwt() ->> ''is_anonymous''),''false'')=''false'')',t);
 end loop;
 if exists(select 1 from pg_roles where rolname='service_role') then
  execute 'grant select,insert,update,delete on public.prime_devices to service_role';
  execute 'grant select,update(dispatched) on public.prime_alerts to service_role';
  execute 'grant select on public.prime_links,public.prime_blocks to service_role';
 end if;
end$$;
grant select,insert(body,theme,image,shared),delete on public.prime_stories to authenticated;
grant select,insert(guest,title,starts_at,minutes,place,plan),update(title,starts_at,minutes,place,plan,status),delete on public.prime_events to authenticated;
grant select,update(seen) on public.prime_alerts to authenticated;
create policy stories_view on public.prime_stories for select to authenticated
 using (created_at>now()-interval '24 hours' and (author=(select auth.uid()) or prime_private.friend(author)));
create policy stories_add on public.prime_stories for insert to authenticated with check(author=(select auth.uid()));
create policy stories_remove on public.prime_stories for delete to authenticated using(author=(select auth.uid()));
create policy events_read on public.prime_events for select to authenticated using(
 (author=(select auth.uid()) and (guest is null or prime_private.friend(guest))) or (guest=(select auth.uid()) and prime_private.friend(author)));
create policy events_add on public.prime_events for insert to authenticated
 with check(author=(select auth.uid()) and (guest is null or prime_private.friend(guest)));
create policy events_change on public.prime_events for update to authenticated using(
 (author=(select auth.uid()) and (guest is null or prime_private.friend(guest))) or (guest=(select auth.uid()) and prime_private.friend(author)));
create policy events_delete on public.prime_events for delete to authenticated using(author=(select auth.uid()) and guest is null);
create policy alerts_read on public.prime_alerts for select to authenticated using (recipient=(select auth.uid()) and prime_private.allowed(actor)
 and (kind in ('invite','like','comment') or prime_private.friend(actor)));
create policy alerts_seen on public.prime_alerts for update to authenticated using(recipient=(select auth.uid())) with check(recipient=(select auth.uid()) and seen);
create trigger prime_story_limit before insert on public.prime_stories for each row execute function prime_private.limit_write();
create trigger prime_event_limit before insert on public.prime_events for each row execute function prime_private.limit_write();
create function prime_private.event_rules() returns trigger language plpgsql set search_path='' as $$
declare edit boolean:=false;
begin
 if tg_op='INSERT' then
  new.status:=case when new.guest is null then 'solo' else 'pending' end;
  edit:=true;
 else
  if old.status='cancelled' then raise exception 'cancelled'; end if;
  edit:=(old.starts_at,old.title,old.minutes,old.place,old.plan) is distinct from (new.starts_at,new.title,new.minutes,new.place,new.plan);
  if auth.uid()=old.guest then
   if edit or old.starts_at<=now() or new.status not in ('accepted','declined') or new.status=old.status then raise exception 'invalid response'; end if;
  elsif auth.uid()=old.author then
   if edit then new.status:=case when new.guest is null then 'solo' else 'pending' end;
   elsif new.status<>'cancelled' then raise exception 'invalid transition';end if;
  else raise exception 'invalid actor';end if;
 end if;
 if edit and (new.starts_at<=now() or new.starts_at>now()+interval '2 years') then raise exception 'invalid date';end if;
 new.updated_at:=clock_timestamp();
 return new;
end;$$;
create trigger prime_event_guard before insert or update on public.prime_events for each row execute function prime_private.event_rules();

create function prime_private.social_event() returns trigger language plpgsql security definer set search_path='' as $$
declare kind text; dest uuid; item uuid; initiator uuid:=auth.uid();
begin
 if tg_table_name='prime_messages' then
  kind:='message';dest:=new.recipient;item:=new.id;
 elsif tg_table_name='prime_events' then
  if new.guest is null then return new; end if;
  dest:=case when initiator=new.author then new.guest else new.author end;
  item:=new.id;kind:=case when new.status='pending' then 'meeting' else new.status end;
  update public.prime_alerts set seen=true where recipient=initiator and subject=item;
 elsif tg_table_name='prime_links' then
  kind:=case when new.accepted then 'friend' else 'invite' end;
  dest:=case when new.accepted then new.sender else new.recipient end;
  item:=new.id;
  if new.accepted then update public.prime_alerts set seen=true where recipient=initiator and subject=item;end if;
 else
  kind:=case when tg_table_name='prime_likes' then 'like' else 'comment' end;
  select author into dest from public.prime_posts where id=new.post_id;
  item:=new.post_id;
  if kind='like' and exists(select 1 from public.prime_alerts a where a.actor=initiator and a.kind='like' and a.subject=item) then return new;end if;
 end if;
 if dest is not null and dest<>initiator and prime_private.allowed(dest) then
  insert into public.prime_alerts(actor,recipient,kind,subject) values(initiator,dest,kind,item);
 end if;
 return new;
end;$$;
create trigger prime_dm_event after insert on public.prime_messages for each row execute function prime_private.social_event();
create trigger prime_schedule_event after insert or update on public.prime_events for each row execute function prime_private.social_event();
create trigger prime_link_event after insert or update on public.prime_links for each row execute function prime_private.social_event();
create trigger prime_reply_event after insert on public.prime_comments for each row execute function prime_private.social_event();
create trigger prime_like_event after insert on public.prime_likes for each row execute function prime_private.social_event();

create function prime_private.cleanup() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_table_name='prime_stories' then
  delete from public.prime_stories where created_at<=now()-interval '24 hours';return new;
 end if;
 delete from public.prime_alerts where subject=old.id;
 if tg_table_name='prime_links' then
  delete from public.prime_events where (author=old.recipient and guest=old.sender) or (guest=old.recipient and author=old.sender);
  delete from public.prime_alerts where (actor=old.recipient and recipient=old.sender) or (recipient=old.recipient and actor=old.sender);
 end if;
 return old;
end;$$;
create trigger prime_expired after insert on public.prime_stories for each row execute function prime_private.cleanup();
create trigger prime_deleted_post after delete on public.prime_posts for each row execute function prime_private.cleanup();
create trigger prime_deleted_dm after delete on public.prime_messages for each row execute function prime_private.cleanup();
create trigger prime_deleted_link after delete on public.prime_links for each row execute function prime_private.cleanup();
revoke execute on function prime_private.event_rules(),prime_private.social_event(),prime_private.cleanup() from public,anon,authenticated;
do $$declare t text;begin
 foreach t in array array['prime_alerts','prime_stories','prime_events'] loop
  if exists(select from pg_publication where pubname='supabase_realtime') and not exists(select from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename=t) then
   execute format('alter publication supabase_realtime add table public.%I',t);
  end if;
 end loop;
end$$;

-- PRIME 2.0.0 | Preserva IDs, revisões e registros da versão 1.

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


create function prime_private.normal(s text) returns text immutable language sql set search_path='' as $$
 select regexp_replace(translate(lower(s),'áàãâäéèêëíìîïóòôõöúùûüç','aaaaaeeeeiiiiooooouuuuc'),'[^a-z0-9]','','g')
$$;
create table public.prime_cities(id uuid primary key default gen_random_uuid(),city text not null check(length(trim(city)) between 2 and 55),uf text not null check(uf ~ '^[A-Z]{2}$'));
create unique index prime_city_key on public.prime_cities(prime_private.normal(city),uf);
create table public.prime_gyms(id uuid primary key default gen_random_uuid(), city_id uuid not null references public.prime_cities, brand text not null check(length(trim(brand)) between 2 and 60),unit text not null check(length(trim(unit)) between 1 and 60),equipment text[] not null default '{}',verified boolean not null default false);
create unique index prime_gym_key on public.prime_gyms(city_id,prime_private.normal(brand),prime_private.normal(unit));
create table public.prime_managers(owner uuid references auth.users on delete cascade,gym uuid references public.prime_gyms,primary key(owner,gym));
create table public.prime_rooms(id uuid primary key default gen_random_uuid(),author uuid default auth.uid() references public.prime_profiles on delete cascade,gym uuid unique references public.prime_gyms,title text not null check(length(trim(title)) between 2 and 70),goal int not null default 3 check(goal between 1 and 7),created_at timestamptz default now(),check((author is null)<>(gym is null)));
create table public.prime_members(room uuid references public.prime_rooms on delete cascade,owner uuid default auth.uid() references public.prime_profiles on delete cascade,accepted boolean not null default false,primary key(room,owner));
create index prime_members_owner on public.prime_members(owner);
create table public.prime_board(id uuid primary key default gen_random_uuid(),author uuid not null default auth.uid() references public.prime_profiles on delete cascade,room uuid not null references public.prime_rooms on delete cascade,body text not null check(length(trim(body)) between 1 and 800),plan jsonb check(plan is null or (jsonb_typeof(plan)='object' and octet_length(plan::text)<=35000)), created_at timestamptz default now());
create index prime_board_at on public.prime_board(room,created_at);
create index prime_board_author on public.prime_board(author,created_at);
create table public.prime_finish(event uuid references public.prime_events on delete cascade,owner uuid default auth.uid() references public.prime_profiles on delete cascade, primary key(event,owner));
create table public.prime_content(slug text primary key,kind text not null check(kind in ('tip','plan','exercise')),body jsonb not null,reviewed_on date,reviewer text,check(reviewed_on is null or length(trim(reviewer))>1 and reviewer is not null));
create table public.prime_programs(id uuid primary key default gen_random_uuid(),owner uuid default auth.uid() references auth.users on delete cascade,draft jsonb not null check(octet_length(draft::text)<50000));
create table public.prime_planning(id uuid primary key default gen_random_uuid(),owner uuid default auth.uid() references auth.users on delete cascade,week date not null,plan jsonb not null check(octet_length(plan::text)<100000),unique(owner,week));
do $$declare t text;begin
 foreach t in array array['cities','gyms','managers','rooms','members','board','finish','content','programs','planning'] loop
 t:='prime_'||t;
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from public,anon,authenticated',t);
 execute format('grant select on public.%I to authenticated',t);
 execute format('create policy registered_only on public.%I as restrictive for all to authenticated using ((select auth.uid()) is not null and coalesce((select auth.jwt()->>''is_anonymous''),''false'')=''false'')',t);
 end loop;
 foreach t in array array['prime_rooms','prime_board'] loop
 execute format('create trigger prime_limit before insert on public.%I for each row execute function prime_private.limit_write()',t);
 end loop;
end$$;
create function prime_private.in_room(r uuid,accepted_only boolean) returns boolean language sql stable security definer set search_path='' as $$
 select prime_private.adult() and exists(select from public.prime_rooms a left join public.prime_members m on m.room=a.id and m.owner=auth.uid() where a.id=r and (a.author=auth.uid() or ((a.gym is not null or prime_private.friend(a.author)) and m.owner is not null and (m.accepted or not accepted_only))))
$$;
create function prime_private.owner_room(r uuid) returns boolean language sql stable security definer set search_path='' as $$
 select prime_private.adult() and exists(select from public.prime_rooms a where a.id=r and (a.author=auth.uid() or exists(select from public.prime_managers m where m.gym=a.gym and m.owner=auth.uid())))
$$;
create policy catalog on public.prime_cities for select to authenticated using(true);
create policy units on public.prime_gyms for select to authenticated using(verified or prime_private.staff());
create policy admin_gym on public.prime_managers for select to authenticated using(owner=auth.uid());
create policy catalog_room on public.prime_rooms for select to authenticated using(prime_private.adult() and (author=auth.uid() or gym is not null or prime_private.in_room(id,false)));
grant insert(title,goal),update(goal),delete on public.prime_rooms to authenticated;
create policy add_group on public.prime_rooms for insert to authenticated with check(prime_private.adult() and author=auth.uid() and gym is null);
create policy challenges on public.prime_rooms for update to authenticated using(prime_private.owner_room(id));
create policy remove_group on public.prime_rooms for delete to authenticated using(author=auth.uid());
grant insert(room,owner,accepted),update(accepted),delete on public.prime_members to authenticated;
create policy room_invites on public.prime_members for select to authenticated using(owner=auth.uid() or (prime_private.in_room(room,true) and accepted and prime_private.allowed(owner)) or prime_private.owner_room(room));
create policy enroll on public.prime_members for insert to authenticated with check(
 prime_private.adult() and exists(select from public.prime_rooms r where r.id=room and (
 (r.author=auth.uid() and prime_private.friend(owner) and not accepted)
 or (r.gym is not null and owner=auth.uid() and accepted))));
create policy accept_room on public.prime_members for update to authenticated using(owner=auth.uid() and prime_private.in_room(room,false) and not accepted) with check(owner=auth.uid() and accepted);
create policy leave_room on public.prime_members for delete to authenticated using(owner=auth.uid() or prime_private.owner_room(room));
grant insert(room,body,plan),delete on public.prime_board to authenticated;
create policy board_read on public.prime_board for select to authenticated using(prime_private.in_room(room,true) and prime_private.allowed(author) and not exists(select from public.prime_mutes where target=prime_board.author));
create policy board_write on public.prime_board for insert to authenticated with check(author=auth.uid() and prime_private.in_room(room,true));
create policy board_delete on public.prime_board for delete to authenticated using(author=auth.uid() or prime_private.owner_room(room) or prime_private.staff());
create policy room_profiles on public.prime_profiles for select to authenticated using(prime_private.allowed(id) and exists(select from public.prime_members m where m.owner=prime_profiles.id and m.accepted and prime_private.in_room(m.room,true)));
grant insert(event),delete on public.prime_finish to authenticated;
create policy finish_add on public.prime_finish for insert to authenticated with check(owner=auth.uid() and exists(select from public.prime_events e where e.id=event and e.status='accepted') and exists(select from public.prime_sessions s where s.owner=auth.uid() and s.ended is not null and s.event_id=event::text));
create policy finish_read on public.prime_finish for select to authenticated using(exists(select from public.prime_events e where e.id=event and e.status='accepted'));
create policy finish_delete on public.prime_finish for delete to authenticated using(owner=auth.uid());
create policy published on public.prime_content for select to authenticated using(reviewed_on is not null);
grant insert(draft),update(draft),delete on public.prime_programs to authenticated;
grant insert(week,plan),update(plan),delete on public.prime_planning to authenticated;
create policy pro on public.prime_programs for all to authenticated using(owner=auth.uid() and exists(select from public.prime_rights where owner=auth.uid() and professional));
create policy premium on public.prime_planning for all to authenticated using(owner=auth.uid() and exists(select from public.prime_rights where owner=auth.uid() and plus_until>now()));
create function prime_private.manage(ticket uuid,answer_text text,brand_name text,unit_name text,city_name text,state_code text,unit_id uuid,gear text[]) returns void language plpgsql security definer set search_path='' as $$
declare cid uuid; uid uuid;
begin
 if not prime_private.staff() or not exists(select from public.prime_support where id=ticket and category in ('Academia','Equipamento','Correção') and answer is null) then raise exception 'unauthorized'; end if;
 insert into public.prime_cities(city,uf) values(trim(city_name),upper(trim(state_code))) on conflict do nothing;
 select id into cid from public.prime_cities where prime_private.normal(city)=prime_private.normal(city_name) and uf=upper(trim(state_code));
 if unit_id is null then
 insert into public.prime_gyms(city_id,brand,unit,verified,equipment) values(cid,trim(brand_name),trim(unit_name),true,gear) returning id into uid;
 insert into public.prime_rooms(gym,author,title) values(uid,null,left(brand_name||' · '||unit_name,70));
 else
 update public.prime_gyms set city_id=cid,brand=trim(brand_name),unit=trim(unit_name),equipment=gear where id=unit_id;
 if not found then raise exception 'unit';end if;
 update public.prime_rooms set title=left(brand_name||' · '||unit_name,70) where gym=unit_id;
 end if;
 update public.prime_support set answer=answer_text where id=ticket;
end;$$;
create function public.prime_review_gym(ticket uuid,answer_text text,brand_name text,unit_name text,city_name text,state_code text,unit_id uuid,gear text[]) returns void language sql security invoker set search_path='' as $$select prime_private.manage($1,$2,$3,$4,$5,$6,$7,$8)$$;
create function prime_private.metrics(g uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb; n int;
begin
 if g is null then
 if not prime_private.staff() then raise exception 'unauthorized'; end if;
 with totals as (select a.id,a.created_at,min(to_timestamp(s.ended/1000.0)) first_at,max(to_timestamp(s.ended/1000.0)) last_at from public.prime_profiles a left join public.prime_sessions s on s.owner=a.id group by a.id)
 select jsonb_build_object('Perfis',count(*),'Ativação em 24 h',count(*) filter(where first_at<=created_at+interval '1 day'),'Primeiro treino',count(first_at),'Retorno em outro dia',count(*) filter(where last_at::date>first_at::date),'Retorno após 7 dias',count(*) filter(where last_at>=first_at+interval '7 days'),'Convites aceitos', (select count(*) from public.prime_events where status='accepted')) into result from totals;
 else
 if not exists(select from public.prime_managers where gym=g and owner=auth.uid()) then raise exception 'unauthorized';end if;
 select count(*) into n from public.prime_members m join public.prime_rooms r on m.room=r.id where r.gym=g and m.accepted;
 if n<10 then return jsonb_build_object('Amostra insuficiente','Mínimo de 10 participantes');end if;
 select jsonb_build_object('Participantes',n,'Autores ativos em 30 dias',count(distinct b.author),'Publicações em 30 dias',count(*)) into result from public.prime_board b join public.prime_rooms r on r.id=b.room where r.gym=g and b.created_at>=now()-interval '30 days';
 end if;
 return result;
end;$$;
create function public.prime_metrics(g uuid default null) returns jsonb language sql stable security invoker set search_path='' as $$select prime_private.metrics(g)$$;
revoke execute on all functions in schema prime_private from public,anon;
revoke execute on function public.prime_review_gym(uuid,text,text,text,text,text,uuid,text[]), public.prime_metrics(uuid) from public,anon;
grant execute on function public.prime_review_gym(uuid,text,text,text,text,text,uuid,text[]),public.prime_metrics(uuid),prime_private.manage(uuid,text,text,text,text,text,uuid,text[]),prime_private.metrics(uuid),prime_private.in_room(uuid,boolean),prime_private.owner_room(uuid),prime_private.normal(text) to authenticated;

-- Requer Storage do Supabase.

insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types) values ('prime-media','prime-media',false,196608,array['image/jpeg']);
alter table public.prime_posts add constraint prime_media_post check(media is null or (split_part(media,'/',1)=author::text and media ~ '^[a-f0-9-]+/post-[a-f0-9-]+\.jpg$'));
alter table public.prime_stories add constraint prime_media_story check(media is null or (split_part(media,'/',1)=author::text and media ~ '^[a-f0-9-]+/story-[a-f0-9-]+\.jpg$'));
create unique index prime_post_file on public.prime_posts(media);
create unique index prime_story_file on public.prime_stories(media);
create policy prime_files_add on storage.objects for insert to authenticated with check(
 bucket_id='prime-media' and split_part(name,'/',1)=(select auth.uid())::text and name ~ '^[a-f0-9-]+/(post|story)-[a-f0-9-]+\.jpg$' and prime_private.adult() and coalesce(auth.jwt()->>'is_anonymous','false')='false');
create policy prime_files_read on storage.objects for select to authenticated using(
 bucket_id='prime-media' and coalesce(auth.jwt()->>'is_anonymous','false')='false' and
 (split_part(name,'/',1)=(select auth.uid())::text or exists(select from public.prime_posts p where p.media=storage.objects.name) or exists(select from public.prime_stories s where s.media=storage.objects.name)));
create policy prime_files_delete on storage.objects for delete to authenticated using(bucket_id='prime-media' and split_part(name,'/',1)=(select auth.uid())::text and coalesce(auth.jwt()->>'is_anonymous','false')='false');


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


-- Objetos de progresso só podem ser lidos pelo próprio titular.
-- A restrição de caminho em posts e stories impede anexar uma foto privada.
create policy prime_progress_upload on storage.objects for insert to authenticated with check(
 bucket_id='prime-media' and split_part(name,'/',1)=auth.uid()::text and name ~ '^[a-f0-9-]+/progress-[a-f0-9-]+\.jpg$'
 and coalesce(auth.jwt()->>'is_anonymous','false')='false');
create or replace function prime_private.orphans() returns table(path text) language sql stable security definer set search_path='' as $$
 select o.name from storage.objects o where o.bucket_id='prime-media' and o.created_at<now()-interval '1 hour'
 and o.name ~ '^[a-f0-9-]+/(story|post)-[a-f0-9-]+\.jpg$'
 and not exists(select from public.prime_posts p where p.media=o.name)
 and not exists(select from public.prime_stories s where s.media=o.name and s.created_at>now()-interval '24 hours')
 order by o.created_at limit 200
$$;
-- Um convite de grupo não pode revelar uma relação entre terceiros.
create policy only_active_members on public.prime_members as restrictive for select to authenticated using(owner=auth.uid() or (prime_private.allowed(owner) and prime_private.in_room(room,true)));
create index prime_room_author on public.prime_rooms(author,created_at);
create index prime_story_viewer on public.prime_stories(viewer);
create index prime_mute_target on public.prime_mutes(target);
create index prime_event_unit on public.prime_events(gym_id);
create index prime_program_owner on public.prime_programs(owner);
create index prime_finish_owner on public.prime_finish(owner);

-- Índice de relacionamento da unidade e restrição de execução direta do event trigger gerenciado.
create index if not exists prime_managers_gym_idx on public.prime_managers(gym);
do $$ begin
 if exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='rls_auto_enable' and p.pronargs=0 and p.prorettype='event_trigger'::regtype) then
  revoke execute on function public.rls_auto_enable() from public,anon,authenticated;
 end if;
end $$;

-- Decisions are restricted to the responsible moderator. Training stays available.
create function prime_private.moderate_social(ticket_id uuid, decision text, explanation text) returns void
language plpgsql security definer set search_path='' as $$
declare subject uuid;
begin
 if auth.uid() is null or not prime_private.staff() or coalesce(auth.jwt()->>'is_anonymous','false')='true' then
   raise exception 'unauthorized' using errcode='42501';
 end if;
 if explanation is null or length(trim(explanation)) not between 4 and 220 then raise exception 'invalid_reason'; end if;
 if decision='approve_adult' then
   select author into subject from public.prime_support
   where id=ticket_id and category='Privacidade' and answer is null and body='Solicito verificação de maioridade para acessar a comunidade.' for update;
   if subject is null or subject=auth.uid() then raise exception 'invalid_ticket'; end if;
   -- A moderator must have confirmed adulthood outside the application.
   insert into public.prime_rights(owner,social_ok) values(subject,true)
   on conflict(owner) do update set social_ok=true;
   update public.prime_support set answer='Acesso social aprovado após verificação. '||trim(explanation) where id=ticket_id;
 elsif decision='suspend' then
   select target into subject from public.prime_reports where id=ticket_id and resolution is null for update;
   if subject is null or subject=auth.uid() or exists(select from public.prime_rights where owner=subject and moderator) then raise exception 'invalid_ticket'; end if;
   insert into public.prime_rights(owner,social_ok) values(subject,false)
   on conflict(owner) do update set social_ok=false;
   update public.prime_reports set resolution=left('Acesso social suspenso. '||trim(explanation),220) where id=ticket_id;
 else raise exception 'invalid_decision';
 end if;
end;$$;
revoke all on function prime_private.moderate_social(uuid,text,text) from public,anon;
grant execute on function prime_private.moderate_social(uuid,text,text) to authenticated;
create function public.prime_moderate_social(ticket_id uuid, decision text, explanation text) returns void
language sql security invoker set search_path='' as $$select prime_private.moderate_social($1,$2,$3)$$;
revoke all on function public.prime_moderate_social(uuid,text,text) from public,anon;
grant execute on function public.prime_moderate_social(uuid,text,text) to authenticated;


-- Nullable for compatibility with every existing publication and older clients.
-- Track IDs refer only to original, bundled PRIME audio. No external URL or upload.
alter table public.prime_posts add column soundtrack text
  check (soundtrack is null or soundtrack in ('pulso','foco','impulso','ritmo','respiro'));
alter table public.prime_stories add column soundtrack text
  check (soundtrack is null or soundtrack in ('pulso','foco','impulso','ritmo','respiro'));
grant insert(soundtrack) on public.prime_posts to authenticated;
grant insert(soundtrack) on public.prime_stories to authenticated;
-- SELECT and DELETE remain governed by existing audience, adult and block policies.


-- Conquistas coletivas não identificáveis. Independente da permissão social adulta.
-- Dados pessoais, texto livre, mídia, horários e vínculos não fazem parte desta API.
create table prime_private.community_posts (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null references public.prime_profiles(id) on delete cascade,
  day date not null default current_date,
  kind text not null check (kind in ('workout','first','return','rest','mobility')),
  unique(owner,day)
);
create index community_posts_day on prime_private.community_posts(day desc,id);
create table prime_private.community_support (
  post_id uuid not null references prime_private.community_posts(id) on delete cascade,
  owner uuid not null references public.prime_profiles(id) on delete cascade,
  primary key(post_id,owner)
);
create index community_support_owner on prime_private.community_support(owner);
create table prime_private.community_hidden (
  post_id uuid not null references prime_private.community_posts(id) on delete cascade,
  owner uuid not null references public.prime_profiles(id) on delete cascade,
  primary key(post_id,owner)
);
create index community_hidden_owner on prime_private.community_hidden(owner);
alter table prime_private.community_posts enable row level security;
alter table prime_private.community_support enable row level security;
alter table prime_private.community_hidden enable row level security;
revoke all on prime_private.community_posts,prime_private.community_support,prime_private.community_hidden from public,anon,authenticated;

-- Auxiliar interna: sem conta anônima, banida, apagada ou com suspensão vigente.
create function prime_private.community_active(member uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select from auth.users u join public.prime_profiles p on p.id=u.id
 where u.id=member and not coalesce(u.is_anonymous,false)
 and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now()))
 and not (exists(select from public.prime_reports r where r.target=member and r.resolution like 'Acesso social suspenso. %')
 and not exists(select from public.prime_rights r where r.owner=member and r.social_ok));
$$;
revoke all on function prime_private.community_active(uuid) from public,anon,authenticated;
-- Respeita bloqueios existentes sem aproveitar o gate exclusivo da rede adulta.
create function prime_private.community_visible(member uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and not exists(select from public.prime_blocks b
 where (b.owner=auth.uid() and b.target=member) or (b.target=auth.uid() and b.owner=member))
 and not exists(select from public.prime_mutes m where m.owner=auth.uid() and m.target=member)
$$;
revoke all on function prime_private.community_visible(uuid) from public,anon,authenticated;
create function prime_private.community_require() returns uuid
language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or coalesce(auth.jwt()->>'is_anonymous','false')='true'
 or not prime_private.community_active(auth.uid()) then
   raise exception 'community_access' using errcode='42501';
 end if;
 return auth.uid();
end;$$;
revoke all on function prime_private.community_require() from public,anon,authenticated;

-- Apenas a projeção mínima sai do banco: nem owner, nem perfil, nem horário.
create function prime_private.community_feed() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare me uuid:=prime_private.community_require();
begin
 return jsonb_build_object(
 'today',current_date,
 'published',exists(select from prime_private.community_posts p where p.owner=me and p.day=current_date),
 'posts',coalesce((
 select jsonb_agg(jsonb_build_object('id',p.id,'kind',p.kind,'day',p.day,'mine',p.owner=me,
 'supported',exists(select from prime_private.community_support s where s.post_id=p.id and s.owner=me),
 'supports',(select count(*) from prime_private.community_support s where s.post_id=p.id and prime_private.community_active(s.owner) and prime_private.community_visible(s.owner)))
 order by p.day desc,p.id)
 from (select p.* from prime_private.community_posts p
 where p.day between current_date-13 and current_date
 and prime_private.community_active(p.owner) and prime_private.community_visible(p.owner)
 and not exists(select from prime_private.community_hidden h where h.post_id=p.id and h.owner=me)
 order by (p.owner=me) desc,p.day desc,p.id limit 60) p
 ),'[]'::jsonb));
end;$$;

create function prime_private.community_publish(milestone text) returns void
language plpgsql security definer set search_path='' as $$
declare me uuid:=prime_private.community_require();
begin
 if milestone is null or milestone not in ('workout','first','return','rest','mobility') then
   raise exception 'community_invalid' using errcode='22023';
 end if;
 insert into prime_private.community_posts(owner,kind) values(me,milestone);
end;$$;

create function prime_private.community_react(post uuid, enabled boolean) returns void
language plpgsql security definer set search_path='' as $$
declare me uuid:=prime_private.community_require();
begin
 if enabled is null or not exists(select from prime_private.community_posts p
 where p.id=post and p.owner<>me and p.day between current_date-13 and current_date
 and prime_private.community_active(p.owner) and prime_private.community_visible(p.owner)
 and not exists(select from prime_private.community_hidden h where h.post_id=post and h.owner=me)) then
   raise exception 'community_unavailable' using errcode='42501';
 end if;
 if enabled then
   insert into prime_private.community_support(post_id,owner) values(post,me) on conflict do nothing;
 else
   delete from prime_private.community_support where post_id=post and owner=me;
 end if;
end;$$;

create function prime_private.community_remove(post uuid) returns void
language plpgsql security definer set search_path='' as $$
declare me uuid:=prime_private.community_require();
begin
 delete from prime_private.community_posts where id=post and owner=me;
end;$$;

create function prime_private.community_hide(post uuid) returns void
language plpgsql security definer set search_path='' as $$
declare me uuid:=prime_private.community_require();
begin
 if exists(select from prime_private.community_posts p where p.id=post and p.owner<>me
 and p.day between current_date-13 and current_date and prime_private.community_active(p.owner)
 and prime_private.community_visible(p.owner)) then
   delete from prime_private.community_support where post_id=post and owner=me;
   insert into prime_private.community_hidden(post_id,owner) values(post,me) on conflict do nothing;
 end if;
end;$$;

-- RPCs públicas são invocadoras; o código privilegiado fica no schema privado.
create function public.prime_community_feed() returns jsonb language sql stable security invoker set search_path='' as $$select prime_private.community_feed()$$;
create function public.prime_community_publish(milestone text) returns void language sql security invoker set search_path='' as $$select prime_private.community_publish($1)$$;
create function public.prime_community_react(post uuid,enabled boolean) returns void language sql security invoker set search_path='' as $$select prime_private.community_react($1,$2)$$;
create function public.prime_community_remove(post uuid) returns void language sql security invoker set search_path='' as $$select prime_private.community_remove($1)$$;
create function public.prime_community_hide(post uuid) returns void language sql security invoker set search_path='' as $$select prime_private.community_hide($1)$$;
revoke all on function prime_private.community_feed(),prime_private.community_publish(text),prime_private.community_react(uuid,boolean),prime_private.community_remove(uuid),prime_private.community_hide(uuid),
 public.prime_community_feed(),public.prime_community_publish(text),public.prime_community_react(uuid,boolean),public.prime_community_remove(uuid),public.prime_community_hide(uuid) from public,anon,authenticated;
grant execute on function prime_private.community_feed(),prime_private.community_publish(text),prime_private.community_react(uuid,boolean),prime_private.community_remove(uuid),prime_private.community_hide(uuid),
 public.prime_community_feed(),public.prime_community_publish(text),public.prime_community_react(uuid,boolean),public.prime_community_remove(uuid),public.prime_community_hide(uuid) to authenticated;


-- Stories visuais e salas temáticas. Sem texto livre, identidade, contato ou mídia pessoal.
create table prime_private.community_cards (
 id uuid primary key default gen_random_uuid(),
 owner uuid not null references public.prime_profiles(id) on delete cascade,
 kind text not null check(kind in ('story','room')),
 channel text not null,
 phrase text not null,
 theme text not null default '',
 sticker text not null default '',
 day date not null default current_date,
 created_at timestamptz not null default now(),
 check((kind='story' and channel='' and phrase in ('workout','first','return','rest','mobility')
        and theme in ('lime','violet','sunset','ocean') and sticker in ('bolt','star','heart','leaf','check'))
       or (kind='room' and theme='' and sticker='' and (
        (channel='training' and phrase in ('trained','learning','encourage','technique'))
        or (channel='habits' and phrase in ('started','routine','smallsteps','back'))
        or (channel='recovery' and phrase in ('rest','mobility','sleep','balance')))))
);
create unique index community_story_once on prime_private.community_cards(owner,day) where kind='story';
create unique index community_room_once on prime_private.community_cards(owner,channel,phrase,day) where kind='room';
create index community_cards_feed on prime_private.community_cards(kind,channel,day desc,id);
create table prime_private.community_card_hidden (
 card uuid not null references prime_private.community_cards(id) on delete cascade,
 owner uuid not null references public.prime_profiles(id) on delete cascade,
 primary key(card,owner)
);
create index community_card_hidden_owner on prime_private.community_card_hidden(owner);
alter table prime_private.community_cards enable row level security;
alter table prime_private.community_card_hidden enable row level security;
revoke all on prime_private.community_cards,prime_private.community_card_hidden from public,anon,authenticated;
alter table prime_private.community_posts add column support_seen integer not null default 0 check(support_seen>=0);

create function prime_private.community_cards_list(card_kind text,room text) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare me uuid:=prime_private.community_require();
begin
 if card_kind is null or room is null or not ((card_kind='story' and room='') or (card_kind='room' and room in ('training','habits','recovery'))) then
   raise exception 'community_invalid' using errcode='22023';
 end if;
 return jsonb_build_object('today',current_date,
 'published',exists(select from prime_private.community_cards c where c.owner=me and c.kind='story' and c.day=current_date),
 'sent',coalesce((select jsonb_agg(c.phrase) from prime_private.community_cards c where c.owner=me and c.kind=card_kind and c.channel=room and c.day=current_date),'[]'::jsonb),
 'cards',coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'phrase',c.phrase,'theme',c.theme,'sticker',c.sticker,'day',c.day,'mine',c.owner=me) order by c.day desc,c.id)
 from (select c.* from prime_private.community_cards c
 where c.kind=card_kind and c.channel=room
 and ((card_kind='story' and c.created_at>now()-interval '24 hours') or (card_kind='room' and c.day>=current_date-2))
 and prime_private.community_active(c.owner) and prime_private.community_visible(c.owner)
 and not exists(select from prime_private.community_card_hidden h where h.card=c.id and h.owner=me)
 order by (c.owner=me) desc,c.day desc,c.id limit 60) c),'[]'::jsonb));
end;$$;

create function prime_private.community_card_publish(card_kind text,room text,preset text,card_theme text,card_sticker text) returns void
language plpgsql security definer set search_path='' as $$
declare me uuid:=prime_private.community_require();
begin
 -- A constraint da tabela valida toda combinação, em vez de confiar no cliente.
 insert into prime_private.community_cards(owner,kind,channel,phrase,theme,sticker)
 values(me,card_kind,room,preset,card_theme,card_sticker);
end;$$;

create function prime_private.community_card_dismiss(card_id uuid) returns void
language plpgsql security definer set search_path='' as $$
declare me uuid:=prime_private.community_require();
begin
 if exists(select from prime_private.community_cards c where c.id=card_id and c.owner=me) then
   delete from prime_private.community_cards c where c.id=card_id and c.owner=me;
 elsif exists(select from prime_private.community_cards c where c.id=card_id and c.created_at>now()-interval '3 days'
   and prime_private.community_active(c.owner) and prime_private.community_visible(c.owner)) then
   insert into prime_private.community_card_hidden(card,owner) values(card_id,me) on conflict do nothing;
 end if;
end;$$;

create function prime_private.community_activity() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare me uuid:=prime_private.community_require();
begin
 return coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'kind',p.kind,'day',p.day,'supports',p.n,'unread',p.n>p.support_seen) order by p.day desc)
 from (select p.id,p.kind,p.day,p.support_seen,(select count(*) from prime_private.community_support s
 where s.post_id=p.id and prime_private.community_active(s.owner) and prime_private.community_visible(s.owner)) n
 from prime_private.community_posts p where p.owner=me and p.day>=current_date-13) p where p.n>0),'[]'::jsonb);
end;$$;
create function prime_private.community_activity_seen() returns void
language plpgsql security definer set search_path='' as $$
declare me uuid:=prime_private.community_require();
begin
 update prime_private.community_posts p set support_seen=(select count(*)::int from prime_private.community_support s
 where s.post_id=p.id and prime_private.community_active(s.owner) and prime_private.community_visible(s.owner))
 where p.owner=me and p.day>=current_date-13;
end;$$;

create function public.prime_community_cards(card_kind text,room text) returns jsonb language sql stable security invoker set search_path='' as $$select prime_private.community_cards_list($1,$2)$$;
create function public.prime_community_card_publish(card_kind text,room text,preset text,card_theme text,card_sticker text) returns void language sql security invoker set search_path='' as $$select prime_private.community_card_publish($1,$2,$3,$4,$5)$$;
create function public.prime_community_card_dismiss(card_id uuid) returns void language sql security invoker set search_path='' as $$select prime_private.community_card_dismiss($1)$$;
create function public.prime_community_activity() returns jsonb language sql stable security invoker set search_path='' as $$select prime_private.community_activity()$$;
create function public.prime_community_activity_seen() returns void language sql security invoker set search_path='' as $$select prime_private.community_activity_seen()$$;
revoke all on function prime_private.community_cards_list(text,text),prime_private.community_card_publish(text,text,text,text,text),prime_private.community_card_dismiss(uuid),prime_private.community_activity(),prime_private.community_activity_seen(),
 public.prime_community_cards(text,text),public.prime_community_card_publish(text,text,text,text,text),public.prime_community_card_dismiss(uuid),public.prime_community_activity(),public.prime_community_activity_seen() from public,anon,authenticated;
grant execute on function prime_private.community_cards_list(text,text),prime_private.community_card_publish(text,text,text,text,text),prime_private.community_card_dismiss(uuid),prime_private.community_activity(),prime_private.community_activity_seen(),
 public.prime_community_cards(text,text),public.prime_community_card_publish(text,text,text,text,text),public.prime_community_card_dismiss(uuid),public.prime_community_activity(),public.prime_community_activity_seen() to authenticated;

-- Media foundation: private, account-scoped; no public exposure or changed social rights.

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('prime-private-media','prime-private-media',false,20000000,array['image/jpeg','video/mp4','video/webm'])
on conflict (id) do nothing;
create table public.prime_media_items (
 id uuid primary key,
 owner uuid not null references public.prime_profiles(id) on delete cascade,
 kind text not null check(kind in ('post','story','short','progress')),
 audience text not null default 'private' check(audience='private'),
 caption text not null default '' check(char_length(caption)<=1000),
 layout jsonb not null default '{}'::jsonb check(jsonb_typeof(layout)='object' and octet_length(layout::text)<=16000),
 status text not null default 'draft' check(status in ('draft','ready','deleting')),
 created_at timestamptz not null default now(),
 ready_at timestamptz,
 unique(owner,id)
);
create table public.prime_media_assets (
 id uuid primary key,
 item_id uuid not null,
 owner uuid not null,
 path text not null unique,
 media_kind text not null check(media_kind in ('photo','video')),
 mime text not null check(mime in ('image/jpeg','video/mp4','video/webm')),
 size int not null check(size between 1 and 20000000),
 width int not null check(width between 1 and 4096),
 height int not null check(height between 1 and 4096),
 duration_ms int not null default 0,
 position int not null check(position between 0 and 9),
 foreign key(owner,item_id) references public.prime_media_items(owner,id) on delete cascade,
 unique(item_id,position),
 check(path=owner::text||'/'||id::text||case mime when 'image/jpeg' then '.jpg' when 'video/mp4' then '.mp4' else '.webm' end),
 check((media_kind='photo' and mime='image/jpeg' and duration_ms=0 and size<=3000000) or
       (media_kind='video' and mime in ('video/mp4','video/webm') and duration_ms between 1 and 60000))
);
create index prime_media_items_owner on public.prime_media_items(owner,created_at desc,id);
create index prime_media_assets_item on public.prime_media_assets(item_id);
alter table public.prime_media_items enable row level security;
alter table public.prime_media_assets enable row level security;
grant select on public.prime_media_items,public.prime_media_assets to authenticated;
create policy prime_private_items_read on public.prime_media_items for select to authenticated using(owner=(select auth.uid()) and coalesce(auth.jwt()->>'is_anonymous','false')='false');
create policy prime_private_assets_read on public.prime_media_assets for select to authenticated using(owner=(select auth.uid()) and coalesce(auth.jwt()->>'is_anonymous','false')='false');
create policy prime_private_media_upload on storage.objects for insert to authenticated with check(
 bucket_id='prime-private-media' and coalesce(auth.jwt()->>'is_anonymous','false')='false' and
 exists(select 1 from public.prime_media_assets a join public.prime_media_items i on i.id=a.item_id
 where a.owner=(select auth.uid()) and a.path=storage.objects.name and i.status='draft')
);
create policy prime_private_media_read on storage.objects for select to authenticated using(
 bucket_id='prime-private-media' and split_part(name,'/',1)=(select auth.uid())::text and coalesce(auth.jwt()->>'is_anonymous','false')='false'
);
create policy prime_private_media_delete on storage.objects for delete to authenticated using(
 bucket_id='prime-private-media' and split_part(name,'/',1)=(select auth.uid())::text and coalesce(auth.jwt()->>'is_anonymous','false')='false'
);
-- Reserve one logical item atomically. The server serializes quotas per account. The client
-- may not update owner, audience, MIME, sizes, or status directly.
create function prime_private.media_reserve(item uuid, kind text, caption text, layout jsonb, files jsonb) returns void
language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); n int; part jsonb; aid uuid; mime text; p int:=0; existing int; total bigint; expected bigint;
begin
 if me is null or coalesce(auth.jwt()->>'is_anonymous','false')='true' then raise exception 'media_access' using errcode='42501'; end if;
 if not exists(select 1 from public.prime_profiles where id=me) then raise exception 'media_access' using errcode='42501'; end if;
 if item is null or kind is null or kind not in ('post','story','short','progress') or caption is null or char_length(caption)>1000
 or layout is null or jsonb_typeof(layout)<>'object' or octet_length(layout::text)>16000
 or files is null or jsonb_typeof(files)<>'array' then raise exception 'media_invalid' using errcode='22023'; end if;
 n:=jsonb_array_length(files);
 if n<1 or n>10 or (kind in ('story','short','progress') and n<>1) then raise exception 'media_invalid' using errcode='22023'; end if;
 perform pg_advisory_xact_lock(hashtext('prime-media:'||me::text));
 if exists(select 1 from public.prime_media_items where id=item) then
   if not exists(select 1 from public.prime_media_items where id=item and owner=me and prime_media_items.kind=media_reserve.kind and status in ('draft','ready'))
   then raise exception 'media_conflict' using errcode='23505'; end if;
   -- Repeated reservation is idempotent only with identical asset IDs/order/type/size.
   if (select count(*) from public.prime_media_assets where item_id=item)<>n then raise exception 'media_conflict' using errcode='23505'; end if;
   for part in select value from jsonb_array_elements(files) loop
     if not exists(select 1 from public.prime_media_assets a where a.item_id=item and a.owner=me and a.position=p and a.id=(part->>'id')::uuid
      and a.mime=part->>'mime' and a.size=(part->>'size')::int and a.width=(part->>'width')::int and a.height=(part->>'height')::int and a.duration_ms=(part->>'duration_ms')::int)
     then raise exception 'media_conflict' using errcode='23505'; end if; p:=p+1;
   end loop;
   return;
 end if;
 -- Only one incomplete reservation per owner prevents accumulating unverified
 -- objects while retries are in progress. Charge full object limit if a commit
 -- has not yet reconciled metadata.
 if exists(select 1 from public.prime_media_items where owner=me and status<>'ready') then
   raise exception 'media_pending' using errcode='22023';
 end if;
 select count(*),coalesce(sum(greatest(a.size,coalesce((to_jsonb(o)->'metadata'->>'size')::bigint,0))),0)
 into existing,total from public.prime_media_assets a left join storage.objects o
 on o.bucket_id='prime-private-media' and o.name=a.path where a.owner=me;
 select coalesce(sum((value->>'size')::bigint),0) into expected from jsonb_array_elements(files);
 -- Storage enforces 20 MB per object; reservation is charged at that ceiling
 -- until the server reconciles upload metadata. Reserve at most ten new
 -- objects at a time, and never exceed 200 MB actual+worst-case.
 if existing+n>40 or total+expected>100000000 or total+n*20000000>200000000 then
   raise exception 'media_quota' using errcode='22023';
 end if;
 insert into public.prime_media_items(id,owner,kind,caption,layout) values(item,me,kind,caption,layout);
 for part in select value from jsonb_array_elements(files) loop
    aid:=(part->>'id')::uuid; mime:=part->>'mime';
    if mime not in ('image/jpeg','video/mp4','video/webm') or (kind='short' and mime='image/jpeg') or (kind='story' and (part->>'duration_ms')::int>30000) then
       raise exception 'media_invalid' using errcode='22023'; end if;
    insert into public.prime_media_assets(id,item_id,owner,path,media_kind,mime,size,width,height,duration_ms,position)
    values(aid,item,me,me::text||'/'||aid::text||case mime when 'image/jpeg' then '.jpg' when 'video/mp4' then '.mp4' else '.webm' end,
       case when mime='image/jpeg' then 'photo' else 'video' end,mime,(part->>'size')::int,(part->>'width')::int,(part->>'height')::int,(part->>'duration_ms')::int,p);
    p:=p+1;
 end loop;
end;$$;
create function prime_private.media_commit(item uuid) returns void
language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid();
begin
 if me is null or coalesce(auth.jwt()->>'is_anonymous','false')='true' then raise exception 'media_access' using errcode='42501'; end if;
 if not exists(select 1 from public.prime_media_items where id=item and owner=me and status in ('draft','ready')) then raise exception 'media_access' using errcode='42501'; end if;
 if not exists(select 1 from public.prime_media_assets where item_id=item and owner=me) or exists(
  select 1 from public.prime_media_assets a where a.item_id=item and a.owner=me and not exists(
  select 1 from storage.objects o where o.bucket_id='prime-private-media' and o.name=a.path
  and to_jsonb(o)->'metadata'->>'size'=a.size::text and to_jsonb(o)->'metadata'->>'mimetype'=a.mime))
 then raise exception 'media_incomplete' using errcode='22023'; end if;
 if (select coalesce(sum(a.size),0) from public.prime_media_assets a join public.prime_media_items i on i.id=a.item_id where a.owner=me and (i.status='ready' or i.id=item))>100000000 then raise exception 'media_quota' using errcode='22023'; end if;
 update public.prime_media_items set status='ready',ready_at=coalesce(ready_at,now()) where id=item and owner=me;
end;$$;
create function prime_private.media_edit(item uuid, new_caption text, new_layout jsonb) returns void
language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or coalesce(auth.jwt()->>'is_anonymous','false')='true' then raise exception 'media_access' using errcode='42501'; end if;
 update public.prime_media_items set caption=new_caption,layout=new_layout where id=item and owner=auth.uid() and status='ready';
 if not found then raise exception 'media_access' using errcode='42501'; end if;
end;$$;
create function prime_private.media_begin_delete(item uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or coalesce(auth.jwt()->>'is_anonymous','false')='true' then raise exception 'media_access' using errcode='42501'; end if;
 update public.prime_media_items set status='deleting' where id=item and owner=auth.uid();
 if not found then raise exception 'media_access' using errcode='42501'; end if;
end;$$;
create function prime_private.media_remove(item uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or coalesce(auth.jwt()->>'is_anonymous','false')='true' then raise exception 'media_access' using errcode='42501'; end if;
 if exists(select 1 from public.prime_media_assets a join storage.objects o on o.name=a.path and o.bucket_id='prime-private-media' where a.owner=auth.uid() and a.item_id=item) then raise exception 'media_incomplete' using errcode='22023'; end if;
 delete from public.prime_media_items where id=item and owner=auth.uid() and status='deleting';
end;$$;
create function public.prime_media_reserve(item uuid, kind text, caption text, layout jsonb, files jsonb) returns void language sql security invoker set search_path='' as $$select prime_private.media_reserve($1,$2,$3,$4,$5)$$;
create function public.prime_media_commit(item uuid) returns void language sql security invoker set search_path='' as $$select prime_private.media_commit($1)$$;
create function public.prime_media_edit(item uuid,new_caption text,new_layout jsonb) returns void language sql security invoker set search_path='' as $$select prime_private.media_edit($1,$2,$3)$$;
create function public.prime_media_begin_delete(item uuid) returns void language sql security invoker set search_path='' as $$select prime_private.media_begin_delete($1)$$;
create function public.prime_media_remove(item uuid) returns void language sql security invoker set search_path='' as $$select prime_private.media_remove($1)$$;
revoke all on function prime_private.media_reserve(uuid,text,text,jsonb,jsonb),prime_private.media_commit(uuid),prime_private.media_edit(uuid,text,jsonb),prime_private.media_begin_delete(uuid),prime_private.media_remove(uuid),
public.prime_media_reserve(uuid,text,text,jsonb,jsonb),public.prime_media_commit(uuid),public.prime_media_edit(uuid,text,jsonb),public.prime_media_begin_delete(uuid),public.prime_media_remove(uuid) from public,anon;
grant execute on function prime_private.media_reserve(uuid,text,text,jsonb,jsonb),prime_private.media_commit(uuid),prime_private.media_edit(uuid,text,jsonb),prime_private.media_begin_delete(uuid),prime_private.media_remove(uuid),
public.prime_media_reserve(uuid,text,text,jsonb,jsonb),public.prime_media_commit(uuid),public.prime_media_edit(uuid,text,jsonb),public.prime_media_begin_delete(uuid),public.prime_media_remove(uuid) to authenticated;


-- Directional follows are deliberately independent of the mutual-contact relationship
-- used for messages. All identified social activity remains subject to verified adult access.
alter table public.prime_profiles add column if not exists follow_approval boolean not null default true;
grant update(follow_approval) on public.prime_profiles to authenticated;
create table public.prime_follows (
 follower uuid not null default auth.uid() references public.prime_profiles on delete cascade,
 followed uuid not null references public.prime_profiles on delete cascade,
 accepted boolean not null default false,
 created_at timestamptz not null default now(),
 primary key(follower,followed),check(follower<>followed)
);
create index prime_followed_pending on public.prime_follows(followed,accepted,created_at desc);
alter table public.prime_follows enable row level security;
revoke all on public.prime_follows from public,anon,authenticated;
grant select,delete,insert(followed),update(accepted) on public.prime_follows to authenticated;

create function prime_private.social_eligible(target uuid) returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and target is not null and coalesce(auth.jwt()->>'is_anonymous','false')='false'
 and prime_private.adult() and prime_private.community_active(auth.uid()) and prime_private.community_active(target)
 and prime_private.allowed(target)
$$;
create function prime_private.follows(other uuid) returns boolean language sql stable security definer set search_path='' as $$
 select prime_private.social_eligible(other) and exists(select 1 from public.prime_follows where follower=auth.uid() and followed=other and accepted)
$$;
create function prime_private.follow_connected(other uuid) returns boolean language sql stable security definer set search_path='' as $$
 select prime_private.social_eligible(other) and exists(select 1 from public.prime_follows where (follower=auth.uid() and followed=other) or (followed=auth.uid() and follower=other))
$$;
-- Profile discovery never includes an unlisted stranger. Existing/explicitly accepted
-- connections can keep seeing their known counterpart; block/suspension removes access.
create policy follow_profile on public.prime_profiles for select to authenticated using(prime_private.follow_connected(id));
create policy follow_visible on public.prime_follows for select to authenticated using(
 (follower=auth.uid() and prime_private.social_eligible(followed)) or (followed=auth.uid() and prime_private.social_eligible(follower)));
create policy follow_insert on public.prime_follows for insert to authenticated with check(
 follower=auth.uid() and prime_private.social_eligible(followed) and (prime_private.visible(followed) or prime_private.connected(followed)));
create policy follow_accept on public.prime_follows for update to authenticated using(
 followed=auth.uid() and not accepted and prime_private.social_eligible(follower))
 with check(followed=auth.uid() and accepted and prime_private.social_eligible(follower));
create policy follow_remove on public.prime_follows for delete to authenticated using(
 follower=auth.uid() or followed=auth.uid());

create function prime_private.follow_defaults() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if not prime_private.social_eligible(new.followed) then raise exception 'social_access' using errcode='42501'; end if;
 if new.follower is distinct from auth.uid() then raise exception 'social_access' using errcode='42501'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(auth.uid()::text||'prime_follows'));
 if (select count(*) from public.prime_follows where follower=auth.uid() and created_at>now()-interval '1 minute')>=12 then raise exception 'prime_rate_limit'; end if;
 new.accepted:=not (select follow_approval from public.prime_profiles where id=new.followed);
 return new;
end;$$;
create trigger prime_follow_initial before insert on public.prime_follows for each row execute function prime_private.follow_defaults();

create function prime_private.remove_blocked_follows() returns trigger language plpgsql security definer set search_path='' as $$
begin
 delete from public.prime_follows where (follower=new.owner and followed=new.target) or (follower=new.target and followed=new.owner);
 return new;
end;$$;
create trigger prime_follow_block after insert on public.prime_blocks for each row execute function prime_private.remove_blocked_follows();

-- Explicit audience for accepted followers; old friends/community audience is unchanged.
alter table public.prime_posts drop constraint prime_posts_audience_check;
alter table public.prime_posts add constraint prime_posts_audience_check check(audience in ('friends','followers','members'));
drop policy read_feed on public.prime_posts;
create policy read_feed on public.prime_posts for select to authenticated using(
 author=auth.uid() or (prime_private.social_eligible(author) and (
   (audience='friends' and prime_private.friend(author)) or
   (audience='followers' and prime_private.follows(author)) or
   (audience='members' and (prime_private.visible(author) or prime_private.friend(author)))
  )));
drop policy post on public.prime_posts;
create policy post on public.prime_posts for insert to authenticated with check(author=auth.uid() and prime_private.adult() and (audience in ('friends','followers') or prime_private.visible(author)));
grant update(body,audience) on public.prime_posts to authenticated;
create policy edit_my_post on public.prime_posts for update to authenticated using(author=auth.uid()) with check(author=auth.uid() and (audience in ('friends','followers') or prime_private.visible(author)));

create table public.prime_saved_posts(
 owner uuid not null default auth.uid() references public.prime_profiles on delete cascade,
 post_id uuid not null references public.prime_posts on delete cascade,
 created_at timestamptz not null default now(),
 primary key(owner,post_id)
);
alter table public.prime_saved_posts enable row level security;
revoke all on public.prime_saved_posts from public,anon,authenticated;
grant select,insert(post_id),delete on public.prime_saved_posts to authenticated;
create policy saved_private on public.prime_saved_posts for all to authenticated
 using(owner=auth.uid() and coalesce(auth.jwt()->>'is_anonymous','false')='false' and prime_private.adult())
 with check(owner=auth.uid() and coalesce(auth.jwt()->>'is_anonymous','false')='false' and prime_private.adult() and exists(select 1 from public.prime_posts p where p.id=post_id));
-- Supported search only by disclosed name or @handle, never gym/address/phone or a hidden account.
create function public.prime_people_search(term text, skip_rows int default 0) returns setof public.prime_profiles
 language sql stable security invoker set search_path='' as $$
 select p.* from public.prime_profiles p where p.id<>auth.uid() and prime_private.social_eligible(p.id)
 and length(trim(coalesce(term,''))) between 2 and 60 and (
  strpos(translate(lower(p.name),'áàâãäéèêëíìîïóòôõöúùûüçñ','aaaaaeeeeiiiiooooouuuucn'),translate(lower(trim(term)),'áàâãäéèêëíìîïóòôõöúùûüçñ','aaaaaeeeeiiiiooooouuuucn'))>0
  or strpos(lower(p.handle),lower(ltrim(trim(term),'@')))>0 and length(ltrim(trim(term),'@'))>=2)
 order by p.handle,p.id limit 25 offset least(500,greatest(0,skip_rows))
$$;

-- Profile counts are aggregates only for authorized public/connected viewers. Never expose a follower
-- whose identity is not visible or reveal a pending request count to another person.
create function prime_private.follow_counts(profile uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select case when (profile=auth.uid() and prime_private.adult()) or (prime_private.social_eligible(profile) and (prime_private.visible(profile) or prime_private.connected(profile) or prime_private.follow_connected(profile)))
 then jsonb_build_object(
 'followers',(select count(*) from public.prime_follows f where followed=profile and accepted and prime_private.social_eligible(f.follower) and (f.follower=auth.uid() or prime_private.visible(f.follower) or prime_private.connected(f.follower) or prime_private.follow_connected(f.follower))),
 'following',(select count(*) from public.prime_follows f where follower=profile and accepted and prime_private.social_eligible(f.followed) and (f.followed=auth.uid() or prime_private.visible(f.followed) or prime_private.connected(f.followed) or prime_private.follow_connected(f.followed))))
 else null end
$$;
create function public.prime_follow_counts(profile uuid) returns jsonb language sql stable security invoker set search_path='' as $$select prime_private.follow_counts($1)$$;
revoke all on function prime_private.social_eligible(uuid),prime_private.follows(uuid),prime_private.follow_connected(uuid),prime_private.follow_defaults(),prime_private.remove_blocked_follows(),prime_private.follow_counts(uuid),public.prime_people_search(text,int),public.prime_follow_counts(uuid) from public,anon,authenticated;
grant execute on function prime_private.social_eligible(uuid),prime_private.follows(uuid),prime_private.follow_connected(uuid),prime_private.follow_counts(uuid),public.prime_people_search(text,int),public.prime_follow_counts(uuid) to authenticated;
-- Retry token is scoped to the sender. The existing direct-message policy still
-- requires an accepted mutual connection. A reply never points outside this conversation.
alter table public.prime_messages add column client_request_id uuid;
alter table public.prime_messages add column reply_to uuid references public.prime_messages(id) on delete set null;
create unique index prime_message_request on public.prime_messages(sender,client_request_id) where client_request_id is not null;
grant insert(client_request_id,reply_to) on public.prime_messages to authenticated;
create function prime_private.check_message_reply() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.reply_to is not null and not exists(select 1 from public.prime_messages m where m.id=new.reply_to and
 ((m.sender=new.sender and m.recipient=new.recipient) or (m.sender=new.recipient and m.recipient=new.sender))) then
  raise exception 'invalid_reply' using errcode='42501';
 end if;
 return new;
end;$$;
create trigger prime_message_reply before insert on public.prime_messages for each row execute function prime_private.check_message_reply();
revoke all on function prime_private.check_message_reply() from public,anon,authenticated;


-- Hashtag normalization runs in the database so older captions participate immediately.
-- The index contains only tags from existing RLS-protected posts, never private media,
-- chat messages, anonymous community cards or profile identifiers.
create function prime_private.post_hashtags(caption text) returns text[]
language sql immutable strict parallel safe security invoker set search_path='' as $$
 select coalesce(array_agg(distinct tag order by tag),array[]::text[]) from (
  select regexp_replace(pg_catalog.normalize(lower(m[1]), 'NFD'), '[̀-ͯ]', '', 'g') as tag
  from regexp_matches(pg_catalog.normalize(caption,'NFC'),'(?<![[:alnum:]_])#([[:alnum:]_]{1,48})(?![[:alnum:]_])','g') m
 ) t where tag<>''
$$;
revoke all on function prime_private.post_hashtags(text) from public,anon,authenticated;
grant execute on function prime_private.post_hashtags(text) to authenticated;
create index prime_posts_hashtag_idx on public.prime_posts using gin (prime_private.post_hashtags(body));
create index prime_posts_order_idx on public.prime_posts(created_at desc,id desc);
-- SECURITY INVOKER: the caller's existing read_feed and blocked/eligibility policy
-- is evaluated on each row, including subsequent pages. No global count or suggestions
-- from hidden posts, no anonymous access, no query pattern interpretation.
create function public.prime_hashtag_search(term text,before_time timestamptz default null,before_id uuid default null,excluded text[] default array[]::text[])
returns setof public.prime_posts language sql stable security invoker set search_path='' as $$
 select p.* from public.prime_posts p
 where prime_private.social_eligible(auth.uid())
   and term is not null and length(term) between 1 and 48
   and term ~ '^[[:alnum:]_]+$'
   and prime_private.post_hashtags(p.body) @> array[regexp_replace(pg_catalog.normalize(lower(term),'NFD'),'[̀-ͯ]','','g')]
   and not (prime_private.post_hashtags(p.body) && coalesce(excluded,array[]::text[]))
   and ((before_time is null and before_id is null) or (before_time is not null and before_id is not null and (p.created_at,p.id)<(before_time,before_id)))
 order by p.created_at desc,p.id desc limit 25
$$;
revoke all on function public.prime_hashtag_search(text,timestamptz,uuid,text[]) from public,anon,authenticated;
grant execute on function public.prime_hashtag_search(text,timestamptz,uuid,text[]) to authenticated;


-- Directional activity is tied to the current visible follow relation, never to
-- a viewer-supplied profile or unverified age/visibility assertion.
alter table public.prime_alerts drop constraint prime_alerts_kind_check;
alter table public.prime_alerts add constraint prime_alerts_kind_check
 check(kind in ('message','invite','friend','like','comment','meeting','accepted','declined','cancelled','follow','follow_request','follow_accepted'));

drop policy alerts_read on public.prime_alerts;
create policy alerts_read on public.prime_alerts for select to authenticated using(
 recipient=(select auth.uid()) and prime_private.allowed(actor) and (
   kind in ('invite','like','comment')
   or (kind in ('message','friend','meeting','accepted','declined','cancelled') and prime_private.friend(actor))
   or (kind in ('follow','follow_request','follow_accepted') and prime_private.social_eligible(actor)
       and exists(select 1 from public.prime_follows f where
         (kind='follow_accepted' and f.follower=recipient and f.followed=actor and f.accepted)
         or (kind='follow' and f.follower=actor and f.followed=recipient and f.accepted)
         or (kind='follow_request' and f.follower=actor and f.followed=recipient and not f.accepted)))
 ));

create function prime_private.follow_activity() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='DELETE' then
   delete from public.prime_alerts a where
    (a.actor=old.follower and a.recipient=old.followed and a.kind in ('follow','follow_request')) or
    (a.actor=old.followed and a.recipient=old.follower and a.kind='follow_accepted');
   return old;
 end if;
 if tg_op='INSERT' then
   insert into public.prime_alerts(actor,recipient,kind,subject)
   values(new.follower,new.followed,case when new.accepted then 'follow' else 'follow_request' end,new.followed);
 elsif new.accepted and not old.accepted then
   delete from public.prime_alerts a where a.actor=new.follower and a.recipient=new.followed and a.kind='follow_request';
   insert into public.prime_alerts(actor,recipient,kind,subject)
   values(new.followed,new.follower,'follow_accepted',new.follower);
 end if;
 return new;
end;$$;
create trigger prime_follow_activity after insert or update or delete on public.prime_follows for each row execute function prime_private.follow_activity();
revoke all on function prime_private.follow_activity() from public,anon,authenticated;


-- One optional, neutral topic per daily preset. No identifiers, free text, media,
-- exact publish times, topic popularity counts or new permission grants.
alter table prime_private.community_posts
 add column topic text check(topic in ('treino','peito','costas','pernas','ombros','cardio','mobilidade','recuperacao','habitos'));
create index community_topics_day on prime_private.community_posts(topic,day desc,id);
create function prime_private.community_topic_feed(selected_topic text default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare me uuid:=prime_private.community_require();
begin
 if selected_topic is not null and selected_topic not in ('treino','peito','costas','pernas','ombros','cardio','mobilidade','recuperacao','habitos') then
   raise exception 'community_invalid' using errcode='22023';
 end if;
 return jsonb_build_object(
 'today',current_date,
 'published',exists(select from prime_private.community_posts p where p.owner=me and p.day=current_date),
 'posts',coalesce((
 select jsonb_agg(jsonb_build_object('id',p.id,'kind',p.kind,'topic',p.topic,'day',p.day,'mine',p.owner=me,
 'supported',exists(select from prime_private.community_support s where s.post_id=p.id and s.owner=me),
 'supports',(select count(*) from prime_private.community_support s where s.post_id=p.id and prime_private.community_active(s.owner) and prime_private.community_visible(s.owner)))
 order by p.day desc,p.id)
 from (select p.* from prime_private.community_posts p
 where p.day between current_date-13 and current_date
 and (selected_topic is null or p.topic=selected_topic)
 and prime_private.community_active(p.owner) and prime_private.community_visible(p.owner)
 and not exists(select from prime_private.community_hidden h where h.post_id=p.id and h.owner=me)
 order by (p.owner=me) desc,p.day desc,p.id limit 60) p
 ),'[]'::jsonb));
end;$$;
create function prime_private.community_publish_topic(milestone text,selected_topic text default null) returns void
language plpgsql security definer set search_path='' as $$
declare me uuid:=prime_private.community_require();
begin
 if milestone is null or milestone not in ('workout','first','return','rest','mobility') or
 (selected_topic is not null and selected_topic not in ('treino','peito','costas','pernas','ombros','cardio','mobilidade','recuperacao','habitos')) then
   raise exception 'community_invalid' using errcode='22023';
 end if;
 insert into prime_private.community_posts(owner,kind,topic) values(me,milestone,selected_topic);
end;$$;
create function public.prime_community_topic_feed(selected_topic text default null) returns jsonb
language sql stable security invoker set search_path='' as $$select prime_private.community_topic_feed($1)$$;
create function public.prime_community_publish_topic(milestone text,selected_topic text default null) returns void
language sql security invoker set search_path='' as $$select prime_private.community_publish_topic($1,$2)$$;
revoke all on function prime_private.community_topic_feed(text),prime_private.community_publish_topic(text,text),public.prime_community_topic_feed(text),public.prime_community_publish_topic(text,text) from public,anon,authenticated;
grant execute on function prime_private.community_topic_feed(text),prime_private.community_publish_topic(text,text),public.prime_community_topic_feed(text),public.prime_community_publish_topic(text,text) to authenticated;


-- One-time invitations do not expose a profile or widen the existing adult contact gate.
-- The creator chooses to disclose a random secret outside PRIME; the recipient consents
-- explicitly before a mutual connection appears. No code lookup or recipient preview.
create table prime_private.contact_invites(
 token_hash bytea primary key,
 owner uuid not null references public.prime_profiles on delete cascade,
 created_at timestamptz not null default now(),
 consumed boolean not null default false
);
create index contact_invites_owner on prime_private.contact_invites(owner,created_at desc);
alter table prime_private.contact_invites enable row level security;
revoke all on prime_private.contact_invites from public,anon,authenticated;
create table prime_private.contact_invite_attempts(
 owner uuid primary key references public.prime_profiles on delete cascade,
 started_at timestamptz not null,
 attempts integer not null
);
alter table prime_private.contact_invite_attempts enable row level security;
revoke all on prime_private.contact_invite_attempts from public,anon,authenticated;
create function prime_private.contact_invite_create() returns text
language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); token text;
begin
 if not coalesce(prime_private.social_eligible(me),false) then raise exception 'social_access' using errcode='42501'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(me::text||'prime_contact_create'));
 if (select count(*) from prime_private.contact_invites where owner=me and created_at>now()-interval '1 hour')>=3 then raise exception 'prime_rate_limit'; end if;
 update prime_private.contact_invites set consumed=true where owner=me and not consumed;
 delete from prime_private.contact_invites where owner=me and created_at<now()-interval '2 days';
 token:=replace(gen_random_uuid()::text,'-','')||replace(gen_random_uuid()::text,'-','');
 insert into prime_private.contact_invites(token_hash,owner) values(sha256(convert_to(token,'UTF8')),me);
 return token;
end;$$;
create function prime_private.contact_invite_revoke() returns void
language plpgsql security definer set search_path='' as $$
begin
 if not coalesce(prime_private.social_eligible(auth.uid()),false) then raise exception 'social_access' using errcode='42501'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(auth.uid()::text||'prime_contact_create'));
 update prime_private.contact_invites set consumed=true where owner=auth.uid() and not consumed;
end;$$;
create function prime_private.contact_invite_redeem(token text) returns boolean
language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); inviter uuid; attempts integer; digest bytea;
begin
 if not coalesce(prime_private.social_eligible(me),false) then raise exception 'social_access' using errcode='42501'; end if;
 if token is null or length(token)<>64 or token !~ '^[0-9a-f]{64}$' then return false; end if;
 insert into prime_private.contact_invite_attempts(owner,started_at,attempts) values(me,now(),1)
 on conflict(owner) do update set started_at=case when contact_invite_attempts.started_at<now()-interval '1 hour' then now() else contact_invite_attempts.started_at end,
 attempts=case when contact_invite_attempts.started_at<now()-interval '1 hour' then 1 else least(100,contact_invite_attempts.attempts+1) end
 returning contact_invite_attempts.attempts into attempts;
 if attempts>10 then return false; end if;
 digest:=sha256(convert_to(token,'UTF8'));
 select owner into inviter from prime_private.contact_invites where token_hash=digest and not consumed and created_at>now()-interval '24 hours' for update;
 if inviter is null or inviter=me or not coalesce(prime_private.social_eligible(inviter),false) then return false; end if;
 -- Existing connection is already consensual; a pending connection becomes consensual
 -- because the creator and redeeming account have both explicitly chosen to connect.
 insert into public.prime_links(sender,recipient,accepted) values(inviter,me,true)
 on conflict(least(sender,recipient),greatest(sender,recipient)) do update set accepted=true;
 update prime_private.contact_invites set consumed=true where token_hash=digest;
 return true;
end;$$;
create function public.prime_contact_invite_create() returns text language sql security invoker set search_path='' as $$select prime_private.contact_invite_create()$$;
create function public.prime_contact_invite_revoke() returns void language sql security invoker set search_path='' as $$select prime_private.contact_invite_revoke()$$;
create function public.prime_contact_invite_redeem(token text) returns boolean language sql security invoker set search_path='' as $$select prime_private.contact_invite_redeem($1)$$;
revoke all on function prime_private.contact_invite_create(),prime_private.contact_invite_revoke(),prime_private.contact_invite_redeem(text),public.prime_contact_invite_create(),public.prime_contact_invite_revoke(),public.prime_contact_invite_redeem(text) from public,anon,authenticated;
grant execute on function prime_private.contact_invite_create(),prime_private.contact_invite_revoke(),prime_private.contact_invite_redeem(text),public.prime_contact_invite_create(),public.prime_contact_invite_revoke(),public.prime_contact_invite_redeem(text) to authenticated;


-- No public media bucket. Private source remains inaccessible to other accounts.
-- Technical verification receipts are writable only by the service validator.
create table prime_private.video_validation(
 asset_id uuid primary key references public.prime_media_assets on delete cascade,
 object_id uuid not null,
 object_version text not null,
 byte_sha256 text not null check(byte_sha256 ~ '^[0-9a-f]{64}$'),
 mime text not null check(mime in ('video/mp4','video/webm')),
 size int not null check(size between 1 and 20000000),
 width int not null check(width between 1 and 4096),
 height int not null check(height between 1 and 4096),
 duration_ms int not null check(duration_ms between 1 and 60000),
 verified_at timestamptz not null default now()
);
alter table prime_private.video_validation enable row level security;
revoke all on prime_private.video_validation from public,anon,authenticated;
create table public.prime_video_reviews(
 id uuid primary key default gen_random_uuid(),
 owner uuid not null references public.prime_profiles on delete cascade,
 item_id uuid not null references public.prime_media_items on delete cascade,
 asset_id uuid not null references public.prime_media_assets on delete cascade,
 object_id uuid not null,
 object_version text not null,
 byte_sha256 text not null,
 caption text not null,
 layout jsonb not null,
 status text not null default 'pending' check(status in ('pending','approved','rejected','revoked')),
 created_at timestamptz not null default now(),
 decided_at timestamptz,
 reviewer uuid references public.prime_profiles on delete set null,
 decision_reason text check(length(decision_reason)<=500)
);
create unique index video_one_active_review on public.prime_video_reviews(asset_id) where status in ('pending','approved');
create index video_review_owner on public.prime_video_reviews(owner,created_at desc);
create index video_review_queue on public.prime_video_reviews(status,created_at desc);
alter table public.prime_video_reviews enable row level security;
revoke all on public.prime_video_reviews from public,anon,authenticated;
grant select(id,owner,item_id,asset_id,caption,status,created_at,decided_at,decision_reason) on public.prime_video_reviews to authenticated;
create policy video_review_owner on public.prime_video_reviews for select to authenticated using(
 owner=auth.uid() and coalesce(auth.jwt()->>'is_anonymous','false')='false');
create function prime_private.video_staff() returns boolean language sql stable security definer set search_path='' as $$
 select coalesce(prime_private.social_eligible(auth.uid()),false) and prime_private.staff()
$$;
create policy video_review_staff on public.prime_video_reviews for select to authenticated using(prime_private.video_staff() and owner<>auth.uid() and prime_private.social_eligible(owner));

-- Confirm the asset is a single ready user video. Shared caption/layout snapshots
-- must stay exact. Storage version is mandatory; without it, fail closed.
create function prime_private.video_validate_source(asset_id uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('asset_id',a.id,'object_id',o.id,'object_version',to_jsonb(o)->>'version','path',o.name,'mime',a.mime,'size',a.size,'width',a.width,'height',a.height,'duration_ms',a.duration_ms,'kind',i.kind)
 from public.prime_media_assets a join public.prime_media_items i on i.id=a.item_id
 join storage.objects o on o.bucket_id='prime-private-media' and o.name=a.path
 where a.id=asset_id and a.owner=auth.uid() and i.status='ready' and a.media_kind='video'
 and coalesce(auth.jwt()->>'is_anonymous','false')='false'
 and coalesce(prime_private.social_eligible(auth.uid()),false) and nullif(to_jsonb(o)->>'version','') is not null
$$;
create function public.prime_video_validation_source(asset_id uuid) returns jsonb
language sql stable security invoker set search_path='' as $$select prime_private.video_validate_source($1)$$;
create function prime_private.video_validation_record(asset_id uuid,object_id uuid,object_version text,byte_sha256 text,measured_mime text,measured_size int,measured_width int,measured_height int,measured_duration_ms int) returns void
language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from public.prime_media_assets a join public.prime_media_items i on i.id=a.item_id
 join storage.objects o on o.bucket_id='prime-private-media' and o.name=a.path
 where a.id=video_validation_record.asset_id and a.media_kind='video' and i.status='ready'
 and o.id=video_validation_record.object_id and to_jsonb(o)->>'version'=video_validation_record.object_version and nullif(object_version,'') is not null
 and a.mime=measured_mime and a.size=measured_size and a.width=measured_width and a.height=measured_height
 and abs(a.duration_ms-measured_duration_ms)<=1000) then raise exception 'video_invalid' using errcode='22023'; end if;
 insert into prime_private.video_validation(asset_id,object_id,object_version,byte_sha256,mime,size,width,height,duration_ms)
 values(asset_id,object_id,object_version,byte_sha256,measured_mime,measured_size,measured_width,measured_height,measured_duration_ms)
 on conflict on constraint video_validation_pkey do update set object_id=excluded.object_id,object_version=excluded.object_version,byte_sha256=excluded.byte_sha256,mime=excluded.mime,size=excluded.size,width=excluded.width,height=excluded.height,duration_ms=excluded.duration_ms,verified_at=now();
end;$$;
create function public.prime_video_validation_record(asset_id uuid,object_id uuid,object_version text,byte_sha256 text,measured_mime text,measured_size int,measured_width int,measured_height int,measured_duration_ms int) returns void
language sql security invoker set search_path='' as $$select prime_private.video_validation_record($1,$2,$3,$4,$5,$6,$7,$8,$9)$$;
-- Proof that the designated moderator fetched the validated bytes via the restricted
-- playback service. This is necessary, not sufficient; the human review is explicit.
create table prime_private.video_review_access(
 review_id uuid not null references public.prime_video_reviews on delete cascade,
 reviewer uuid not null references public.prime_profiles on delete cascade,
 accessed_at timestamptz not null default now(),
 byte_sha256 text not null,
 primary key(review_id,reviewer)
);
alter table prime_private.video_review_access enable row level security;
revoke all on prime_private.video_review_access from public,anon,authenticated;
create function prime_private.video_review_access_record(review_id uuid, reviewer uuid, byte_sha256 text) returns void
language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from public.prime_video_reviews r where id=review_id and status='pending' and r.owner<>video_review_access_record.reviewer and r.byte_sha256=video_review_access_record.byte_sha256) then return; end if;
 if not exists(select 1 from public.prime_rights where owner=reviewer and moderator and social_ok) then return; end if;
 insert into prime_private.video_review_access values(review_id,reviewer,now(),byte_sha256)
 on conflict on constraint video_review_access_pkey do update set accessed_at=now(),byte_sha256=excluded.byte_sha256;
end;$$;
create function public.prime_video_review_access_record(review_id uuid, reviewer uuid, byte_sha256 text) returns void
language sql security invoker set search_path='' as $$select prime_private.video_review_access_record($1,$2,$3)$$;
-- Active status must track the exact reviewed bytes & text, live eligibility
-- and the independent reviewer's continued authority.
create function prime_private.video_snapshot_valid(r public.prime_video_reviews) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.prime_media_items i join public.prime_media_assets a on a.item_id=i.id
 join storage.objects o on o.bucket_id='prime-private-media' and o.name=a.path
 join prime_private.video_validation v on v.asset_id=a.id
 where i.id=r.item_id and a.id=r.asset_id and i.owner=r.owner and i.status='ready' and a.media_kind='video'
 and i.caption=r.caption and i.layout=r.layout
 and o.id=r.object_id and to_jsonb(o)->>'version'=r.object_version and v.object_id=r.object_id and v.object_version=r.object_version and v.byte_sha256=r.byte_sha256)
$$;
create function prime_private.video_reviewer_active(who uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select who is not null and prime_private.community_active(who) and exists(select 1 from public.prime_rights where owner=who and social_ok and moderator)
$$;
create function prime_private.video_review_request(asset_id uuid) returns uuid
language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); a record; result uuid;
begin
 if not coalesce(prime_private.social_eligible(me),false) then raise exception 'social_access' using errcode='42501'; end if;
 perform pg_advisory_xact_lock(hashtext('video-review:'||me::text));
 select a0.id,a0.item_id,i.caption,i.layout,o.id as object_id,v.object_version,v.byte_sha256 into a
 from public.prime_media_assets a0 join public.prime_media_items i on i.id=a0.item_id
 join prime_private.video_validation v on v.asset_id=a0.id
 join storage.objects o on o.bucket_id='prime-private-media' and o.name=a0.path and o.id=v.object_id and to_jsonb(o)->>'version'=v.object_version
 where a0.id=video_review_request.asset_id and a0.owner=me and i.status='ready' and a0.media_kind='video' and i.kind in ('post','short','story')
 and (select count(*) from public.prime_media_assets ax where ax.item_id=i.id)=1;
 if not found then raise exception 'video_not_validated' using errcode='22023'; end if;
 if (select count(*) from public.prime_video_reviews r where r.owner=me and r.created_at>now()-interval '1 day')>=5 then raise exception 'prime_rate_limit';end if;
 update public.prime_video_reviews r set status='revoked',decided_at=now(),decision_reason='Conteúdo alterado' where r.asset_id=video_review_request.asset_id and status in ('pending','approved') and not prime_private.video_snapshot_valid(r);
 select r.id into result from public.prime_video_reviews r where r.asset_id=video_review_request.asset_id and status in ('pending','approved');
 if result is not null then return result; end if;
 insert into public.prime_video_reviews(owner,item_id,asset_id,caption,layout,object_id,object_version,byte_sha256)
 values(me,a.item_id,a.id,a.caption,a.layout,a.object_id,a.object_version,a.byte_sha256) returning id into result;
 return result;
end;$$;
create function prime_private.video_review_decide(review_id uuid,approved boolean,reason text) returns void
language plpgsql security definer set search_path='' as $$
declare r public.prime_video_reviews;
begin
 if not prime_private.video_staff() or approved is null then raise exception 'social_access' using errcode='42501'; end if;
 select * into r from public.prime_video_reviews where id=review_id and status='pending' for update;
 if not found or r.owner=auth.uid() or not coalesce(prime_private.social_eligible(r.owner),false) or not prime_private.video_snapshot_valid(r) then raise exception 'video_unavailable' using errcode='42501'; end if;
 if approved and not exists(select 1 from prime_private.video_review_access a where a.review_id=video_review_decide.review_id and a.reviewer=auth.uid() and a.byte_sha256=r.byte_sha256 and a.accessed_at>now()-interval '1 hour') then raise exception 'video_review_not_viewed' using errcode='42501'; end if;
 if reason is null or length(trim(reason)) not between 4 and 500 then raise exception 'video_invalid' using errcode='22023'; end if;
 update public.prime_video_reviews set status=case when approved then 'approved' else 'rejected' end,reviewer=auth.uid(),decided_at=now(),decision_reason=trim(reason) where id=review_id;
end;$$;
create function prime_private.video_review_revoke(review_id uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or coalesce(auth.jwt()->>'is_anonymous','false')='true' then raise exception 'social_access' using errcode='42501';end if;
 update public.prime_video_reviews set status='revoked',decided_at=now(),decision_reason='Publicação removida' where id=review_id and owner=auth.uid() and status in ('pending','approved');
end;$$;
create function prime_private.video_viewable(r public.prime_video_reviews) returns boolean
language sql stable security definer set search_path='' as $$
 select r.status='approved' and prime_private.video_snapshot_valid(r)
 and prime_private.video_reviewer_active(r.reviewer)
 and coalesce(prime_private.social_eligible(r.owner),false)
 and (r.owner=auth.uid() or prime_private.friend(r.owner))
 and not exists(select 1 from public.prime_mutes where owner=auth.uid() and target=r.owner)
$$;
create function prime_private.video_publications() returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'owner',r.owner,'asset_id',r.asset_id,'item_id',r.item_id,'caption',r.caption,'created_at',r.created_at) order by r.created_at desc,r.id),'[]'::jsonb)
 from (select * from public.prime_video_reviews r where prime_private.video_viewable(r) order by created_at desc,id limit 60) r
$$;
create function prime_private.video_playback_source(review_id uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('path',a.path,'object_id',r.object_id,'object_version',r.object_version,'byte_sha256',r.byte_sha256,'mime',a.mime,'size',a.size,'width',a.width,'height',a.height,'duration_ms',a.duration_ms,'kind',i.kind,'asset_id',a.id)
 from public.prime_video_reviews r join public.prime_media_assets a on a.id=r.asset_id join public.prime_media_items i on i.id=r.item_id
 where r.id=review_id and prime_private.video_snapshot_valid(r)
 and (prime_private.video_viewable(r) or (r.status='pending' and r.owner<>auth.uid() and prime_private.video_staff() and coalesce(prime_private.social_eligible(r.owner),false)))
$$;
create function prime_private.video_report(review_id uuid,reason text) returns void
language plpgsql security definer set search_path='' as $$
declare r public.prime_video_reviews;
begin
 select * into r from public.prime_video_reviews where id=review_id for update;
 if not found or r.owner=auth.uid() or not prime_private.video_viewable(r) or reason is null or length(trim(reason)) not between 4 and 450 then raise exception 'video_unavailable' using errcode='42501'; end if;
 insert into public.prime_reports(author,target,reason) values(auth.uid(),r.owner,'Vídeo '||r.id::text||' · '||trim(reason));
 update public.prime_video_reviews set status='revoked',decided_at=now(),decision_reason='Suspenso por denúncia' where id=review_id;
end;$$;
create function public.prime_video_review_request(asset_id uuid) returns uuid language sql security invoker set search_path='' as $$select prime_private.video_review_request($1)$$;
create function public.prime_video_review_decide(review_id uuid,approved boolean,reason text) returns void language sql security invoker set search_path='' as $$select prime_private.video_review_decide($1,$2,$3)$$;
create function public.prime_video_review_revoke(review_id uuid) returns void language sql security invoker set search_path='' as $$select prime_private.video_review_revoke($1)$$;
create function public.prime_video_publications() returns jsonb language sql stable security invoker set search_path='' as $$select prime_private.video_publications()$$;
create function public.prime_video_playback_source(review_id uuid) returns jsonb language sql stable security invoker set search_path='' as $$select prime_private.video_playback_source($1)$$;
create function public.prime_video_report(review_id uuid,reason text) returns void language sql security invoker set search_path='' as $$select prime_private.video_report($1,$2)$$;
-- Edits invalidate the previous decision, even if the user later restores the caption.
create function prime_private.video_media_changed() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if old.caption is distinct from new.caption or old.layout is distinct from new.layout or old.status is distinct from new.status then
 update public.prime_video_reviews set status='revoked',decided_at=now(),decision_reason='Conteúdo alterado ou removido' where item_id=old.id and status in ('pending','approved');
 end if;
 return new;
end;$$;
create trigger prime_video_media_changed after update on public.prime_media_items for each row execute function prime_private.video_media_changed();
revoke all on function prime_private.video_staff(),prime_private.video_validate_source(uuid),prime_private.video_validation_record(uuid,uuid,text,text,text,int,int,int,int),prime_private.video_snapshot_valid(public.prime_video_reviews),prime_private.video_reviewer_active(uuid),prime_private.video_review_request(uuid),prime_private.video_review_decide(uuid,boolean,text),prime_private.video_review_revoke(uuid),prime_private.video_viewable(public.prime_video_reviews),prime_private.video_publications(),prime_private.video_playback_source(uuid),prime_private.video_report(uuid,text),prime_private.video_media_changed(),public.prime_video_validation_source(uuid),public.prime_video_validation_record(uuid,uuid,text,text,text,int,int,int,int),public.prime_video_review_request(uuid),public.prime_video_review_decide(uuid,boolean,text),public.prime_video_review_revoke(uuid),public.prime_video_publications(),public.prime_video_playback_source(uuid),public.prime_video_report(uuid,text) from public,anon,authenticated;
grant execute on function prime_private.video_staff(),prime_private.video_validate_source(uuid),prime_private.video_review_request(uuid),prime_private.video_review_decide(uuid,boolean,text),prime_private.video_review_revoke(uuid),prime_private.video_publications(),prime_private.video_playback_source(uuid),prime_private.video_report(uuid,text),public.prime_video_validation_source(uuid),public.prime_video_review_request(uuid),public.prime_video_review_decide(uuid,boolean,text),public.prime_video_review_revoke(uuid),public.prime_video_publications(),public.prime_video_playback_source(uuid),public.prime_video_report(uuid,text) to authenticated;
grant usage on schema prime_private to service_role;
grant execute on function prime_private.video_validation_record(uuid,uuid,text,text,text,int,int,int,int),public.prime_video_validation_record(uuid,uuid,text,text,text,int,int,int,int) to service_role;
create function prime_private.video_object_changed() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if old.bucket_id='prime-private-media' then
   if tg_op='DELETE' then
     update public.prime_video_reviews set status='revoked',decided_at=now(),decision_reason='Arquivo alterado ou removido' where object_id=old.id and status in ('pending','approved');
   elsif to_jsonb(old)->>'version' is distinct from to_jsonb(new)->>'version' or old.name is distinct from new.name or old.bucket_id is distinct from new.bucket_id then
     update public.prime_video_reviews set status='revoked',decided_at=now(),decision_reason='Arquivo alterado ou removido' where object_id=old.id and status in ('pending','approved');
   end if;
 end if;
 return null;
end;$$;
create trigger prime_video_object_changed after update or delete on storage.objects for each row execute function prime_private.video_object_changed();
revoke all on function prime_private.video_object_changed() from public,anon,authenticated;
create function prime_private.video_rights_changed() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='DELETE' then
   update public.prime_video_reviews set status='revoked',decided_at=now(),decision_reason='Acesso social ou de revisão removido' where status in ('pending','approved') and (owner=old.owner or reviewer=old.owner);
 elsif (old.social_ok and not new.social_ok) or (old.moderator and not new.moderator) then
   update public.prime_video_reviews set status='revoked',decided_at=now(),decision_reason='Acesso social ou de revisão removido' where status in ('pending','approved') and ((owner=old.owner and not new.social_ok) or (reviewer=old.owner and (not new.social_ok or not new.moderator)));
 end if;
 return null;
end;$$;
create trigger prime_video_rights_changed after update or delete on public.prime_rights for each row execute function prime_private.video_rights_changed();
revoke all on function prime_private.video_rights_changed() from public,anon,authenticated;
revoke all on function prime_private.video_review_access_record(uuid,uuid,text),public.prime_video_review_access_record(uuid,uuid,text) from public,anon,authenticated;
grant execute on function prime_private.video_review_access_record(uuid,uuid,text),public.prime_video_review_access_record(uuid,uuid,text) to service_role;


-- Anonymous community media is independent of identified adult network rights.
-- Only a sanitized derivative produced by a trusted server can be reviewed or published.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('prime-community-reviewed','prime-community-reviewed',false,3000000,array['image/jpeg'])
on conflict(id) do nothing;
-- No client Storage policies are added for this bucket. All access is via a
-- service-authenticated proxy rechecking the caller's permission and byte hash.
create table public.prime_community_media_submissions(
 id uuid primary key default gen_random_uuid(),
 owner uuid not null references public.prime_profiles on delete cascade,
 item_id uuid not null references public.prime_media_items on delete cascade,
 asset_id uuid not null references public.prime_media_assets on delete cascade,
 media_kind text not null check(media_kind in ('photo','video')),
 source_object_id uuid not null,
 source_object_version text not null,
 derivative_path text,
 derivative_object_id uuid,
 derivative_object_version text,
 byte_sha256 text check(byte_sha256 ~ '^[0-9a-f]{64}$'),
 measured_mime text check(measured_mime='image/jpeg'),
 measured_size int check(measured_size between 1 and 3000000),
 measured_width int check(measured_width between 1 and 4096),
 measured_height int check(measured_height between 1 and 4096),
 status text not null default 'preparing' check(status in ('preparing','pending','approved','rejected','revoked')),
 created_at timestamptz not null default now(),
 decided_at timestamptz,
 reviewer uuid references public.prime_profiles on delete set null,
 decision_reason text check(length(decision_reason)<=500),
 check(derivative_path is null or derivative_path=id::text||'.jpg'),
 check(status not in ('pending','approved') or
 (media_kind='photo' and derivative_path is not null and derivative_object_id is not null and derivative_object_version is not null and byte_sha256 is not null and measured_size is not null and measured_width is not null and measured_height is not null and measured_mime='image/jpeg'))
);
alter table public.prime_community_media_submissions enable row level security;
revoke all on public.prime_community_media_submissions from public,anon,authenticated;
grant select(id,owner,item_id,asset_id,media_kind,status,created_at,decided_at,decision_reason) on public.prime_community_media_submissions to authenticated;
create unique index community_media_one_active on public.prime_community_media_submissions(asset_id) where status in ('preparing','pending','approved');
create index community_media_owner on public.prime_community_media_submissions(owner,created_at desc);
create index community_media_queue on public.prime_community_media_submissions(status,created_at desc);
create policy community_media_owner_read on public.prime_community_media_submissions for select to authenticated using(owner=auth.uid() and coalesce(auth.jwt()->>'is_anonymous','false')='false');
-- Reviewers see explicit prepared submissions only, never raw private media or
-- preparation queue owned by unverified accounts. UI must not display owner identity.
create policy community_media_staff_read on public.prime_community_media_submissions for select to authenticated using(
 prime_private.video_staff() and owner<>auth.uid() and status in ('pending','approved','rejected','revoked'));
create table prime_private.community_media_access(
 submission_id uuid not null references public.prime_community_media_submissions on delete cascade,
 reviewer uuid not null references public.prime_profiles on delete cascade,
 byte_sha256 text not null,
 accessed_at timestamptz not null default now(),
 primary key(submission_id,reviewer)
);
alter table prime_private.community_media_access enable row level security;
revoke all on prime_private.community_media_access from public,anon,authenticated;
create table prime_private.community_media_reports(
 submission_id uuid not null references public.prime_community_media_submissions on delete cascade,
 reporter uuid not null references public.prime_profiles on delete cascade,
 reason text not null check(length(reason) between 4 and 450),
 created_at timestamptz not null default now(),
 primary key(submission_id,reporter)
);
alter table prime_private.community_media_reports enable row level security;
revoke all on prime_private.community_media_reports from public,anon,authenticated;
create function prime_private.community_media_source_valid(r public.prime_community_media_submissions) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.prime_media_items i join public.prime_media_assets a on a.item_id=i.id
 join storage.objects o on o.bucket_id='prime-private-media' and o.name=a.path
 where i.id=r.item_id and a.id=r.asset_id and i.owner=r.owner and i.status='ready'
 and o.id=r.source_object_id and to_jsonb(o)->>'version'=r.source_object_version)
$$;
create function prime_private.community_media_derivative_valid(r public.prime_community_media_submissions) returns boolean
language sql stable security definer set search_path='' as $$
 select r.media_kind='photo' and prime_private.community_media_source_valid(r) and exists(
 select 1 from storage.objects o where o.bucket_id='prime-community-reviewed' and o.name=r.derivative_path
 and o.id=r.derivative_object_id and to_jsonb(o)->>'version'=r.derivative_object_version
 and r.derivative_path=r.id::text||'.jpg' and r.byte_sha256 is not null)
$$;
create function prime_private.community_media_request(asset_id uuid) returns uuid
language plpgsql security definer set search_path='' as $$
declare me uuid:=prime_private.community_require(); src record; result uuid;
begin
 perform pg_advisory_xact_lock(hashtext('community-media:'||me::text));
 select a.id,a.item_id,a.media_kind,o.id as object_id,to_jsonb(o)->>'version' as object_version into src
 from public.prime_media_assets a join public.prime_media_items i on i.id=a.item_id join storage.objects o on o.bucket_id='prime-private-media' and o.name=a.path
 where a.id=community_media_request.asset_id and a.owner=me and i.status='ready' and i.kind in ('post','story','short') and nullif(to_jsonb(o)->>'version','') is not null
 and (select count(*) from public.prime_media_assets ax where ax.item_id=i.id)=1;
 if not found then raise exception 'community_media_unavailable' using errcode='42501';end if;
 update public.prime_community_media_submissions r set status='revoked',decided_at=now(),decision_reason='Arquivo alterado ou removido'
 where r.asset_id=community_media_request.asset_id and status in ('preparing','pending','approved') and not prime_private.community_media_source_valid(r);
 select r.id into result from public.prime_community_media_submissions r where r.asset_id=community_media_request.asset_id and status in ('preparing','pending','approved');
 if result is not null then return result;end if;
 if (select count(*) from public.prime_community_media_submissions r where r.owner=me and r.created_at>now()-interval '1 day')>=3 then raise exception 'prime_rate_limit';end if;
 insert into public.prime_community_media_submissions(owner,item_id,asset_id,media_kind,source_object_id,source_object_version)
 values(me,src.item_id,src.id,src.media_kind,src.object_id,src.object_version) returning id into result;
 return result;
end;$$;
create function prime_private.community_media_source(submission_id uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('path',a.path,'asset_id',a.id,'object_id',r.source_object_id,'object_version',r.source_object_version,'mime',a.mime,'size',a.size,'width',a.width,'height',a.height,'media_kind',a.media_kind)
 from public.prime_community_media_submissions r join public.prime_media_assets a on a.id=r.asset_id
 where r.id=submission_id and r.owner=auth.uid() and coalesce(auth.jwt()->>'is_anonymous','false')='false'
 and prime_private.community_active(auth.uid()) and r.status='preparing'
 and r.media_kind='photo' and prime_private.community_media_source_valid(r)
$$;
create function prime_private.community_media_derivative_record(submission_id uuid,source_object_id uuid,source_object_version text,derivative_path text,derivative_object_id uuid,derivative_object_version text,byte_sha256 text,measured_mime text,measured_size int,measured_width int,measured_height int) returns void
language plpgsql security definer set search_path='' as $$
declare r public.prime_community_media_submissions;
begin
 select * into r from public.prime_community_media_submissions where id=submission_id and status='preparing' for update;
 if not found or r.media_kind<>'photo' or not prime_private.community_active(r.owner) or not prime_private.community_media_source_valid(r)
 or r.source_object_id<>community_media_derivative_record.source_object_id or r.source_object_version<>community_media_derivative_record.source_object_version
 or derivative_path is distinct from r.id::text||'.jpg' or nullif(derivative_object_version,'') is null or not exists(
 select 1 from storage.objects o where o.bucket_id='prime-community-reviewed' and o.name=derivative_path and o.id=derivative_object_id
 and to_jsonb(o)->>'version'=derivative_object_version) then raise exception 'community_media_unavailable' using errcode='42501';end if;
 update public.prime_community_media_submissions set status='pending',
 derivative_path=community_media_derivative_record.derivative_path,derivative_object_id=community_media_derivative_record.derivative_object_id,
 derivative_object_version=community_media_derivative_record.derivative_object_version,byte_sha256=community_media_derivative_record.byte_sha256,
 measured_mime=community_media_derivative_record.measured_mime,measured_size=community_media_derivative_record.measured_size,
 measured_width=community_media_derivative_record.measured_width,measured_height=community_media_derivative_record.measured_height where id=r.id;
end;$$;
create function prime_private.community_media_access_record(submission_id uuid,reviewer uuid,byte_sha256 text) returns void
language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from public.prime_community_media_submissions r where id=submission_id and status='pending'
 and owner<>community_media_access_record.reviewer and r.byte_sha256=community_media_access_record.byte_sha256
 and prime_private.community_media_derivative_valid(r)) or not prime_private.video_reviewer_active(reviewer) then return;end if;
 insert into prime_private.community_media_access values(submission_id,reviewer,byte_sha256,now())
 on conflict on constraint community_media_access_pkey do update set accessed_at=now(),byte_sha256=excluded.byte_sha256;
end;$$;
create function prime_private.community_media_decide(submission_id uuid,approved boolean,reason text,privacy_confirmed boolean default false) returns void
language plpgsql security definer set search_path='' as $$
declare r public.prime_community_media_submissions;
begin
 if not prime_private.video_staff() or approved is null then raise exception 'social_access' using errcode='42501';end if;
 select * into r from public.prime_community_media_submissions where id=submission_id and status='pending' for update;
 if not found or r.owner=auth.uid() or not prime_private.community_active(r.owner)
 or not prime_private.community_visible(r.owner) or not prime_private.community_media_derivative_valid(r) then raise exception 'community_media_unavailable' using errcode='42501';end if;
 if approved and privacy_confirmed is not true then raise exception 'community_media_privacy_confirmation_required' using errcode='42501';end if;
 if approved and not exists(select 1 from prime_private.community_media_access a where a.submission_id=community_media_decide.submission_id and a.reviewer=auth.uid() and a.byte_sha256=r.byte_sha256 and a.accessed_at>now()-interval '1 hour') then raise exception 'community_media_not_viewed' using errcode='42501';end if;
 if reason is null or length(trim(reason)) not between 4 and 500 then raise exception 'community_invalid' using errcode='22023';end if;
 update public.prime_community_media_submissions set status=case when approved then 'approved' else 'rejected' end,reviewer=auth.uid(),decided_at=now(),decision_reason=trim(reason) where id=r.id;
end;$$;
create function prime_private.community_media_viewable(r public.prime_community_media_submissions) returns boolean
language sql stable security definer set search_path='' as $$
 select r.status='approved' and r.decided_at>now()-interval '14 days'
 and prime_private.community_active(auth.uid()) and coalesce(auth.jwt()->>'is_anonymous','false')='false'
 and prime_private.community_active(r.owner) and prime_private.community_visible(r.owner)
 and prime_private.video_reviewer_active(r.reviewer) and prime_private.community_media_derivative_valid(r)
$$;
create function prime_private.community_media_feed() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare me uuid:=prime_private.community_require();
begin
 return coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'media_kind',r.media_kind,'day',r.decided_at::date,'mine',r.owner=me) order by r.decided_at::date desc,r.id)
 from(select * from public.prime_community_media_submissions r where prime_private.community_media_viewable(r) order by decided_at::date desc,id limit 40)r),'[]'::jsonb);
end;$$;
create function prime_private.community_media_playback_source(submission_id uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('path',r.derivative_path,'object_id',r.derivative_object_id,'object_version',r.derivative_object_version,
 'byte_sha256',r.byte_sha256,'mime',r.measured_mime,'size',r.measured_size,'width',r.measured_width,'height',r.measured_height)
 from public.prime_community_media_submissions r where r.id=submission_id and prime_private.community_media_derivative_valid(r)
 and (prime_private.community_media_viewable(r) or (r.status='pending' and r.owner<>auth.uid() and prime_private.video_staff() and prime_private.community_active(r.owner) and prime_private.community_visible(r.owner)))
$$;
create function prime_private.community_media_revoke(submission_id uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or coalesce(auth.jwt()->>'is_anonymous','false')='true' then raise exception 'social_access' using errcode='42501';end if;
 update public.prime_community_media_submissions set status='revoked',decided_at=now(),decision_reason='Publicação removida' where id=submission_id and owner=auth.uid() and status in ('preparing','pending','approved');
end;$$;
create function prime_private.community_media_report(submission_id uuid,reason text) returns void
language plpgsql security definer set search_path='' as $$
declare me uuid:=prime_private.community_require(); r public.prime_community_media_submissions;
begin
 select * into r from public.prime_community_media_submissions where id=submission_id for update;
 if not found or r.owner=me or not prime_private.community_media_viewable(r) or reason is null or length(trim(reason)) not between 4 and 450 then raise exception 'community_media_unavailable' using errcode='42501';end if;
 insert into prime_private.community_media_reports values(r.id,me,trim(reason),now()) on conflict do nothing;
 update public.prime_community_media_submissions set status='revoked',decided_at=now(),decision_reason='Suspenso por denúncia' where id=r.id;
end;$$;
-- Keep source and derivative grants revoked after replacement, deletion or edit,
-- not just hidden until the user restores previous metadata.
create function prime_private.community_media_item_changed() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if old.status is distinct from new.status or old.caption is distinct from new.caption or old.layout is distinct from new.layout then
 update public.prime_community_media_submissions set status='revoked',decided_at=now(),decision_reason='Arquivo alterado ou removido' where item_id=old.id and status in ('preparing','pending','approved');
 end if;return new;
end;$$;
create trigger community_media_item_changed after update on public.prime_media_items for each row execute function prime_private.community_media_item_changed();
create function prime_private.community_media_object_changed() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if old.bucket_id in ('prime-private-media','prime-community-reviewed') then
  if tg_op='DELETE' or to_jsonb(old)->>'version' is distinct from to_jsonb(new)->>'version' or old.name is distinct from new.name or old.bucket_id is distinct from new.bucket_id then
   update public.prime_community_media_submissions set status='revoked',decided_at=now(),decision_reason='Arquivo alterado ou removido' where (source_object_id=old.id or derivative_object_id=old.id) and status in ('preparing','pending','approved');
  end if;
 end if;return null;
end;$$;
create trigger community_media_object_changed after update or delete on storage.objects for each row execute function prime_private.community_media_object_changed();
create function prime_private.community_media_reviewer_changed() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='DELETE' or (old.social_ok and not new.social_ok) or (old.moderator and not new.moderator) then
 update public.prime_community_media_submissions set status='revoked',decided_at=now(),decision_reason='Acesso de revisão removido' where reviewer=old.owner and status='approved';
 end if;return null;
end;$$;
create trigger community_media_reviewer_changed after update or delete on public.prime_rights for each row execute function prime_private.community_media_reviewer_changed();
create function prime_private.community_media_derivative_source(submission_id uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('path',o.name,'object_id',o.id,'object_version',to_jsonb(o)->>'version','mime',to_jsonb(o)->'metadata'->>'mimetype','size',(to_jsonb(o)->'metadata'->>'size')::bigint)
 from public.prime_community_media_submissions r join storage.objects o on o.bucket_id='prime-community-reviewed' and o.name=r.id::text||'.jpg'
 where r.id=submission_id and r.media_kind='photo' and r.status='preparing' and prime_private.community_media_source_valid(r)
 and nullif(to_jsonb(o)->>'version','') is not null
$$;
create function public.prime_community_media_derivative_source(submission_id uuid) returns jsonb language sql stable security invoker set search_path='' as $$select prime_private.community_media_derivative_source($1)$$;
create function public.prime_community_media_request(asset_id uuid) returns uuid language sql security invoker set search_path='' as $$select prime_private.community_media_request($1)$$;
create function public.prime_community_media_source(submission_id uuid) returns jsonb language sql stable security invoker set search_path='' as $$select prime_private.community_media_source($1)$$;
create function public.prime_community_media_derivative_record(submission_id uuid,source_object_id uuid,source_object_version text,derivative_path text,derivative_object_id uuid,derivative_object_version text,byte_sha256 text,measured_mime text,measured_size int,measured_width int,measured_height int) returns void language sql security invoker set search_path='' as $$select prime_private.community_media_derivative_record($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)$$;
create function public.prime_community_media_access_record(submission_id uuid,reviewer uuid,byte_sha256 text) returns void language sql security invoker set search_path='' as $$select prime_private.community_media_access_record($1,$2,$3)$$;
create function public.prime_community_media_decide(submission_id uuid,approved boolean,reason text,privacy_confirmed boolean default false) returns void language sql security invoker set search_path='' as $$select prime_private.community_media_decide($1,$2,$3,$4)$$;
create function public.prime_community_media_feed() returns jsonb language sql stable security invoker set search_path='' as $$select prime_private.community_media_feed()$$;
create function public.prime_community_media_playback_source(submission_id uuid) returns jsonb language sql stable security invoker set search_path='' as $$select prime_private.community_media_playback_source($1)$$;
create function public.prime_community_media_revoke(submission_id uuid) returns void language sql security invoker set search_path='' as $$select prime_private.community_media_revoke($1)$$;
create function public.prime_community_media_report(submission_id uuid,reason text) returns void language sql security invoker set search_path='' as $$select prime_private.community_media_report($1,$2)$$;
-- Limit function ACL precisely; service only for preparation and review proof.
do $$declare f record;begin
 for f in select p.oid::regprocedure as signature from pg_proc p join pg_namespace n on n.oid=p.pronamespace
 where (n.nspname='prime_private' and p.proname like 'community_media_%') or (n.nspname='public' and p.proname like 'prime_community_media_%') loop
  execute format('revoke all on function %s from public,anon,authenticated',f.signature);
 end loop;
end;$$;
grant execute on function prime_private.community_media_request(uuid),prime_private.community_media_source(uuid),prime_private.community_media_decide(uuid,boolean,text,boolean),prime_private.community_media_feed(),prime_private.community_media_playback_source(uuid),prime_private.community_media_revoke(uuid),prime_private.community_media_report(uuid,text),public.prime_community_media_request(uuid),public.prime_community_media_source(uuid),public.prime_community_media_decide(uuid,boolean,text,boolean),public.prime_community_media_feed(),public.prime_community_media_playback_source(uuid),public.prime_community_media_revoke(uuid),public.prime_community_media_report(uuid,text) to authenticated;
grant execute on function prime_private.community_media_derivative_source(uuid),public.prime_community_media_derivative_source(uuid),prime_private.community_media_derivative_record(uuid,uuid,text,text,uuid,text,text,text,int,int,int),prime_private.community_media_access_record(uuid,uuid,text),public.prime_community_media_derivative_record(uuid,uuid,text,text,uuid,text,text,text,int,int,int),public.prime_community_media_access_record(uuid,uuid,text) to service_role;


-- Keep existing submissions and original assets. A reviewed story expires 24h after approval.
create or replace function prime_private.community_media_viewable(r public.prime_community_media_submissions) returns boolean
language sql stable security definer set search_path='' as $$
 select r.status='approved'
 and r.decided_at>now()-case when exists(select 1 from public.prime_media_items i where i.id=r.item_id and i.kind='story') then interval '24 hours' else interval '14 days' end
 and prime_private.community_active(auth.uid()) and coalesce(auth.jwt()->>'is_anonymous','false')='false'
 and prime_private.community_active(r.owner) and prime_private.community_visible(r.owner)
 and prime_private.video_reviewer_active(r.reviewer) and prime_private.community_media_derivative_valid(r)
$$;
create or replace function prime_private.community_media_feed() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare me uuid:=prime_private.community_require();
begin
 return coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'media_kind',r.media_kind,'day',r.decided_at::date,'mine',r.owner=me) order by r.decided_at::date desc,r.id)
 from(select r.* from public.prime_community_media_submissions r join public.prime_media_items i on i.id=r.item_id
 where i.kind<>'story' and prime_private.community_media_viewable(r) order by r.decided_at::date desc,r.id limit 40)r),'[]'::jsonb);
end;$$;
create function prime_private.community_story_feed() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare me uuid:=prime_private.community_require();
begin
 return coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'media_kind',r.media_kind,'day',r.decided_at::date,'mine',r.owner=me) order by r.decided_at::date desc,r.id)
 from(select r.* from public.prime_community_media_submissions r join public.prime_media_items i on i.id=r.item_id
 where i.kind='story' and prime_private.community_media_viewable(r) order by r.decided_at::date desc,r.id limit 40)r),'[]'::jsonb);
end;$$;
create function public.prime_community_story_feed() returns jsonb language sql stable security invoker set search_path='' as $$select prime_private.community_story_feed()$$;
revoke all on function prime_private.community_story_feed(),public.prime_community_story_feed() from public,anon,authenticated;
grant execute on function prime_private.community_story_feed(),public.prime_community_story_feed() to authenticated;


-- Trusted server receipts for optional verified-adult photo moderation.
-- General content-safety alone is not a privacy/identity clearance.
create table prime_private.community_media_auto_receipts(
 submission_id uuid primary key references public.prime_community_media_submissions on delete cascade,
 owner uuid not null references public.prime_profiles on delete cascade,
 byte_sha256 text not null check(byte_sha256 ~ '^[0-9a-f]{64}$'),
 provider text not null check(provider='openai'),
 model text not null check(model='omni-moderation-latest'),
 policy_version text not null check(policy_version='prime-jpeg-safety-v1'),
 safety_clear boolean not null,
 privacy_provider text check(privacy_provider='prime-privacy-vision-v1'),
 privacy_confirmed boolean not null default false,
 approved boolean not null default false,
 reason text not null check(length(reason) between 4 and 500),
 checked_at timestamptz not null default now(),
 check(not approved or (safety_clear and privacy_confirmed and privacy_provider is not null))
);
alter table prime_private.community_media_auto_receipts enable row level security;
revoke all on prime_private.community_media_auto_receipts from public,anon,authenticated;
create table prime_private.community_media_auto_consent(
 submission_id uuid primary key references public.prime_community_media_submissions on delete cascade,
 owner uuid not null references public.prime_profiles on delete cascade,
 byte_sha256 text not null,
 consented_at timestamptz not null default now()
);
alter table prime_private.community_media_auto_consent enable row level security;
revoke all on prime_private.community_media_auto_consent from public,anon,authenticated;

-- The owner must be a currently verified adult and affirmatively opt in to the
-- server/provider analysis; consent binds the exact sanitized derivative hash.
create function prime_private.community_media_auto_source(submission_id uuid,consent boolean) returns jsonb
language plpgsql security definer set search_path='' as $$
declare r public.prime_community_media_submissions;
begin
 if consent is not true or not coalesce(prime_private.social_eligible(auth.uid()),false) then raise exception 'social_access' using errcode='42501';end if;
 select * into r from public.prime_community_media_submissions where id=submission_id and owner=auth.uid() and status='pending' for update;
 if not found or not prime_private.community_media_derivative_valid(r) then return null;end if;
 insert into prime_private.community_media_auto_consent values(r.id,r.owner,r.byte_sha256,now())
 on conflict on constraint community_media_auto_consent_pkey do update set byte_sha256=excluded.byte_sha256,consented_at=now();
 return jsonb_build_object('path',r.derivative_path,'object_id',r.derivative_object_id,'object_version',r.derivative_object_version,
 'byte_sha256',r.byte_sha256,'mime',r.measured_mime,'size',r.measured_size,'width',r.measured_width,'height',r.measured_height);
end;$$;
create function prime_private.community_media_auto_decide(submission_id uuid,byte_sha256 text,provider text,model text,policy_version text,approved boolean,reason text,privacy_provider text default null,privacy_confirmed boolean default false) returns boolean
language plpgsql security definer set search_path='' as $$
declare r public.prime_community_media_submissions; clear boolean;
begin
 if provider is distinct from 'openai' or model is distinct from 'omni-moderation-latest' or policy_version is distinct from 'prime-jpeg-safety-v1'
 or approved is null or reason is null or length(trim(reason)) not between 4 and 500 then raise exception 'community_invalid' using errcode='22023';end if;
 select * into r from public.prime_community_media_submissions where id=submission_id and status='pending' for update;
 if not found or r.byte_sha256 is distinct from community_media_auto_decide.byte_sha256 or not prime_private.community_media_derivative_valid(r)
 or not prime_private.community_active(r.owner) or not exists(select 1 from public.prime_rights where owner=r.owner and social_ok)
 or not exists(select 1 from prime_private.community_media_auto_consent c where c.submission_id=r.id and c.owner=r.owner and c.byte_sha256=r.byte_sha256 and c.consented_at>now()-interval '30 minutes') then return false;end if;
 clear:=approved and privacy_confirmed is true and privacy_provider is not distinct from 'prime-privacy-vision-v1';
 insert into prime_private.community_media_auto_receipts values(r.id,r.owner,r.byte_sha256,provider,model,policy_version,approved,
 case when privacy_provider='prime-privacy-vision-v1' then privacy_provider else null end,coalesce(privacy_confirmed,false),clear,trim(reason),now())
 on conflict on constraint community_media_auto_receipts_pkey do update set safety_clear=excluded.safety_clear,privacy_provider=excluded.privacy_provider,
 privacy_confirmed=excluded.privacy_confirmed,approved=excluded.approved,reason=excluded.reason,checked_at=now();
 if clear then
  update public.prime_community_media_submissions set status='approved',reviewer=null,decided_at=now(),decision_reason='Verificação automática de conteúdo e privacidade' where id=r.id;
 end if;
 return clear;
end;$$;
-- Keep independent human approval behavior and story TTL unchanged; only permit
-- automated grants backed by both receipts and a currently verified adult owner.
create or replace function prime_private.community_media_viewable(r public.prime_community_media_submissions) returns boolean
language sql stable security definer set search_path='' as $$
 select r.status='approved'
 and r.decided_at>now()-case when exists(select 1 from public.prime_media_items i where i.id=r.item_id and i.kind='story') then interval '24 hours' else interval '14 days' end
 and prime_private.community_active(auth.uid()) and coalesce(auth.jwt()->>'is_anonymous','false')='false'
 and prime_private.community_active(r.owner) and prime_private.community_visible(r.owner)
 and (prime_private.video_reviewer_active(r.reviewer) or (r.reviewer is null
 and coalesce(prime_private.social_eligible(r.owner),false)
 and exists(select 1 from public.prime_rights where owner=r.owner and social_ok)
 and exists(select 1 from prime_private.community_media_auto_receipts a where a.submission_id=r.id and a.owner=r.owner and a.byte_sha256=r.byte_sha256 and a.approved)))
 and prime_private.community_media_derivative_valid(r)
$$;
create function prime_private.community_media_auto_rights_changed() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='DELETE' or (old.social_ok and not new.social_ok) then
 update public.prime_community_media_submissions r set status='revoked',decided_at=now(),decision_reason='Acesso social de publicação automática removido'
 where r.owner=old.owner and r.status='approved' and exists(select 1 from prime_private.community_media_auto_receipts a where a.submission_id=r.id and a.approved);
 end if;return null;
end;$$;
create trigger community_media_auto_rights_changed after update or delete on public.prime_rights for each row execute function prime_private.community_media_auto_rights_changed();
create function public.prime_community_media_auto_source(submission_id uuid,consent boolean) returns jsonb language sql security invoker set search_path='' as $$select prime_private.community_media_auto_source($1,$2)$$;
create function public.prime_community_media_auto_decide(submission_id uuid,byte_sha256 text,provider text,model text,policy_version text,approved boolean,reason text,privacy_provider text default null,privacy_confirmed boolean default false) returns boolean language sql security invoker set search_path='' as $$select prime_private.community_media_auto_decide($1,$2,$3,$4,$5,$6,$7,$8,$9)$$;
revoke all on function prime_private.community_media_auto_source(uuid,boolean),public.prime_community_media_auto_source(uuid,boolean),prime_private.community_media_auto_decide(uuid,text,text,text,text,boolean,text,text,boolean),public.prime_community_media_auto_decide(uuid,text,text,text,text,boolean,text,text,boolean),prime_private.community_media_auto_rights_changed() from public,anon,authenticated;
grant execute on function prime_private.community_media_auto_source(uuid,boolean),public.prime_community_media_auto_source(uuid,boolean) to authenticated;
grant execute on function prime_private.community_media_auto_decide(uuid,text,text,text,text,boolean,text,text,boolean),public.prime_community_media_auto_decide(uuid,text,text,text,text,boolean,text,text,boolean) to service_role;
-- Service-only orphan cleanup plan (no deletion performed here). Derivative
-- keys are unavailable through public APIs, and valid approved/pending files
-- are excluded. The cleanup worker must recheck before removal.
create function prime_private.community_media_cleanup_candidates() returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('path',q.name,'object_id',q.id,'object_version',q.version)),'[]'::jsonb)
 from(select o.name,o.id,to_jsonb(o)->>'version' as version from storage.objects o
 where o.bucket_id='prime-community-reviewed' and o.name~'^[0-9a-f-]{36}\.jpg$' and o.created_at<now()-interval '1 hour'
 and not exists(select 1 from public.prime_community_media_submissions r where r.id::text||'.jpg'=o.name
 and (r.status in ('preparing','pending','approved') or r.decided_at>now()-interval '1 hour'))
 order by o.created_at,o.id limit 100)q
$$;
create function public.prime_community_media_cleanup_candidates() returns jsonb language sql stable security invoker set search_path='' as $$select prime_private.community_media_cleanup_candidates()$$;
revoke all on function prime_private.community_media_cleanup_candidates(),public.prime_community_media_cleanup_candidates() from public,anon,authenticated;
grant execute on function prime_private.community_media_cleanup_candidates(),public.prime_community_media_cleanup_candidates() to service_role;


-- Separate restricted teen audience; never reuse adult rights or self-declared age.
-- Only trusted backend age-assurance can create an expiring age-band receipt.
-- Initial scope is verified 16–17; younger accounts require a future guardian flow.
create table prime_private.teen_age_receipts(
 owner uuid primary key references public.prime_profiles on delete cascade,
 valid_until timestamptz not null,
 verified_at timestamptz not null default now(),
 check(valid_until>verified_at and valid_until<=verified_at+interval '90 days')
);
alter table prime_private.teen_age_receipts enable row level security;
revoke all on prime_private.teen_age_receipts from public,anon,authenticated;
grant select,insert,update,delete on prime_private.teen_age_receipts to service_role;
create function prime_private.teen_active(who uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select prime_private.community_active(who) and exists(select from prime_private.teen_age_receipts r where r.owner=who and r.valid_until>now())
 and not exists(select from public.prime_rights r where r.owner=who and (r.social_ok or r.moderator))
$$;
create table prime_private.teen_circle_codes(
 owner uuid not null references public.prime_profiles on delete cascade,
 digest bytea primary key,
 created_at timestamptz not null default now(),
 consumed boolean not null default false
);
create index teen_circle_codes_owner on prime_private.teen_circle_codes(owner,created_at desc);
create table prime_private.teen_circle_links(
 first uuid not null references public.prime_profiles on delete cascade,
 second uuid not null references public.prime_profiles on delete cascade,
 created_at timestamptz not null default now(),
 primary key(first,second),check(first<second)
);
create index teen_circle_links_second on prime_private.teen_circle_links(second);
create table prime_private.teen_circle_attempts(owner uuid primary key references public.prime_profiles on delete cascade,window_start timestamptz not null,attempts integer not null);
alter table prime_private.teen_circle_codes enable row level security;
alter table prime_private.teen_circle_links enable row level security;
alter table prime_private.teen_circle_attempts enable row level security;
revoke all on prime_private.teen_circle_codes,prime_private.teen_circle_links,prime_private.teen_circle_attempts from public,anon,authenticated;
-- No identity discovery, usernames, DMs, or link enumeration. Connection merely
-- determines eligibility for prepared, reviewed media selected by its owner.
create function prime_private.teen_circle_linked(a uuid,b uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select prime_private.teen_active(a) and prime_private.teen_active(b)
 and not exists(select from public.prime_blocks z where (z.owner=a and z.target=b) or (z.owner=b and z.target=a))
 and exists(select from prime_private.teen_circle_links l where l.first=least(a,b) and l.second=greatest(a,b))
$$;
create function prime_private.teen_circle_status() returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('eligible',coalesce(prime_private.teen_active(auth.uid()),false) and coalesce(auth.jwt()->>'is_anonymous','false')='false',
 'connections',case when prime_private.teen_active(auth.uid()) and coalesce(auth.jwt()->>'is_anonymous','false')='false' then (select count(*) from prime_private.teen_circle_links l where (l.first=auth.uid() or l.second=auth.uid()) and prime_private.teen_circle_linked(l.first,l.second)) else 0 end)
$$;
create function prime_private.teen_circle_invite() returns text language plpgsql security definer set search_path='' as $$
declare me uuid:=prime_private.community_require(); code text;
begin
 if not prime_private.teen_active(me) then raise exception 'teen_access' using errcode='42501';end if;
 perform pg_advisory_xact_lock(hashtext('teen-invite:'||me));
 if (select count(*) from prime_private.teen_circle_codes where owner=me and created_at>now()-interval '1 hour')>=3 then raise exception 'prime_rate_limit';end if;
 if (select count(*) from prime_private.teen_circle_links where first=me or second=me)>=20 then raise exception 'prime_rate_limit';end if;
 update prime_private.teen_circle_codes set consumed=true where owner=me and not consumed;
 delete from prime_private.teen_circle_codes where owner=me and created_at<now()-interval '2 days';
 code:=replace(gen_random_uuid()::text,'-','')||replace(gen_random_uuid()::text,'-','');
 insert into prime_private.teen_circle_codes(owner,digest) values(me,sha256(convert_to(code,'UTF8')));
 return code;
end;$$;
create function prime_private.teen_circle_redeem(code text) returns boolean language plpgsql security definer set search_path='' as $$
declare me uuid:=prime_private.community_require(); inviter uuid; n integer; h bytea;
begin
 if not prime_private.teen_active(me) then raise exception 'teen_access' using errcode='42501';end if;
 if code is null or code !~ '^[0-9a-f]{64}$' then return false;end if;
 insert into prime_private.teen_circle_attempts values(me,now(),1) on conflict(owner) do update set
 window_start=case when teen_circle_attempts.window_start<now()-interval '1 hour' then now() else teen_circle_attempts.window_start end,
 attempts=case when teen_circle_attempts.window_start<now()-interval '1 hour' then 1 else least(100,teen_circle_attempts.attempts+1) end returning attempts into n;
 if n>10 then return false;end if;
 h:=sha256(convert_to(code,'UTF8'));
 select owner into inviter from prime_private.teen_circle_codes where digest=h and not consumed and created_at>now()-interval '24 hours' for update;
 if inviter is null or inviter=me or not prime_private.teen_active(inviter) or not prime_private.community_visible(inviter) then return false;end if;
 perform pg_advisory_xact_lock(hashtext('teen-link:'||least(me,inviter)));
 perform pg_advisory_xact_lock(hashtext('teen-link:'||greatest(me,inviter)));
 if (select count(*) from prime_private.teen_circle_links where first=me or second=me)>=20 or (select count(*) from prime_private.teen_circle_links where first=inviter or second=inviter)>=20 then return false;end if;
 insert into prime_private.teen_circle_links(first,second) values(least(me,inviter),greatest(me,inviter)) on conflict do nothing;
 update prime_private.teen_circle_codes set consumed=true where digest=h;
 return true;
end;$$;
-- Reset is available even after eligibility expires; no reactivation of old links.
create function prime_private.teen_circle_reset() returns void language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid();
begin
 if me is null or coalesce(auth.jwt()->>'is_anonymous','false')='true' then raise exception 'teen_access' using errcode='42501';end if;
 perform pg_advisory_xact_lock(hashtext('teen-invite:'||me));
 update prime_private.teen_circle_codes set consumed=true where owner=me and not consumed;
 delete from prime_private.teen_circle_links where first=me or second=me;
end;$$;
create function public.prime_teen_circle_status() returns jsonb language sql stable security invoker set search_path='' as $$select prime_private.teen_circle_status()$$;
create function public.prime_teen_circle_invite() returns text language sql security invoker set search_path='' as $$select prime_private.teen_circle_invite()$$;
create function public.prime_teen_circle_redeem(code text) returns boolean language sql security invoker set search_path='' as $$select prime_private.teen_circle_redeem($1)$$;
create function public.prime_teen_circle_reset() returns void language sql security invoker set search_path='' as $$select prime_private.teen_circle_reset()$$;
revoke all on function prime_private.teen_active(uuid),prime_private.teen_circle_linked(uuid,uuid),prime_private.teen_circle_status(),prime_private.teen_circle_invite(),prime_private.teen_circle_redeem(text),prime_private.teen_circle_reset(),public.prime_teen_circle_status(),public.prime_teen_circle_invite(),public.prime_teen_circle_redeem(text),public.prime_teen_circle_reset() from public,anon,authenticated;
grant execute on function prime_private.teen_circle_status(),prime_private.teen_circle_invite(),prime_private.teen_circle_redeem(text),prime_private.teen_circle_reset(),public.prime_teen_circle_status(),public.prime_teen_circle_invite(),public.prime_teen_circle_redeem(text),public.prime_teen_circle_reset() to authenticated;
-- A teen submission can only be seen by a confirmed peer who was connected when
-- it was submitted, and only using the existing independently reviewed derivative.
-- No change to prior community media, originals, or adult social policies.
alter table public.prime_community_media_submissions add column audience text not null default 'community' check(audience in ('community','teen_circle'));
grant select(audience) on public.prime_community_media_submissions to authenticated;
create table prime_private.teen_media_viewers(
 submission_id uuid references public.prime_community_media_submissions on delete cascade,
 viewer uuid references public.prime_profiles on delete cascade,
 primary key(submission_id,viewer)
);
alter table prime_private.teen_media_viewers enable row level security;
revoke all on prime_private.teen_media_viewers from public,anon,authenticated;
create function prime_private.teen_media_request(asset_id uuid) returns uuid language plpgsql security definer set search_path='' as $$
declare me uuid:=prime_private.community_require(); result uuid;
begin
 if not prime_private.teen_active(me) then raise exception 'teen_access' using errcode='42501';end if;
 perform pg_advisory_xact_lock(hashtext('community-media:'||me::text));
 if exists(select from public.prime_community_media_submissions s where s.asset_id=teen_media_request.asset_id and s.owner=me and s.status in ('preparing','pending','approved') and s.audience<>'teen_circle') then raise exception 'audience_conflict';end if;
 if not exists(select from prime_private.teen_circle_links l where (l.first=me or l.second=me) and prime_private.teen_circle_linked(l.first,l.second)) then raise exception 'teen_no_connections';end if;
 result:=prime_private.community_media_request(asset_id);
 if exists(select from public.prime_community_media_submissions where id=result and audience='teen_circle') then return result;end if;
 update public.prime_community_media_submissions set audience='teen_circle' where id=result and owner=me and status='preparing';
 if not found then raise exception 'audience_conflict';end if;
 insert into prime_private.teen_media_viewers select result,case when l.first=me then l.second else l.first end from prime_private.teen_circle_links l where (l.first=me or l.second=me) and prime_private.teen_circle_linked(l.first,l.second);
 return result;
end;$$;
create function public.prime_teen_media_request(asset_id uuid) returns uuid language sql security invoker set search_path='' as $$select prime_private.teen_media_request($1)$$;
revoke all on function prime_private.teen_media_request(uuid),public.prime_teen_media_request(uuid) from public,anon,authenticated;
grant execute on function prime_private.teen_media_request(uuid),public.prime_teen_media_request(uuid) to authenticated;
-- Keep the core request as-is for both paths. Clients inspect the stored audience;
-- idempotent retries never widen an already selected audience.
-- Existing feed/playback/report functions all share this predicate.
create or replace function prime_private.community_media_viewable(r public.prime_community_media_submissions) returns boolean
language sql stable security definer set search_path='' as $$
 select r.status='approved'
 and r.decided_at>now()-case when exists(select from public.prime_media_items i where i.id=r.item_id and i.kind='story') then interval '24 hours' else interval '14 days' end
 and prime_private.community_active(auth.uid()) and coalesce(auth.jwt()->>'is_anonymous','false')='false'
 and prime_private.community_active(r.owner) and prime_private.community_visible(r.owner)
 and (case when r.audience='teen_circle' then prime_private.teen_active(r.owner) and prime_private.video_reviewer_active(r.reviewer) and
 (auth.uid()=r.owner or (prime_private.teen_circle_linked(auth.uid(),r.owner) and exists(select from prime_private.teen_media_viewers v where v.submission_id=r.id and v.viewer=auth.uid())))
 else (prime_private.video_reviewer_active(r.reviewer) or (r.reviewer is null and coalesce(prime_private.social_eligible(r.owner),false) and exists(select from public.prime_rights where owner=r.owner and social_ok) and exists(select from prime_private.community_media_auto_receipts a where a.submission_id=r.id and a.owner=r.owner and a.byte_sha256=r.byte_sha256 and a.approved))) end)
 and prime_private.community_media_derivative_valid(r)
$$;
-- Link deletion removes the snapshot permanently, even if users reconnect later.
create function prime_private.teen_link_removed() returns trigger language plpgsql security definer set search_path='' as $$
begin
 delete from prime_private.teen_media_viewers v using public.prime_community_media_submissions r where r.id=v.submission_id and ((r.owner=old.first and v.viewer=old.second) or (r.owner=old.second and v.viewer=old.first));
 return old;
end;$$;
create trigger teen_link_removed after delete on prime_private.teen_circle_links for each row execute function prime_private.teen_link_removed();
create function prime_private.teen_receipt_removed() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='DELETE' or old.valid_until<=now() or new.valid_until<=now() then
 delete from prime_private.teen_circle_links where first=old.owner or second=old.owner;
 update prime_private.teen_circle_codes set consumed=true where owner=old.owner;
 update public.prime_community_media_submissions set status='revoked',decided_at=now(),decision_reason='Acesso do círculo encerrado' where owner=old.owner and audience='teen_circle' and status in ('preparing','pending','approved');
 end if;return null;
end;$$;
create trigger teen_receipt_removed after update or delete on prime_private.teen_age_receipts for each row execute function prime_private.teen_receipt_removed();
create function prime_private.teen_adult_transition() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.social_ok or new.moderator then delete from prime_private.teen_age_receipts where owner=new.owner;end if;return null;
end;$$;
create trigger teen_adult_transition after insert or update on public.prime_rights for each row execute function prime_private.teen_adult_transition();
revoke all on function prime_private.teen_link_removed(),prime_private.teen_receipt_removed(),prime_private.teen_adult_transition() from public,anon,authenticated;


-- Only already connected and currently age-assured peers may search one another.
-- A separate explicit opt-in is required before revealing the user's handle.
create table prime_private.teen_search_opt_in(
 owner uuid primary key references public.prime_profiles on delete cascade,
 enabled_at timestamptz not null default now()
);
alter table prime_private.teen_search_opt_in enable row level security;
revoke all on prime_private.teen_search_opt_in from public,anon,authenticated;
create function prime_private.teen_search_visibility(enabled boolean) returns boolean
language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid();
begin
 if me is null or coalesce(auth.jwt()->>'is_anonymous','false')='true' or enabled is null then raise exception 'teen_access' using errcode='42501';end if;
 if enabled then
  if not prime_private.teen_active(me) then raise exception 'teen_access' using errcode='42501';end if;
  insert into prime_private.teen_search_opt_in(owner) values(me) on conflict do nothing;
 else delete from prime_private.teen_search_opt_in where owner=me;end if;
 return enabled;
end;$$;
create function prime_private.teen_search_status() returns boolean language sql stable security definer set search_path='' as $$
 select coalesce(prime_private.teen_active(auth.uid()),false) and coalesce(auth.jwt()->>'is_anonymous','false')='false' and exists(select from prime_private.teen_search_opt_in where owner=auth.uid())
$$;
create function prime_private.teen_people_search(term text) returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('handle',p.handle) order by p.handle),'[]'::jsonb)
 from (select p.handle from public.prime_profiles p join prime_private.teen_search_opt_in o on o.owner=p.id
 where prime_private.teen_search_status() and p.id<>auth.uid() and prime_private.teen_circle_linked(auth.uid(),p.id)
 and prime_private.community_visible(p.id) and length(ltrim(trim(coalesce(term,'')),'@')) between 2 and 25
 and ltrim(lower(trim(term)),'@') ~ '^[a-z0-9_]+$'
 and strpos(p.handle,ltrim(lower(trim(term)),'@'))>0 order by p.handle limit 20)p
$$;
create function public.prime_teen_search_visibility(enabled boolean) returns boolean language sql security invoker set search_path='' as $$select prime_private.teen_search_visibility($1)$$;
create function public.prime_teen_search_status() returns boolean language sql stable security invoker set search_path='' as $$select prime_private.teen_search_status()$$;
create function public.prime_teen_people_search(term text) returns jsonb language sql stable security invoker set search_path='' as $$select prime_private.teen_people_search($1)$$;
revoke all on function prime_private.teen_search_visibility(boolean),prime_private.teen_search_status(),prime_private.teen_people_search(text),public.prime_teen_search_visibility(boolean),public.prime_teen_search_status(),public.prime_teen_people_search(text) from public,anon,authenticated;
grant execute on function prime_private.teen_search_visibility(boolean),prime_private.teen_search_status(),prime_private.teen_people_search(text),public.prime_teen_search_visibility(boolean),public.prime_teen_search_status(),public.prime_teen_people_search(text) to authenticated;
-- Do not silently restore previous visibility when proof is withdrawn or renewed after expiration.
create function prime_private.teen_search_rights_changed() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='DELETE' or old.valid_until<=now() or new.valid_until<=now() then delete from prime_private.teen_search_opt_in where owner=old.owner;end if;
 return null;
end;$$;
create trigger teen_search_rights_changed after update or delete on prime_private.teen_age_receipts for each row execute function prime_private.teen_search_rights_changed();
revoke all on function prime_private.teen_search_rights_changed() from public,anon,authenticated;

commit;
