begin;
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
commit;
