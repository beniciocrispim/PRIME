begin;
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
commit;
