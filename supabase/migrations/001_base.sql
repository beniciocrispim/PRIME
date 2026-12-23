-- PRIME 1.0 | Instalação única via SQL Editor em projeto Supabase dedicado.
-- Transação atômica. Não apaga objetos se já houver uma instalação.
begin;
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
commit;
