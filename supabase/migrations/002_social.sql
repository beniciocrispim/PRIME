-- PRIME 2.0. Somente se a versão 1 já estiver instalada.
begin;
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
commit;
