begin;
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
commit;
