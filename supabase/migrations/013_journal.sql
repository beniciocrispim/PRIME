begin;
-- Somente o serviço de validação escreve no bucket. A leitura também passa pelo serviço.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('prime-journal','prime-journal',false,16777216,array['application/octet-stream']);
create table public.prime_journal(
 id uuid primary key, owner uuid not null references public.prime_profiles(id) on delete cascade,
 kind text not null check(kind in ('story','short','post')),
 audience text not null default 'private' check(audience in ('private','friends')),
 state text not null default 'pending' check(state in ('pending','ready','removing')),
 bytes integer not null check(bytes between 1 and 16777216),
 digest text not null check(digest ~ '^[0-9a-f]{64}$'),
 created_at timestamptz not null default now()
);
create index prime_journal_owner on public.prime_journal(owner,created_at desc);
alter table public.prime_journal enable row level security;
revoke all on public.prime_journal from anon,authenticated,public;
grant select(id,owner,created_at,kind,bytes,audience) on public.prime_journal to authenticated;
grant select,insert,update,delete on public.prime_journal to service_role;
create function prime_private.journal_friends(author_id uuid) returns boolean language sql stable security definer set search_path='' as $$
 select prime_private.adult() and prime_private.friend(author_id)
 and prime_private.community_active(auth.uid()) and prime_private.community_active(author_id)
 and exists(select from public.prime_rights where moderator and social_ok)
 and not exists(select from public.prime_mutes m where m.owner=auth.uid() and m.target=author_id)
$$;
revoke all on function prime_private.journal_friends(uuid) from public,anon;
grant execute on function prime_private.journal_friends(uuid) to authenticated;
create policy journal_visible on public.prime_journal for select to authenticated using(
 coalesce((select auth.jwt()->>'is_anonymous'),'false')='false'
 and state='ready' and (kind<>'story' or created_at>now()-interval '24 hours')
 and (owner=(select auth.uid()) or (audience='friends' and prime_private.journal_friends(owner)))
);
create function prime_private.journal_limits() returns trigger language plpgsql set search_path='' security definer as $$
begin
 perform pg_catalog.pg_advisory_xact_lock(7184521);
 if exists(select from public.prime_journal_cleanup where id=new.id) then raise exception 'journal_cleanup_pending';end if;
 if (select coalesce(sum(bytes),0) from public.prime_journal)+new.bytes>134217728
 or (select coalesce(sum(bytes),0) from public.prime_journal where owner=new.owner)+new.bytes>50331648
 or (select count(*) from public.prime_journal where owner=new.owner and created_at>now()-interval '1 hour')>=12
 then raise exception 'journal_limit'; end if;
 if new.audience='friends' and not (
    exists(select from public.prime_rights where owner=new.owner and social_ok)
    and exists(select from public.prime_rights where moderator and social_ok)
    and prime_private.community_active(new.owner)
 ) then raise exception 'journal_restricted'; end if;
 return new;
end $$;
create trigger journal_limit before insert on public.prime_journal for each row execute function prime_private.journal_limits();
-- Após exclusão da conta, só resta a chave opaca do objeto para remoção pela Storage API.
create table public.prime_journal_cleanup(id uuid primary key, queued_at timestamptz default now());
alter table public.prime_journal_cleanup enable row level security;
revoke all on public.prime_journal_cleanup from public,anon,authenticated;
grant select,delete on public.prime_journal_cleanup to service_role;
create function prime_private.journal_enqueue() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.prime_journal_cleanup(id) values(old.id) on conflict do nothing;
 return old;
end $$;
create trigger journal_enqueue after delete on public.prime_journal for each row execute function prime_private.journal_enqueue();
commit;
